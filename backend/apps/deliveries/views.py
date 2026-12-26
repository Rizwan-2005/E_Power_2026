from decimal import Decimal

from django.db.models import Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.views import APIView

from apps.accounts.models import DeliveryPartnerProfile
from apps.accounts.serializers import DeliveryPartnerProfileSerializer, RejectionReasonSerializer
from apps.orders.models import Order, OrderStatus
from apps.orders.state_machine import InvalidOrderTransitionError, UnauthorizedTransitionError
from common.permissions import IsPlatformAdmin, IsVerifiedDeliveryPartner
from common.responses import error_response, success_response

from .models import Delivery, DeliveryStatus
from .serializers import DeliverySerializer, LocationUpdateSerializer
from .services import (
    ACTIVE_DELIVERY_STATUSES,
    DeliveryAssignmentError,
    assign_delivery_partner,
    get_ranked_available_partners,
    record_partner_location,
    update_delivery_progress,
)


class DeliveryProfileMeView(APIView):
    permission_classes = [IsVerifiedDeliveryPartner]

    def get(self, request):
        return success_response(
            data={"profile": DeliveryPartnerProfileSerializer(request.user.delivery_profile).data},
            message="Delivery partner profile retrieved.",
        )


class DeliveryAvailabilityView(APIView):
    permission_classes = [IsVerifiedDeliveryPartner]

    def patch(self, request):
        profile = request.user.delivery_profile
        if "is_online" in request.data:
            profile.is_online = bool(request.data["is_online"])
        if "is_available" in request.data:
            profile.is_available = bool(request.data["is_available"])
        profile.save(update_fields=["is_online", "is_available", "updated_at"])
        return success_response(
            data={"profile": DeliveryPartnerProfileSerializer(profile).data},
            message=f"You are now {'online' if profile.is_online else 'offline'}.",
        )


class DeliveryLocationConsentView(APIView):
    permission_classes = [IsVerifiedDeliveryPartner]

    def patch(self, request):
        profile = request.user.delivery_profile
        consent = bool(request.data.get("location_consent", False))
        profile.location_consent = consent
        update_fields = ["location_consent", "updated_at"]
        if not consent:
            profile.last_lat = None
            profile.last_lng = None
            profile.last_location_at = None
            update_fields.extend(["last_lat", "last_lng", "last_location_at"])
        profile.save(update_fields=update_fields)
        return success_response(
            data={"profile": DeliveryPartnerProfileSerializer(profile).data},
            message="Location sharing preference updated.",
        )


class DeliveryLocationPingView(APIView):
    permission_classes = [IsVerifiedDeliveryPartner]

    def post(self, request):
        serializer = LocationUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            result = record_partner_location(
                partner=request.user.delivery_profile,
                latitude=serializer.validated_data["latitude"],
                longitude=serializer.validated_data["longitude"],
                accuracy_m=serializer.validated_data.get("accuracy_m"),
            )
        except DeliveryAssignmentError as exc:
            return error_response(message=str(exc), status_code=status.HTTP_400_BAD_REQUEST)
        return success_response(data=result, message="Location updated.")


class DeliveryAssignedListView(APIView):
    permission_classes = [IsVerifiedDeliveryPartner]

    def get(self, request):
        qs = (
            Delivery.objects.select_related("order", "partner__user")
            .prefetch_related("location_logs")
            .filter(partner=request.user.delivery_profile, status__in=ACTIVE_DELIVERY_STATUSES)
        )
        return success_response(
            data={"items": DeliverySerializer(qs, many=True).data},
            message="Assigned deliveries retrieved.",
        )


class DeliveryHistoryListView(APIView):
    permission_classes = [IsVerifiedDeliveryPartner]

    def get(self, request):
        qs = (
            Delivery.objects.select_related("order", "partner__user")
            .prefetch_related("location_logs")
            .filter(
                partner=request.user.delivery_profile,
                status__in=(DeliveryStatus.DELIVERED, DeliveryStatus.FAILED, DeliveryStatus.RETURNED),
            )
        )
        return success_response(
            data={"items": DeliverySerializer(qs, many=True).data},
            message="Delivery history retrieved.",
        )


class DeliveryDetailView(APIView):
    permission_classes = [IsVerifiedDeliveryPartner]

    def get(self, request, delivery_id):
        delivery = get_object_or_404(
            Delivery.objects.select_related("order", "partner__user").prefetch_related("location_logs"),
            pk=delivery_id,
            partner=request.user.delivery_profile,
        )
        return success_response(
            data={"delivery": DeliverySerializer(delivery).data},
            message="Delivery retrieved.",
        )


