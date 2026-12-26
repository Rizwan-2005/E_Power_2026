from rest_framework import serializers

from .models import Coupon


class CouponSerializer(serializers.ModelSerializer):
    store_name = serializers.CharField(source="store.name", read_only=True, default=None)

    class Meta:
        model = Coupon
        fields = (
            "id",
            "code",
            "title",
            "discount_type",
            "discount_value",
            "min_order_amount",
            "max_discount_amount",
            "usage_limit_total",
            "usage_limit_per_user",
            "used_count",
            "store",
            "store_name",
            "starts_at",
            "expires_at",
            "is_active",
            "created_at",
        )
        read_only_fields = ("id", "used_count", "created_at")
