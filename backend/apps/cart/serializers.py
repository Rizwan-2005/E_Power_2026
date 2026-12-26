from decimal import Decimal

from rest_framework import serializers

from .models import Cart, CartItem


class CartItemSerializer(serializers.ModelSerializer):
    product_id = serializers.UUIDField(source="product.id", read_only=True)
    product_name = serializers.CharField(source="product.name", read_only=True)
    unit = serializers.CharField(source="product.unit", read_only=True)
    unit_price = serializers.DecimalField(
        source="product.price", max_digits=10, decimal_places=2, read_only=True
    )
    tax_rate = serializers.DecimalField(
        source="product.tax_rate", max_digits=5, decimal_places=2, read_only=True
    )
    available_quantity = serializers.IntegerField(
        source="product.inventory.available_quantity", read_only=True
    )
    is_orderable = serializers.BooleanField(source="product.is_orderable", read_only=True)
    primary_image = serializers.SerializerMethodField()
    line_total = serializers.SerializerMethodField()

    class Meta:
        model = CartItem
        fields = (
            "id",
            "product_id",
            "product_name",
            "unit",
            "unit_price",
            "tax_rate",
            "quantity",
            "line_total",
            "available_quantity",
            "is_orderable",
            "primary_image",
        )

    def get_primary_image(self, obj):
        imgs = list(obj.product.images.all())
        if not imgs:
            return None
        primary = next((i for i in imgs if i.is_primary), imgs[0])
        request = self.context.get("request")
        url = primary.image.url
        return request.build_absolute_uri(url) if request else url

    def get_line_total(self, obj) -> str:
        return str((Decimal(obj.product.price) * obj.quantity).quantize(Decimal("0.01")))


class CartSerializer(serializers.ModelSerializer):
    store_name = serializers.CharField(source="store.name", read_only=True, default=None)
    store_slug = serializers.CharField(source="store.slug", read_only=True, default=None)
    min_order_amount = serializers.DecimalField(
        source="store.min_order_amount", max_digits=10, decimal_places=2, read_only=True, default=None
    )
    items = CartItemSerializer(many=True, read_only=True)
    subtotal = serializers.SerializerMethodField()
    tax_amount = serializers.SerializerMethodField()
    item_count = serializers.SerializerMethodField()

    class Meta:
        model = Cart
        fields = (
            "id",
            "store",
            "store_name",
            "store_slug",
            "min_order_amount",
            "items",
            "item_count",
            "subtotal",
            "tax_amount",
            "updated_at",
        )

    def get_subtotal(self, obj) -> str:
        total = sum((Decimal(item.product.price) * item.quantity for item in obj.items.all()), Decimal("0.00"))
        return str(total.quantize(Decimal("0.01")))

    def get_tax_amount(self, obj) -> str:
        tax = sum(
            (
                Decimal(item.product.price) * item.quantity * Decimal(item.product.tax_rate) / Decimal("100")
                for item in obj.items.all()
            ),
            Decimal("0.00"),
        )
        return str(tax.quantize(Decimal("0.01")))

    def get_item_count(self, obj) -> int:
        return sum(item.quantity for item in obj.items.all())


class CartItemAddSerializer(serializers.Serializer):
    product_id = serializers.UUIDField()
    quantity = serializers.IntegerField(min_value=1, max_value=99, default=1)
    replace_cart = serializers.BooleanField(default=False)


class CartItemUpdateSerializer(serializers.Serializer):
    quantity = serializers.IntegerField(min_value=1, max_value=99)
