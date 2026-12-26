from datetime import timedelta
from decimal import Decimal

from django.db.models import Count, Sum
from django.db.models.functions import TruncDate
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.views import APIView

from apps.accounts.models import (
    ApprovalStatus,
    DeliveryPartnerProfile,
    User,
    UserRole,
    VendorProfile,
    VerificationStatus,
)
from apps.audit.services import record_audit_log
from apps.orders.models import Order, OrderStatus
from apps.payments.models import Payment
from common.pagination import StandardPageNumberPagination
from common.permissions import IsPlatformAdmin
from common.responses import error_response, success_response

from .models import CommissionStatus, PlatformSettings, VendorCommission
from .serializers import PlatformSettingsSerializer, VendorCommissionSerializer


class AdminAnalyticsOverviewView(APIView):
    permission_classes = [IsPlatformAdmin]

    def get(self, request):
        days = int(request.query_params.get("days", 30)) if str(request.query_params.get("days", "30")).isdigit() else 30
        days = max(7, min(90, days))
        since = timezone.now() - timedelta(days=days)

        valid_orders = Order.objects.exclude(
            status__in=[OrderStatus.PENDING_PAYMENT, OrderStatus.PAYMENT_FAILED]
        )
        gmv = valid_orders.aggregate(total=Sum("total_amount"))["total"] or Decimal("0.00")
        commission_rev = VendorCommission.objects.exclude(
            status=CommissionStatus.REVERSED
        ).aggregate(total=Sum("commission_amount"))["total"] or Decimal("0.00")

        by_status = list(
            Order.objects.values("status").annotate(count=Count("id")).order_by("-count")
        )
        daily_rows = (
            valid_orders.filter(created_at__gte=since)
            .annotate(day=TruncDate("created_at"))
            .values("day")
            .annotate(orders=Count("id"), revenue=Sum("total_amount"))
            .order_by("day")
        )
        revenue_series = [
            {
                "date": str(row["day"]),
                "orders": row["orders"],
                "revenue": float(row["revenue"] or 0),
            }
            for row in daily_rows
        ]

        return success_response(
            data={
                "kpis": {
                    "gmv": str(gmv),
                    "commission_revenue": str(commission_rev),
                    "total_orders": valid_orders.count(),
                    "delivered_orders": valid_orders.filter(status=OrderStatus.DELIVERED).count(),
                    "active_orders": valid_orders.filter(
                        status__in=[
                            OrderStatus.PLACED,
                            OrderStatus.ACCEPTED,
                            OrderStatus.PACKED,
                            OrderStatus.ASSIGNED,
                            OrderStatus.PICKED_UP,
                            OrderStatus.OUT_FOR_DELIVERY,
                        ]
                    ).count(),
                    "total_customers": User.objects.filter(role=UserRole.CUSTOMER).count(),
                    "approved_vendors": VendorProfile.objects.filter(approval_status=ApprovalStatus.APPROVED).count(),
                    "pending_vendors": VendorProfile.objects.filter(approval_status=ApprovalStatus.PENDING).count(),
                    "verified_riders": DeliveryPartnerProfile.objects.filter(
                        verification_status=VerificationStatus.VERIFIED
                    ).count(),
                    "pending_riders": DeliveryPartnerProfile.objects.filter(
                        verification_status=VerificationStatus.PENDING
                    ).count(),
                },
                "orders_by_status": by_status,
                "revenue_series": revenue_series,
            },
            message="Platform analytics retrieved.",
        )


class AdminPaymentsListView(APIView):
    permission_classes = [IsPlatformAdmin]

    def get(self, request):
        qs = Payment.objects.select_related("order").all()
        status_filter = request.query_params.get("status", "").upper()
        if status_filter:
            qs = qs.filter(status=status_filter)
        paginator = StandardPageNumberPagination()
        page = paginator.paginate_queryset(qs, request)
        items = [
            {
                "id": str(p.id),
                "order_id": str(p.order_id),
                "order_number": p.order.order_number,
                "method": p.method,
                "status": p.status,
                "amount": str(p.amount),
                "currency": p.currency,
                "gateway_order_id": p.gateway_order_id,
                "gateway_payment_id": p.gateway_payment_id,
                "failure_reason": p.failure_reason,
                "verified_at": p.verified_at.isoformat() if p.verified_at else None,
                "created_at": p.created_at.isoformat(),
            }
            for p in page
        ]
        return paginator.get_paginated_response(items)


class AdminCommissionsListView(APIView):
    permission_classes = [IsPlatformAdmin]

    def get(self, request):
        qs = VendorCommission.objects.select_related("order", "store").all()
        paginator = StandardPageNumberPagination()
        page = paginator.paginate_queryset(qs, request)
        return paginator.get_paginated_response(VendorCommissionSerializer(page, many=True).data)


class AdminCommissionSettleView(APIView):
    permission_classes = [IsPlatformAdmin]

    def post(self, request, commission_id):
        comm = get_object_or_404(VendorCommission, pk=commission_id)
        if comm.status != CommissionStatus.ACCRUED:
            return error_response(message=f"Commission cannot be settled from status {comm.status}.")
        comm.status = CommissionStatus.SETTLED
        comm.settled_at = timezone.now()
        comm.save(update_fields=["status", "settled_at"])
        record_audit_log(
            action="COMMISSION_SETTLED",
            entity_type="VendorCommission",
            entity_id=comm.id,
            actor=request.user,
            changes={"net_vendor_amount": str(comm.net_vendor_amount)},
            request=request,
        )
        return success_response(
            data={"commission": VendorCommissionSerializer(comm).data},
            message="Commission marked settled.",
        )


class AdminPlatformSettingsView(APIView):
    permission_classes = [IsPlatformAdmin]

    def get(self, request):
        return success_response(
            data={"settings": PlatformSettingsSerializer(PlatformSettings.get_solo()).data},
            message="Platform settings retrieved.",
        )

    def patch(self, request):
        settings_obj = PlatformSettings.get_solo()
        serializer = PlatformSettingsSerializer(settings_obj, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save(updated_by=request.user)
        record_audit_log(
            action="PLATFORM_SETTINGS_UPDATED",
            entity_type="PlatformSettings",
            entity_id=updated.id,
            actor=request.user,
            changes=serializer.data,
            request=request,
        )
        return success_response(
            data={"settings": PlatformSettingsSerializer(updated).data},
            message="Platform settings updated.",
        )
