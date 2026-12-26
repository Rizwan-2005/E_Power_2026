from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.views import APIView

from apps.audit.services import record_audit_log
from common.permissions import IsPlatformAdmin
from common.responses import success_response

from .models import Coupon
from .serializers import CouponSerializer


class AdminCouponListCreateView(APIView):
    permission_classes = [IsPlatformAdmin]

    def get(self, request):
        coupons = Coupon.objects.select_related("store").all()
        return success_response(
            data={"items": CouponSerializer(coupons, many=True).data},
            message="Coupons retrieved.",
        )

    def post(self, request):
        serializer = CouponSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        coupon = serializer.save()
        record_audit_log(
            action="COUPON_CREATED",
            entity_type="Coupon",
            entity_id=coupon.id,
            actor=request.user,
            changes={"code": coupon.code, "value": str(coupon.discount_value)},
            request=request,
        )
        return success_response(
            data={"coupon": CouponSerializer(coupon).data},
            message="Coupon created.",
            status_code=status.HTTP_201_CREATED,
        )


class AdminCouponDetailView(APIView):
    permission_classes = [IsPlatformAdmin]

    def patch(self, request, coupon_id):
        coupon = get_object_or_404(Coupon, pk=coupon_id)
        serializer = CouponSerializer(coupon, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        record_audit_log(
            action="COUPON_UPDATED",
            entity_type="Coupon",
            entity_id=updated.id,
            actor=request.user,
            changes={"code": updated.code, "is_active": updated.is_active},
            request=request,
        )
        return success_response(
            data={"coupon": CouponSerializer(updated).data},
            message="Coupon updated.",
        )

    def delete(self, request, coupon_id):
        coupon = get_object_or_404(Coupon, pk=coupon_id)
        cid = coupon.id
        code = coupon.code
        coupon.delete()
        record_audit_log(
            action="COUPON_DELETED",
            entity_type="Coupon",
            entity_id=cid,
            actor=request.user,
            changes={"code": code},
            request=request,
        )
        return success_response(message="Coupon deleted.")
