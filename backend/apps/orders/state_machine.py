"""Strict backend-enforced order state machine and transactional transitions."""
from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from apps.accounts.models import UserRole
from apps.audit.services import record_audit_log
from apps.finance.models import CommissionStatus, PlatformSettings, VendorCommission

from .models import Order, OrderPaymentStatus, OrderStatus, OrderStatusHistory
from .services import release_order_stock

# Explicit allowed transition matrix: (from_status, to_status) -> allowed actor roles
TRANSITION_MATRIX: dict[tuple[str, str], set[str]] = {
    (OrderStatus.PENDING_PAYMENT, OrderStatus.PLACED): {UserRole.ADMIN},
    (OrderStatus.PENDING_PAYMENT, OrderStatus.PAYMENT_FAILED): {UserRole.CUSTOMER, UserRole.ADMIN},
    (OrderStatus.PLACED, OrderStatus.ACCEPTED): {UserRole.VENDOR, UserRole.ADMIN},
    (OrderStatus.PLACED, OrderStatus.REJECTED): {UserRole.VENDOR, UserRole.ADMIN},
    (OrderStatus.PLACED, OrderStatus.CANCELLED): {UserRole.CUSTOMER, UserRole.ADMIN},
    (OrderStatus.ACCEPTED, OrderStatus.PACKED): {UserRole.VENDOR, UserRole.ADMIN},
    (OrderStatus.ACCEPTED, OrderStatus.CANCELLED): {UserRole.VENDOR, UserRole.ADMIN},
    (OrderStatus.PACKED, OrderStatus.ASSIGNED): {UserRole.ADMIN},
    (OrderStatus.ASSIGNED, OrderStatus.PICKED_UP): {UserRole.DELIVERY_PARTNER, UserRole.ADMIN},
    (OrderStatus.PICKED_UP, OrderStatus.OUT_FOR_DELIVERY): {UserRole.DELIVERY_PARTNER, UserRole.ADMIN},
    (OrderStatus.OUT_FOR_DELIVERY, OrderStatus.DELIVERED): {UserRole.DELIVERY_PARTNER, UserRole.ADMIN},
    (OrderStatus.OUT_FOR_DELIVERY, OrderStatus.DELIVERY_FAILED): {UserRole.DELIVERY_PARTNER, UserRole.ADMIN},
    (OrderStatus.DELIVERY_FAILED, OrderStatus.ASSIGNED): {UserRole.ADMIN},
    (OrderStatus.DELIVERY_FAILED, OrderStatus.RETURNED): {UserRole.ADMIN},
    (OrderStatus.DELIVERED, OrderStatus.RETURNED): {UserRole.ADMIN},
}


class InvalidOrderTransitionError(Exception):
    def __init__(self, message: str):
        super().__init__(message)
        self.message = message


class UnauthorizedTransitionError(Exception):
    def __init__(self, message: str):
        super().__init__(message)
        self.message = message


def _accrue_vendor_commission(order: Order) -> None:
    if VendorCommission.objects.filter(order=order).exists():
        return
    settings_obj = PlatformSettings.get_solo()
    rate = Decimal(settings_obj.default_commission_pct)
    gross = Decimal(order.subtotal) - Decimal(order.discount_amount)
    gross = max(Decimal("0.00"), gross)
    commission_amount = (gross * rate / Decimal("100")).quantize(Decimal("0.01"))
    net_amount = (gross - commission_amount).quantize(Decimal("0.01"))
    VendorCommission.objects.create(
        order=order,
        store=order.store,
        gross_amount=gross,
        commission_rate_pct=rate,
        commission_amount=commission_amount,
        net_vendor_amount=net_amount,
        status=CommissionStatus.ACCRUED,
    )


@transaction.atomic
def transition_order_status(
    *,
    order: Order,
    to_status: str,
    actor,
    note: str = "",
    allow_system: bool = False,
    request=None,
) -> Order:
    """Validate and apply an order state transition under row-level lock."""
    order = Order.objects.select_for_update().select_related("store").get(pk=order.pk)
    from_status = order.status

    if from_status == to_status:
        raise InvalidOrderTransitionError(f"Order is already in status {to_status}.")

    allowed_roles = TRANSITION_MATRIX.get((from_status, to_status))
    if allowed_roles is None:
        raise InvalidOrderTransitionError(
            f"Invalid order status transition from {from_status} to {to_status}."
        )

    actor_role = getattr(actor, "role", "SYSTEM") if actor else "SYSTEM"
    if not allow_system and actor_role not in allowed_roles:
        raise UnauthorizedTransitionError(
            f"Role {actor_role} is not permitted to move order from {from_status} to {to_status}."
        )

    order.status = to_status
    update_fields = ["status", "updated_at"]

    if to_status == OrderStatus.REJECTED:
        order.rejection_reason = note
        update_fields.append("rejection_reason")
    elif to_status == OrderStatus.CANCELLED:
        order.cancellation_reason = note
        update_fields.append("cancellation_reason")
    elif to_status == OrderStatus.PLACED and not order.placed_at:
        order.placed_at = timezone.now()
        update_fields.append("placed_at")

    if to_status in (OrderStatus.REJECTED, OrderStatus.CANCELLED):
        release_order_stock(
            order,
            reason=note or f"Order {to_status.lower()}",
            restore_deducted=True,
        )
        if order.payment_status == OrderPaymentStatus.PAID:
            order.payment_status = OrderPaymentStatus.REFUNDED
            update_fields.append("payment_status")
    elif to_status == OrderStatus.DELIVERED:
        if order.payment_status == OrderPaymentStatus.COD_PENDING:
            order.payment_status = OrderPaymentStatus.PAID
            update_fields.append("payment_status")
        _accrue_vendor_commission(order)
    elif to_status == OrderStatus.RETURNED:
        VendorCommission.objects.filter(order=order).update(status=CommissionStatus.REVERSED)

    order.save(update_fields=list(set(update_fields)))

    history = OrderStatusHistory.objects.create(
        order=order,
        from_status=from_status,
        to_status=to_status,
        actor=actor if actor and getattr(actor, "is_authenticated", False) else None,
        actor_role=actor_role,
        note=(note or "")[:255],
    )

    record_audit_log(
        action="ORDER_STATUS_CHANGED",
        entity_type="Order",
        entity_id=order.id,
        actor=actor,
        changes={
            "order_number": order.order_number,
            "from": from_status,
            "to": to_status,
            "note": note,
        },
        request=request,
    )

    # Best-effort real-time broadcast (Phase 9 WS consumers receive this safely)
    try:
        from apps.notifications.services import broadcast_order_event

        broadcast_order_event(
            order=order,
            event_type="order_status_updated",
            extra={"from_status": from_status, "to_status": to_status, "note": history.note},
        )
    except Exception:  # noqa: BLE001
        pass

    return order
