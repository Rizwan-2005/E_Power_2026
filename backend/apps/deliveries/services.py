"""Atomic proximity-based delivery assignment and rider transition services."""
from decimal import Decimal

from django.db import transaction
from django.db.models import Count, Q
from django.utils import timezone

from apps.accounts.models import DeliveryPartnerProfile, VerificationStatus
from apps.audit.services import record_audit_log
from apps.orders.models import Order, OrderStatus
from apps.orders.state_machine import transition_order_status
from common.geo import haversine_km

from .models import Delivery, DeliveryLocationLog, DeliveryStatus

ACTIVE_DELIVERY_STATUSES = (
    DeliveryStatus.ASSIGNED,
    DeliveryStatus.PICKED_UP,
    DeliveryStatus.OUT_FOR_DELIVERY,
)


class DeliveryAssignmentError(Exception):
    pass


def _pickup_snapshot(store) -> dict:
    return {
        "name": store.name,
        "phone": store.phone,
        "address_line": store.address_line,
        "city": store.city,
        "state": store.state,
        "postal_code": store.postal_code,
        "latitude": str(store.latitude),
        "longitude": str(store.longitude),
    }


def _compute_partner_earning(delivery_fee: Decimal, distance_km: Decimal) -> Decimal:
    # Fair rider payout: 80% of fee or minimum ₹25 + ₹5/km baseline
    pct_share = (Decimal(delivery_fee) * Decimal("0.80")).quantize(Decimal("0.01"))
    distance_base = (Decimal("25.00") + Decimal(distance_km) * Decimal("5.00")).quantize(Decimal("0.01"))
    return max(pct_share, distance_base)


def get_ranked_available_partners(store) -> list[tuple[DeliveryPartnerProfile, float | None, int]]:
    candidates = (
        DeliveryPartnerProfile.objects.select_related("user")
        .filter(
            verification_status=VerificationStatus.VERIFIED,
            user__is_active=True,
            is_online=True,
            is_available=True,
        )
        .annotate(
            active_count=Count("deliveries", filter=Q(deliveries__status__in=ACTIVE_DELIVERY_STATUSES))
        )
    )
    ranked = []
    for partner in candidates:
        dist = None
        if partner.location_consent and partner.last_lat is not None and partner.last_lng is not None:
            dist = round(haversine_km(partner.last_lat, partner.last_lng, store.latitude, store.longitude), 2)
        ranked.append((partner, dist, partner.active_count))
    ranked.sort(key=lambda item: (0 if item[1] is not None else 1, item[1] if item[1] is not None else 9999.0, item[2]))
    return ranked


@transaction.atomic
def assign_delivery_partner(
    *,
    order: Order,
    actor,
    partner: DeliveryPartnerProfile | None = None,
    allow_reassign: bool = False,
    request=None,
) -> Delivery:
    order = Order.objects.select_for_update().select_related("store").get(pk=order.pk)
    if order.status not in (OrderStatus.PACKED, OrderStatus.DELIVERY_FAILED):
        raise DeliveryAssignmentError(
            f"Order must be PACKED or DELIVERY_FAILED to assign a partner (current: {order.status})."
        )

    delivery, _ = Delivery.objects.select_for_update().get_or_create(
        order=order,
        defaults={
            "pickup_address_snapshot": _pickup_snapshot(order.store),
            "dropoff_address_snapshot": order.delivery_address_snapshot,
            "distance_km": order.distance_km,
            "delivery_fee": order.delivery_fee,
            "partner_earning": _compute_partner_earning(order.delivery_fee, order.distance_km),
        },
    )

    if delivery.partner_id and delivery.status in ACTIVE_DELIVERY_STATUSES and not allow_reassign:
        raise DeliveryAssignmentError("This delivery is already assigned to a partner.")

    if partner is None:
        ranked = get_ranked_available_partners(order.store)
        if not ranked:
            raise DeliveryAssignmentError("No verified online delivery partners are currently available.")
        partner = ranked[0][0]
    else:
        if partner.verification_status != VerificationStatus.VERIFIED or not partner.user.is_active:
            raise DeliveryAssignmentError("Selected delivery partner is not verified or active.")

    delivery.partner = partner
    delivery.status = DeliveryStatus.ASSIGNED
    delivery.assigned_at = timezone.now()
    delivery.failure_reason = ""
    delivery.save(update_fields=["partner", "status", "assigned_at", "failure_reason", "updated_at"])

    transition_order_status(
        order=order,
        to_status=OrderStatus.ASSIGNED,
        actor=actor,
        note=f"Assigned to {partner.user.full_name}",
        request=request,
    )
    record_audit_log(
        action="DELIVERY_ASSIGNED",
        entity_type="Delivery",
        entity_id=delivery.id,
        actor=actor,
        changes={"order_number": order.order_number, "partner_id": str(partner.id)},
        request=request,
    )
    return delivery


@transaction.atomic
def update_delivery_progress(
    *,
    delivery: Delivery,
    partner: DeliveryPartnerProfile,
    next_order_status: str,
    next_delivery_status: str,
    note: str = "",
    request=None,
) -> Delivery:
    delivery = Delivery.objects.select_for_update().select_related("order").get(pk=delivery.pk)
    if delivery.partner_id != partner.id:
        raise DeliveryAssignmentError("You are not assigned to this delivery.")

    # Enforce strict order state machine (prevents DELIVERED before PICKED_UP!)
    transition_order_status(
        order=delivery.order,
        to_status=next_order_status,
        actor=partner.user,
        note=note,
        request=request,
    )

    delivery.status = next_delivery_status
    update_fields = ["status", "updated_at"]
    now = timezone.now()
    if next_delivery_status == DeliveryStatus.PICKED_UP:
        delivery.picked_up_at = now
        update_fields.append("picked_up_at")
    elif next_delivery_status == DeliveryStatus.OUT_FOR_DELIVERY:
        delivery.out_for_delivery_at = now
        update_fields.append("out_for_delivery_at")
    elif next_delivery_status == DeliveryStatus.DELIVERED:
        delivery.delivered_at = now
        update_fields.append("delivered_at")
    elif next_delivery_status == DeliveryStatus.FAILED:
        delivery.failure_reason = note
        update_fields.append("failure_reason")

    delivery.save(update_fields=update_fields)
    return delivery


def record_partner_location(
    *,
    partner: DeliveryPartnerProfile,
    latitude,
    longitude,
    accuracy_m=None,
) -> dict:
    if not partner.location_consent:
        raise DeliveryAssignmentError("Location sharing consent must be enabled first.")
    now = timezone.now()
    partner.last_lat = latitude
    partner.last_lng = longitude
    partner.last_location_at = now
    partner.save(update_fields=["last_lat", "last_lng", "last_location_at", "updated_at"])

    active = Delivery.objects.select_related("order").filter(
        partner=partner, status__in=ACTIVE_DELIVERY_STATUSES
    )
    logs_created = 0
    for delivery in active:
        DeliveryLocationLog.objects.create(
            delivery=delivery,
            partner=partner,
            latitude=latitude,
            longitude=longitude,
            accuracy_m=accuracy_m,
        )
        logs_created += 1
        try:
            from apps.notifications.services import broadcast_order_event

            broadcast_order_event(
                order=delivery.order,
                event_type="delivery_location_updated",
                extra={
                    "latitude": str(latitude),
                    "longitude": str(longitude),
                    "recorded_at": now.isoformat(),
                },
            )
        except Exception:  # noqa: BLE001
            pass

    return {
        "latitude": str(latitude),
        "longitude": str(longitude),
        "recorded_at": now.isoformat(),
        "deliveries_updated": logs_created,
    }
