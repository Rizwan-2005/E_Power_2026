from decimal import Decimal

from rest_framework import serializers

from .models import Delivery, DeliveryLocationLog


class DeliveryLocationLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = DeliveryLocationLog
        fields = ("id", "latitude", "longitude", "accuracy_m", "recorded_at")
        read_only_fields = fields


class DeliverySerializer(serializers.ModelSerializer):
    order_id = serializers.UUIDField(source="order.id", read_only=True)
    order_number = serializers.CharField(source="order.order_number", read_only=True)
    order_status = serializers.CharField(source="order.status", read_only=True)
    payment_method = serializers.CharField(source="order.payment_method", read_only=True)
    order_total = serializers.DecimalField(
        source="order.total_amount", max_digits=10, decimal_places=2, read_only=True
    )
    partner_name = serializers.CharField(source="partner.user.full_name", read_only=True, default=None)
    partner_phone = serializers.CharField(source="partner.user.phone", read_only=True, default=None)
    latest_location = serializers.SerializerMethodField()

    class Meta:
        model = Delivery
        fields = (
            "id",
            "order_id",
            "order_number",
            "order_status",
            "payment_method",
            "order_total",
            "partner",
            "partner_name",
            "partner_phone",
            "status",
            "pickup_address_snapshot",
            "dropoff_address_snapshot",
            "distance_km",
            "delivery_fee",
            "partner_earning",
            "assigned_at",
            "picked_up_at",
            "out_for_delivery_at",
            "delivered_at",
            "failure_reason",
            "latest_location",
            "created_at",
        )
        read_only_fields = fields

    def get_latest_location(self, obj):
        log = obj.location_logs.first()
        if not log:
            return None
        return DeliveryLocationLogSerializer(log).data


class LocationUpdateSerializer(serializers.Serializer):
    latitude = serializers.DecimalField(
        max_digits=9, decimal_places=6, min_value=Decimal("-90"), max_value=Decimal("90")
    )
    longitude = serializers.DecimalField(
        max_digits=9, decimal_places=6, min_value=Decimal("-180"), max_value=Decimal("180")
    )
    accuracy_m = serializers.FloatField(required=False, allow_null=True, min_value=0)