class _DeliveryTransitionView(APIView):
    permission_classes = [IsVerifiedDeliveryPartner]
    next_order_status = None
    next_delivery_status = None
    requires_reason = False

    def post(self, request, delivery_id):
        delivery = get_object_or_404(
            Delivery.objects.select_related("order"),
            pk=delivery_id,
            partner=request.user.delivery_profile,
        )
        note = str(request.data.get("note", ""))[:255]
        if self.requires_reason:
            serializer = RejectionReasonSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            note = serializer.validated_data["reason"]
        try:
            updated = update_delivery_progress(
                delivery=delivery,
                partner=request.user.delivery_profile,
                next_order_status=self.next_order_status,
                next_delivery_status=self.next_delivery_status,
                note=note,
                request=request,
            )
        except InvalidOrderTransitionError as exc:
            return error_response(message=exc.message, status_code=status.HTTP_409_CONFLICT)
        except UnauthorizedTransitionError as exc:
            return error_response(message=exc.message, status_code=status.HTTP_403_FORBIDDEN)
        except DeliveryAssignmentError as exc:
            return error_response(message=str(exc), status_code=status.HTTP_400_BAD_REQUEST)
        return success_response(
            data={"delivery": DeliverySerializer(updated).data},
            message=f"Delivery updated to {self.next_delivery_status}.",
        )


class DeliveryPickupView(_DeliveryTransitionView):
    next_order_status = OrderStatus.PICKED_UP
    next_delivery_status = DeliveryStatus.PICKED_UP


class DeliveryOutForDeliveryView(_DeliveryTransitionView):
    next_order_status = OrderStatus.OUT_FOR_DELIVERY
    next_delivery_status = DeliveryStatus.OUT_FOR_DELIVERY


class DeliveryCompleteView(_DeliveryTransitionView):
    next_order_status = OrderStatus.DELIVERED
    next_delivery_status = DeliveryStatus.DELIVERED


class DeliveryFailView(_DeliveryTransitionView):
    next_order_status = OrderStatus.DELIVERY_FAILED
    next_delivery_status = DeliveryStatus.FAILED
    requires_reason = True


class DeliveryEarningsView(APIView):
    permission_classes = [IsVerifiedDeliveryPartner]

    def get(self, request):
        completed = Delivery.objects.filter(
            partner=request.user.delivery_profile, status=DeliveryStatus.DELIVERED
        )
        today = timezone.now().date()
        today_qs = completed.filter(delivered_at__date=today)
        total_earnings = completed.aggregate(total=Sum("partner_earning"))["total"] or Decimal("0.00")
        today_earnings = today_qs.aggregate(total=Sum("partner_earning"))["total"] or Decimal("0.00")
        return success_response(
            data={
                "total_deliveries": completed.count(),
                "today_deliveries": today_qs.count(),
                "total_earnings": str(total_earnings),
                "today_earnings": str(today_earnings),
            },
            message="Earnings summary retrieved.",
        )


# --- Admin Assignment APIs ---

class AdminAvailablePartnersForOrderView(APIView):
    permission_classes = [IsPlatformAdmin]

    def get(self, request, order_id):
        order = get_object_or_404(Order.objects.select_related("store"), pk=order_id)
        ranked = get_ranked_available_partners(order.store)
        items = [
            {
                "id": str(p.id),
                "full_name": p.user.full_name,
                "email": p.user.email,
                "phone": p.user.phone,
                "vehicle_type": p.vehicle_type,
                "distance_km": dist,
                "active_deliveries": active_cnt,
            }
            for p, dist, active_cnt in ranked
        ]
        return success_response(data={"items": items}, message="Available delivery partners retrieved.")


class AdminAssignDeliveryPartnerView(APIView):
    permission_classes = [IsPlatformAdmin]

    def post(self, request, order_id):
        order = get_object_or_404(Order.objects.select_related("store"), pk=order_id)
        partner_id = request.data.get("partner_id")
        partner = None
        if partner_id:
            partner = get_object_or_404(DeliveryPartnerProfile.objects.select_related("user"), pk=partner_id)
        try:
            delivery = assign_delivery_partner(
                order=order,
                actor=request.user,
                partner=partner,
                allow_reassign=bool(request.data.get("allow_reassign", False)),
                request=request,
            )
        except DeliveryAssignmentError as exc:
            return error_response(message=str(exc), status_code=status.HTTP_409_CONFLICT)
        return success_response(
            data={"delivery": DeliverySerializer(delivery).data},
            message="Delivery partner assigned successfully.",
        )
