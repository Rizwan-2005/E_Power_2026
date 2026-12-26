"""Transactional business services for accounts, auth, and approvals."""
from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.core.mail import send_mail
from django.db import transaction
from django.utils import timezone
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode

from apps.audit.services import record_audit_log

from .models import (
    ApprovalStatus,
    CustomerProfile,
    DeliveryPartnerProfile,
    User,
    UserRole,
    VendorProfile,
    VerificationStatus,
)


@transaction.atomic
def register_customer(validated_data: dict, request=None) -> User:
    user = User.objects.create_user(
        email=validated_data["email"],
        password=validated_data["password"],
        full_name=validated_data["full_name"],
        phone=validated_data.get("phone"),
        role=UserRole.CUSTOMER,
        is_active=True,
    )
    CustomerProfile.objects.create(user=user)
    record_audit_log(
        action="USER_REGISTERED_CUSTOMER",
        entity_type="User",
        entity_id=user.id,
        actor=user,
        changes={"email": user.email, "role": user.role},
        request=request,
    )
    return user


@transaction.atomic
def register_vendor(validated_data: dict, request=None) -> User:
    user = User.objects.create_user(
        email=validated_data["email"],
        password=validated_data["password"],
        full_name=validated_data["full_name"],
        phone=validated_data.get("phone"),
        role=UserRole.VENDOR,
        is_active=True,
    )
    VendorProfile.objects.create(
        user=user,
        business_name=validated_data["business_name"],
        business_license_no=validated_data.get("business_license_no", ""),
        tax_id=validated_data.get("tax_id", ""),
        approval_status=ApprovalStatus.PENDING,
    )
    record_audit_log(
        action="USER_REGISTERED_VENDOR",
        entity_type="User",
        entity_id=user.id,
        actor=user,
        changes={
            "email": user.email,
            "business_name": validated_data["business_name"],
            "approval_status": ApprovalStatus.PENDING,
        },
        request=request,
    )
    return user


@transaction.atomic
def register_delivery_partner(validated_data: dict, request=None) -> User:
    user = User.objects.create_user(
        email=validated_data["email"],
        password=validated_data["password"],
        full_name=validated_data["full_name"],
        phone=validated_data.get("phone"),
        role=UserRole.DELIVERY_PARTNER,
        is_active=True,
    )
    DeliveryPartnerProfile.objects.create(
        user=user,
        vehicle_type=validated_data.get("vehicle_type", "BIKE"),
        vehicle_number=validated_data.get("vehicle_number", ""),
        license_number=validated_data.get("license_number", ""),
        verification_status=VerificationStatus.PENDING,
    )
    record_audit_log(
        action="USER_REGISTERED_DELIVERY_PARTNER",
        entity_type="User",
        entity_id=user.id,
        actor=user,
        changes={
            "email": user.email,
            "vehicle_type": validated_data.get("vehicle_type", "BIKE"),
            "verification_status": VerificationStatus.PENDING,
        },
        request=request,
    )
    return user


def send_password_reset_email(email: str) -> tuple[str | None, str | None]:
    user = User.objects.filter(email=email.strip().lower(), is_active=True).first()
    if not user:
        return None, None
    uid = urlsafe_base64_encode(force_bytes(user.pk))
    token = default_token_generator.make_token(user)
    frontend_origin = (settings.CORS_ALLOWED_ORIGINS or ["http://localhost:5173"])[0].rstrip("/")
    reset_url = f"{frontend_origin}/reset-password?uid={uid}&token={token}"
    send_mail(
        subject="localEpower Password Reset",
        message=(
            f"Hello {user.full_name},\n\n"
            f"Use the link below to reset your localEpower password:\n{reset_url}\n\n"
            "If you did not request this, you can safely ignore this email."
        ),
        from_email=settings.DEFAULT_FROM_EMAIL,
        recipient_list=[user.email],
        fail_silently=False,
    )
    return uid, token


def confirm_password_reset(uid: str, token: str, new_password: str) -> User | None:
    try:
        user_id = force_str(urlsafe_base64_decode(uid))
        user = User.objects.get(pk=user_id, is_active=True)
    except (ValueError, TypeError, User.DoesNotExist):
        return None
    if not default_token_generator.check_token(user, token):
        return None
    user.set_password(new_password)
    user.save(update_fields=["password", "updated_at"])
    record_audit_log(
        action="USER_PASSWORD_RESET",
        entity_type="User",
        entity_id=user.id,
        actor=user,
    )
    return user


@transaction.atomic
def update_vendor_approval(
    profile: VendorProfile,
    *,
    status_value: str,
    admin_user: User,
    reason: str = "",
    request=None,
) -> VendorProfile:
    previous = profile.approval_status
    profile.approval_status = status_value
    if status_value == ApprovalStatus.APPROVED:
        profile.approved_by = admin_user
        profile.approved_at = timezone.now()
        profile.rejection_reason = ""
    else:
        profile.rejection_reason = reason
    profile.save(
        update_fields=["approval_status", "approved_by", "approved_at", "rejection_reason", "updated_at"]
    )
    record_audit_log(
        action=f"VENDOR_{status_value}",
        entity_type="VendorProfile",
        entity_id=profile.id,
        actor=admin_user,
        changes={"from": previous, "to": status_value, "reason": reason},
        request=request,
    )
    return profile


@transaction.atomic
def update_delivery_verification(
    profile: DeliveryPartnerProfile,
    *,
    status_value: str,
    admin_user: User,
    reason: str = "",
    request=None,
) -> DeliveryPartnerProfile:
    previous = profile.verification_status
    profile.verification_status = status_value
    if status_value == VerificationStatus.VERIFIED:
        profile.verified_by = admin_user
        profile.verified_at = timezone.now()
        profile.rejection_reason = ""
    else:
        profile.rejection_reason = reason
        profile.is_online = False
    profile.save(
        update_fields=[
            "verification_status",
            "verified_by",
            "verified_at",
            "rejection_reason",
            "is_online",
            "updated_at",
        ]
    )
    record_audit_log(
        action=f"DELIVERY_PARTNER_{status_value}",
        entity_type="DeliveryPartnerProfile",
        entity_id=profile.id,
        actor=admin_user,
        changes={"from": previous, "to": status_value, "reason": reason},
        request=request,
    )
    return profile
