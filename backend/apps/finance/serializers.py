from rest_framework import serializers

from .models import PlatformSettings, VendorCommission


class PlatformSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = PlatformSettings
        fields = (
            "id",
            "default_commission_pct",
            "base_delivery_fee",
            "per_km_delivery_fee",
            "free_delivery_threshold",
            "payment_reservation_ttl_minutes",
            "max_delivery_radius_km",
            "auto_assign_delivery",
            "updated_at",
        )
        read_only_fields = ("id", "updated_at")


class VendorCommissionSerializer(serializers.ModelSerializer):
    order_number = serializers.CharField(source="order.order_number", read_only=True)
    store_name = serializers.CharField(source="store.name", read_only=True)

    class Meta:
        model = VendorCommission
        fields = (
            "id",
            "order",
            "order_number",
            "store",
            "store_name",
            "gross_amount",
            "commission_rate_pct",
            "commission_amount",
            "net_vendor_amount",
            "status",
            "settled_at",
            "created_at",
        )
        read_only_fields = fields
