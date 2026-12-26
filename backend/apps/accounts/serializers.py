"""Serializers for authentication, profile management, and admin RBAC."""
from django.contrib.auth import password_validation
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from .models import (
    CustomerProfile,
    DeliveryPartnerProfile,
    User,
    VehicleType,
    VendorProfile,
)


def _validate_strong_password(password: str, email: str = "", full_name: str = "") -> str:
    temp_user = User(email=email or "user@example.com", full_name=full_name or "User")
    try:
        password_validation.validate_password(password, user=temp_user)
    except DjangoValidationError as exc:
        raise serializers.ValidationError(list(exc.messages)) from exc
    return password


class CustomerProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = CustomerProfile
        fields = ("id", "date_of_birth", "created_at")
        read_only_fields = ("id", "created_at")


class VendorProfileSerializer(serializers.ModelSerializer):
    user_email = serializers.EmailField(source="user.email", read_only=True)
    user_full_name = serializers.CharField(source="user.full_name", read_only=True)
    user_phone = serializers.CharField(source="user.phone", read_only=True)
    user_is_active = serializers.BooleanField(source="user.is_active", read_only=True)

    class Meta:
        model = VendorProfile
        fields = (
            "id",
            "user",
            "user_email",
            "user_full_name",
            "user_phone",
            "user_is_active",
            "business_name",
            "business_license_no",
            "tax_id",
            "approval_status",
            "approved_at",
            "rejection_reason",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "user",
            "approval_status",
            "approved_at",
            "rejection_reason",
            "created_at",
            "updated_at",
        )


class DeliveryPartnerProfileSerializer(serializers.ModelSerializer):
    user_email = serializers.EmailField(source="user.email", read_only=True)
    user_full_name = serializers.CharField(source="user.full_name", read_only=True)
    user_phone = serializers.CharField(source="user.phone", read_only=True)
    user_is_active = serializers.BooleanField(source="user.is_active", read_only=True)

    class Meta:
        model = DeliveryPartnerProfile
        fields = (
            "id",
            "user",
            "user_email",
            "user_full_name",
            "user_phone",
            "user_is_active",
            "vehicle_type",
            "vehicle_number",
            "license_number",
            "verification_status",
            "verified_at",
            "rejection_reason",
            "is_online",
            "is_available",
            "location_consent",
            "last_lat",
            "last_lng",
            "last_location_at",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "user",
            "verification_status",
            "verified_at",
            "rejection_reason",
            "last_lat",
            "last_lng",
            "last_location_at",
            "created_at",
            "updated_at",
        )


class UserSerializer(serializers.ModelSerializer):
    customer_profile = CustomerProfileSerializer(read_only=True)
    vendor_profile = VendorProfileSerializer(read_only=True)
    delivery_profile = DeliveryPartnerProfileSerializer(read_only=True)

    class Meta:
        model = User
        fields = (
            "id",
            "email",
            "phone",
            "full_name",
            "role",
            "is_active",
            "is_email_verified",
            "created_at",
            "customer_profile",
            "vendor_profile",
            "delivery_profile",
        )
        read_only_fields = (
            "id",
            "email",
            "role",
            "is_active",
            "is_email_verified",
            "created_at",
            "customer_profile",
            "vendor_profile",
            "delivery_profile",
        )


class UserUpdateSerializer(serializers.ModelSerializer):
    """Explicit allowlist preventing role/status privilege escalation."""

    class Meta:
        model = User
        fields = ("full_name", "phone")

    def validate_phone(self, value):
        cleaned = (value or "").strip()
        if not cleaned:
            return None
        qs = User.objects.filter(phone=cleaned).exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("This phone number is already in use.")
        return cleaned


class BaseRegistrationSerializer(serializers.Serializer):
    email = serializers.EmailField(max_length=255)
    phone = serializers.CharField(max_length=20, required=False, allow_blank=True)
    full_name = serializers.CharField(max_length=150)
    password = serializers.CharField(write_only=True, min_length=8, max_length=128)
    confirm_password = serializers.CharField(write_only=True, min_length=8, max_length=128)

    def validate_email(self, value):
        normalized = value.strip().lower()
        if User.objects.filter(email=normalized).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return normalized

    def validate_phone(self, value):
        cleaned = (value or "").strip()
        if not cleaned:
            return None
        if User.objects.filter(phone=cleaned).exists():
            raise serializers.ValidationError("An account with this phone number already exists.")
        return cleaned

    def validate(self, attrs):
        if attrs["password"] != attrs["confirm_password"]:
            raise serializers.ValidationError({"confirm_password": ["Passwords do not match."]})
        _validate_strong_password(
            attrs["password"],
            email=attrs.get("email", ""),
            full_name=attrs.get("full_name", ""),
        )
        return attrs


class CustomerRegisterSerializer(BaseRegistrationSerializer):
    pass


class VendorRegisterSerializer(BaseRegistrationSerializer):
    business_name = serializers.CharField(max_length=200)
    business_license_no = serializers.CharField(max_length=100, required=False, allow_blank=True)
    tax_id = serializers.CharField(max_length=100, required=False, allow_blank=True)


class DeliveryPartnerRegisterSerializer(BaseRegistrationSerializer):
    vehicle_type = serializers.ChoiceField(choices=VehicleType.choices, default=VehicleType.BIKE)
    vehicle_number = serializers.CharField(max_length=40, required=False, allow_blank=True)
    license_number = serializers.CharField(max_length=80, required=False, allow_blank=True)


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True)


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, min_length=8, max_length=128)
    confirm_password = serializers.CharField(write_only=True, min_length=8, max_length=128)

    def validate(self, attrs):
        user = self.context["request"].user
        if not user.check_password(attrs["current_password"]):
            raise serializers.ValidationError({"current_password": ["Current password is incorrect."]})
        if attrs["new_password"] != attrs["confirm_password"]:
            raise serializers.ValidationError({"confirm_password": ["Passwords do not match."]})
        _validate_strong_password(attrs["new_password"], email=user.email, full_name=user.full_name)
        return attrs


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField()


class PasswordResetConfirmSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()
    new_password = serializers.CharField(write_only=True, min_length=8, max_length=128)
    confirm_password = serializers.CharField(write_only=True, min_length=8, max_length=128)

    def validate(self, attrs):
        if attrs["new_password"] != attrs["confirm_password"]:
            raise serializers.ValidationError({"confirm_password": ["Passwords do not match."]})
        return attrs


class AdminUserStatusSerializer(serializers.Serializer):
    is_active = serializers.BooleanField()
    reason = serializers.CharField(max_length=500, required=False, allow_blank=True)


class RejectionReasonSerializer(serializers.Serializer):
    reason = serializers.CharField(min_length=3, max_length=500)
