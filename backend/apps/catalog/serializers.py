from rest_framework import serializers

from apps.stores.models import Store

from .models import Category, CategoryType, Inventory, Product, ProductImage, StockMovement, StockMovementReason


class CategorySerializer(serializers.ModelSerializer):
    parent_name = serializers.CharField(source="parent.name", read_only=True, default=None)
    image = serializers.ImageField(required=False, allow_null=True, use_url=True)

    class Meta:
        model = Category
        fields = (
            "id",
            "parent",
            "parent_name",
            "name",
            "slug",
            "category_type",
            "image",
            "is_active",
            "sort_order",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "slug", "created_at", "updated_at")

    def to_representation(self, instance):
        data = super().to_representation(instance)
        if instance.image:
            data["image"] = instance.image.url
        return data


class ProductImageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductImage
        fields = ("id", "image", "alt_text", "is_primary", "sort_order", "created_at")
        read_only_fields = ("id", "created_at")

    def to_representation(self, instance):
        data = super().to_representation(instance)
        if instance.image:
            data["image"] = instance.image.url
        return data


class InventorySerializer(serializers.ModelSerializer):
    available_quantity = serializers.IntegerField(read_only=True)
    stock_status = serializers.CharField(read_only=True)

    class Meta:
        model = Inventory
        fields = (
            "id",
            "stock_quantity",
            "reserved_quantity",
            "available_quantity",
            "low_stock_threshold",
            "is_available",
            "stock_status",
            "updated_at",
        )
        read_only_fields = fields


class StockMovementSerializer(serializers.ModelSerializer):
    actor_email = serializers.EmailField(source="actor.email", read_only=True, default=None)

    class Meta:
        model = StockMovement
        fields = ("id", "delta", "reason", "reference_order_id", "actor_email", "note", "created_at")
        read_only_fields = fields


class ProductPublicSerializer(serializers.ModelSerializer):
    store_name = serializers.CharField(source="store.name", read_only=True)
    store_slug = serializers.CharField(source="store.slug", read_only=True)
    category_name = serializers.CharField(source="category.name", read_only=True, default=None)
    images = ProductImageSerializer(many=True, read_only=True)
    primary_image = serializers.SerializerMethodField()
    inventory = InventorySerializer(read_only=True)
    is_orderable = serializers.BooleanField(read_only=True)

    class Meta:
        model = Product
        fields = (
            "id",
            "store",
            "store_name",
            "store_slug",
            "category",
            "category_name",
            "name",
            "slug",
            "sku",
            "description",
            "unit",
            "price",
            "compare_at_price",
            "tax_rate",
            "is_featured",
            "avg_rating",
            "review_count",
            "primary_image",
            "images",
            "inventory",
            "is_orderable",
            "created_at",
        )
        read_only_fields = fields

    def get_primary_image(self, obj):
        images = list(obj.images.all())
        if not images:
            return None
        primary = next((i for i in images if i.is_primary), images[0])
        return primary.image.url


class ProductVendorSerializer(serializers.ModelSerializer):
    store_name = serializers.CharField(source="store.name", read_only=True)
    category_name = serializers.CharField(source="category.name", read_only=True, default=None)
    images = ProductImageSerializer(many=True, read_only=True)
    inventory = InventorySerializer(read_only=True)
    is_orderable = serializers.BooleanField(read_only=True)
    initial_stock = serializers.IntegerField(write_only=True, required=False, default=0, min_value=0)
    low_stock_threshold = serializers.IntegerField(
        write_only=True, required=False, default=5, min_value=0
    )
    is_available = serializers.BooleanField(write_only=True, required=False, default=True)

    class Meta:
        model = Product
        fields = (
            "id",
            "store",
            "store_name",
            "category",
            "category_name",
            "name",
            "slug",
            "sku",
            "description",
            "unit",
            "price",
            "compare_at_price",
            "tax_rate",
            "is_active",
            "is_featured",
            "avg_rating",
            "review_count",
            "images",
            "inventory",
            "is_orderable",
            "initial_stock",
            "low_stock_threshold",
            "is_available",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "slug",
            "avg_rating",
            "review_count",
            "images",
            "inventory",
            "is_orderable",
            "created_at",
            "updated_at",
        )

    def validate_store(self, value: Store):
        request = self.context.get("request")
        if request and value.vendor_id != request.user.vendor_profile.id:
            raise serializers.ValidationError("You can only manage products in your own stores.")
        return value

    def validate_category(self, value):
        if value is None:
            return value
        if not value.is_active:
            raise serializers.ValidationError("Selected category is inactive.")
        if value.category_type not in (CategoryType.PRODUCT, CategoryType.BOTH):
            raise serializers.ValidationError("Selected category is not valid for products.")
        return value

    def validate(self, attrs):
        price = attrs.get("price", getattr(self.instance, "price", None))
        compare_at = attrs.get("compare_at_price", getattr(self.instance, "compare_at_price", None))
        if compare_at is not None and price is not None and compare_at < price:
            raise serializers.ValidationError(
                {"compare_at_price": ["Compare-at price must be greater than or equal to price."]}
            )
        return attrs


class InventoryAdjustSerializer(serializers.Serializer):
    delta = serializers.IntegerField(default=0)
    reason = serializers.ChoiceField(
        choices=[
            StockMovementReason.RESTOCK,
            StockMovementReason.ADJUSTMENT,
            StockMovementReason.RETURN,
        ],
        default=StockMovementReason.RESTOCK,
    )
    note = serializers.CharField(max_length=255, required=False, allow_blank=True)
    is_available = serializers.BooleanField(required=False)
    low_stock_threshold = serializers.IntegerField(required=False, min_value=0)
