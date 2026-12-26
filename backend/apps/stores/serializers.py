from rest_framework import serializers

from apps.catalog.models import CategoryType

from .models import DayOfWeek, Store, StoreOperatingHours


class StoreOperatingHoursSerializer(serializers.ModelSerializer):
    day_label = serializers.CharField(source="get_day_of_week_display", read_only=True)

    class Meta:
        model = StoreOperatingHours
        fields = ("id", "day_of_week", "day_label", "open_time", "close_time", "is_closed")
        read_only_fields = ("id", "day_label")

    def validate(self, attrs):
        is_closed = attrs.get("is_closed", False)
        open_time = attrs.get("open_time")
        close_time = attrs.get("close_time")
        if not is_closed and open_time and close_time and open_time >= close_time:
            raise serializers.ValidationError(
                {"close_time": ["Closing time must be later than opening time."]}
            )
        return attrs


class StoreOperatingHoursBulkSerializer(serializers.Serializer):
    hours = StoreOperatingHoursSerializer(many=True)

    def validate_hours(self, value):
        seen = set()
        valid_days = {choice.value for choice in DayOfWeek}
        for entry in value:
            day = entry["day_of_week"]
            if day not in valid_days:
                raise serializers.ValidationError("day_of_week must be between 0 (Mon) and 6 (Sun).")
            if day in seen:
                raise serializers.ValidationError(f"Duplicate entry for day_of_week={day}.")
            seen.add(day)
        return value


class StorePublicSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source="category.name", read_only=True, default=None)
    category_slug = serializers.CharField(source="category.slug", read_only=True, default=None)
    operating_hours = StoreOperatingHoursSerializer(many=True, read_only=True)
    distance_km = serializers.FloatField(read_only=True, default=None)

    class Meta:
        model = Store
        fields = (
            "id",
            "name",
            "slug",
            "description",
            "category",
            "category_name",
            "category_slug",
            "logo",
            "banner",
            "phone",
            "address_line",
            "city",
            "state",
            "postal_code",
            "latitude",
            "longitude",
            "delivery_radius_km",
            "min_order_amount",
            "is_open",
            "avg_rating",
            "review_count",
            "operating_hours",
            "distance_km",
        )
        read_only_fields = fields

    def to_representation(self, instance):
        data = super().to_representation(instance)
        if instance.logo:
            data["logo"] = instance.logo.url
        if instance.banner:
            data["banner"] = instance.banner.url
        return data


class StoreVendorSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source="category.name", read_only=True, default=None)
    vendor_business_name = serializers.CharField(source="vendor.business_name", read_only=True)
    vendor_email = serializers.EmailField(source="vendor.user.email", read_only=True)
    operating_hours = StoreOperatingHoursSerializer(many=True, read_only=True)

    class Meta:
        model = Store
        fields = (
            "id",
            "vendor",
            "vendor_business_name",
            "vendor_email",
            "category",
            "category_name",
            "name",
            "slug",
            "description",
            "logo",
            "banner",
            "phone",
            "email",
            "address_line",
            "city",
            "state",
            "postal_code",
            "latitude",
            "longitude",
            "delivery_radius_km",
            "min_order_amount",
            "approval_status",
            "approved_at",
            "rejection_reason",
            "is_open",
            "is_active",
            "avg_rating",
            "review_count",
            "operating_hours",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "vendor",
            "slug",
            "approval_status",
            "approved_at",
            "rejection_reason",
            "is_active",
            "avg_rating",
            "review_count",
            "operating_hours",
            "created_at",
            "updated_at",
        )

    def validate_category(self, value):
        if value is None:
            return value
        if not value.is_active:
            raise serializers.ValidationError("Selected category is inactive.")
        if value.category_type not in (CategoryType.STORE, CategoryType.BOTH):
            raise serializers.ValidationError("Selected category is not valid for stores.")
        return value


class StoreStatusToggleSerializer(serializers.Serializer):
    is_open = serializers.BooleanField()
