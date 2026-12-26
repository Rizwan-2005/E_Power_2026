from rest_framework import serializers

from .models import Order, OrderItem, OrderStatusHistory, PaymentMethod


class OrderItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrderItem
        fields = (
            "id",
            "product",
            "product_name_snapshot",
            "sku_snapshot",
            "unit_snapshot",
            "unit_price_snapshot",
            "tax_rate_snapshot",
            "quantity",
            "line_total",
        )
        read_only_fields = fields


class OrderStatusHistorySerializer(serializers.ModelSerializer):
    actor_email = serializers.EmailField(source="actor.email", read_only=True, default=None)

    class Meta:
        model = OrderStatusHistory
        fields = ("id", "from_status", "to_status", "actor_email", "actor_role", "note", "created_at")
        read_only_fields = fields


class OrderSerializer(serializers.ModelSerializer):
    store_name = serializers.CharField(source="store.name", read_only=True)
    store_slug = serializers.CharField(source="store.slug", read_only=True)
    customer_email = serializers.EmailField(source="customer.user.email", read_only=True)
    customer_name = serializers.CharField(source="customer.user.full_name", read_only=True)
    items = OrderItemSerializer(many=True, read_only=True)
    status_history = OrderStatusHistorySerializer(many=True, read_only=True)

    class Meta:
        model = Order
        fields = (
            "id",
            "order_number",
            "store",
            "store_name",
            "store_slug",
            "customer_name",
            "customer_email",
            "status",
            "payment_method",
            "payment_status",
            "subtotal",
            "discount_amount",
            "tax_amount",
            "delivery_fee",
            "total_amount",
            "coupon_code_snapshot",
            "delivery_address_snapshot",
            "distance_km",
            "customer_notes",
            "rejection_reason",
            "cancellation_reason",
            "items",
            "status_history",
            "placed_at",
            "created_at",
            "updated_at",
        )
        read_only_fields = fields


class CheckoutSerializer(serializers.Serializer):
    address_id = serializers.UUIDField()
    payment_method = serializers.ChoiceField(choices=PaymentMethod.choices)
    coupon_code = serializers.CharField(max_length=40, required=False, allow_blank=True)
    customer_notes = serializers.CharField(max_length=500, required=False, allow_blank=True)
    idempotency_key = serializers.CharField(max_length=120, required=False, allow_blank=True)


class CouponPreviewSerializer(serializers.Serializer):
    coupon_code = serializers.CharField(max_length=40)
    address_id = serializers.UUIDField(required=False, allow_null=True)
