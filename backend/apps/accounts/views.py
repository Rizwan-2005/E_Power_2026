"""Authentication, RBAC portal probes, and Admin user/approval API views."""
from django.conf import settings
from django.contrib.auth import authenticate
from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from apps.audit.models import AuditLog
from apps.audit.serializers import AuditLogSerializer
from apps.audit.services import record_audit_log
from common.pagination import StandardPageNumberPagination
from common.permissions import (
    IsApprovedVendor,
    IsCustomer,
    IsPlatformAdmin,
    IsVerifiedDeliveryPartner,
)
from common.responses import error_response, success_response

from .models import (
    ApprovalStatus,
    DeliveryPartnerProfile,
    User,
    VendorProfile,
    VerificationStatus,
)
from .serializers import (
    AdminUserStatusSerializer,
    ChangePasswordSerializer,
    CustomerRegisterSerializer,
    DeliveryPartnerProfileSerializer,
    DeliveryPartnerRegisterSerializer,
    LoginSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    RejectionReasonSerializer,
    UserSerializer,
    UserUpdateSerializer,
    VendorProfileSerializer,
    VendorRegisterSerializer,
)
from .services import (
    confirm_password_reset,
    register_customer,
    register_delivery_partner,
    register_vendor,
    send_password_reset_email,
    update_delivery_verification,
    update_vendor_approval,
)


def _set_refresh_cookie(response, refresh_token: str) -> None:
    response.set_cookie(
        key=settings.JWT_REFRESH_COOKIE_NAME,
        value=str(refresh_token),
        max_age=int(settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].total_seconds()),
        httponly=True,
        secure=settings.JWT_COOKIE_SECURE,
        samesite=settings.JWT_COOKIE_SAMESITE,
        path="/api/v1/auth/",
    )


def _clear_refresh_cookie(response) -> None:
    response.delete_cookie(
        key=settings.JWT_REFRESH_COOKIE_NAME,
        path="/api/v1/auth/",
        samesite=settings.JWT_COOKIE_SAMESITE,
    )


class CustomerRegisterView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth_register"

    def post(self, request):
        serializer = CustomerRegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = register_customer(serializer.validated_data, request=request)
        return success_response(
            data={"user": UserSerializer(user).data},
            message="Customer account created successfully.",
            status_code=status.HTTP_201_CREATED,
        )


class VendorRegisterView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth_register"

    def post(self, request):
        serializer = VendorRegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = register_vendor(serializer.validated_data, request=request)
        return success_response(
            data={"user": UserSerializer(user).data},
            message="Vendor registration submitted. Your account is pending administrator approval.",
            status_code=status.HTTP_201_CREATED,
        )


class DeliveryPartnerRegisterView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth_register"

    def post(self, request):
        serializer = DeliveryPartnerRegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = register_delivery_partner(serializer.validated_data, request=request)
        return success_response(
            data={"user": UserSerializer(user).data},
            message="Delivery partner registration submitted. Your account is pending verification.",
            status_code=status.HTTP_201_CREATED,
        )


class LoginView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth_login"

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"].strip().lower()
        password = serializer.validated_data["password"]

        existing_user = User.objects.filter(email=email).first()
        if existing_user and not existing_user.is_active and existing_user.check_password(password):
            return error_response(
                message="Your account has been deactivated. Please contact support.",
                status_code=status.HTTP_403_FORBIDDEN,
            )

        user = authenticate(request=request, email=email, password=password)
        if not user:
            return error_response(
                message="Invalid email or password.",
                status_code=status.HTTP_401_UNAUTHORIZED,
            )

        refresh = RefreshToken.for_user(user)
        response = success_response(
            data={
                "access": str(refresh.access_token),
                "user": UserSerializer(user).data,
            },
            message="Signed in successfully.",
        )
        _set_refresh_cookie(response, str(refresh))
        return response


class TokenRefreshCookieView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        raw_token = request.COOKIES.get(settings.JWT_REFRESH_COOKIE_NAME)
        if not raw_token:
            return error_response(
                message="Refresh token is missing.",
                status_code=status.HTTP_401_UNAUTHORIZED,
            )
        try:
            old_refresh = RefreshToken(raw_token)
            user_id = old_refresh.get("user_id")
            user = User.objects.filter(pk=user_id, is_active=True).first()
            if not user:
                resp = error_response(
                    message="Account is inactive or not found.",
                    status_code=status.HTTP_401_UNAUTHORIZED,
                )
                _clear_refresh_cookie(resp)
                return resp

            old_refresh.blacklist()
            new_refresh = RefreshToken.for_user(user)
            response = success_response(
                data={"access": str(new_refresh.access_token)},
                message="Token refreshed successfully.",
            )
            _set_refresh_cookie(response, str(new_refresh))
            return response
        except TokenError:
            resp = error_response(
                message="Session expired. Please sign in again.",
                status_code=status.HTTP_401_UNAUTHORIZED,
            )
            _clear_refresh_cookie(resp)
            return resp


class LogoutView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        raw_token = request.COOKIES.get(settings.JWT_REFRESH_COOKIE_NAME)
        if raw_token:
            try:
                token = RefreshToken(raw_token)
                token.blacklist()
            except TokenError:
                pass
        response = success_response(message="Signed out successfully.")
        _clear_refresh_cookie(response)
        return response


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = User.objects.select_related(
            "customer_profile", "vendor_profile", "delivery_profile"
        ).get(pk=request.user.pk)
        return success_response(data={"user": UserSerializer(user).data}, message="Profile retrieved.")

    def patch(self, request):
        serializer = UserUpdateSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        user = User.objects.select_related(
            "customer_profile", "vendor_profile", "delivery_profile"
        ).get(pk=request.user.pk)
        return success_response(data={"user": UserSerializer(user).data}, message="Profile updated.")


class ChangePasswordView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        request.user.set_password(serializer.validated_data["new_password"])
        request.user.save(update_fields=["password", "updated_at"])
        record_audit_log(
            action="USER_PASSWORD_CHANGED",
            entity_type="User",
            entity_id=request.user.id,
            actor=request.user,
            request=request,
        )
        return success_response(message="Password changed successfully.")


class PasswordResetRequestView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth_password_reset"

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        send_password_reset_email(serializer.validated_data["email"])
        return success_response(
            message="If an account matches that email, a password reset link has been sent."
        )


class PasswordResetConfirmView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth_password_reset"

    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = confirm_password_reset(
            uid=serializer.validated_data["uid"],
            token=serializer.validated_data["token"],
            new_password=serializer.validated_data["new_password"],
        )
        if not user:
            return error_response(
                message="Invalid or expired password reset link.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        return success_response(message="Password reset successfully. You can now sign in.")


# --- Role-gated portal verification endpoints ---

class CustomerPortalProbeView(APIView):
    permission_classes = [IsCustomer]

    def get(self, request):
        return success_response(
            data={"role": request.user.role, "portal": "customer", "user_id": str(request.user.id)},
            message="Customer portal access granted.",
        )


class VendorPortalProbeView(APIView):
    permission_classes = [IsApprovedVendor]

    def get(self, request):
        return success_response(
            data={
                "role": request.user.role,
                "portal": "vendor",
                "business_name": request.user.vendor_profile.business_name,
                "approval_status": request.user.vendor_profile.approval_status,
            },
            message="Approved vendor portal access granted.",
        )


class DeliveryPortalProbeView(APIView):
    permission_classes = [IsVerifiedDeliveryPartner]

    def get(self, request):
        return success_response(
            data={
                "role": request.user.role,
                "portal": "delivery",
                "vehicle_type": request.user.delivery_profile.vehicle_type,
                "verification_status": request.user.delivery_profile.verification_status,
            },
            message="Verified delivery partner portal access granted.",
        )


class AdminPortalProbeView(APIView):
    permission_classes = [IsPlatformAdmin]

    def get(self, request):
        counts = {
            "total_users": User.objects.count(),
            "pending_vendors": VendorProfile.objects.filter(
                approval_status=ApprovalStatus.PENDING
            ).count(),
            "pending_delivery_partners": DeliveryPartnerProfile.objects.filter(
                verification_status=VerificationStatus.PENDING
            ).count(),
            "approved_vendors": VendorProfile.objects.filter(
                approval_status=ApprovalStatus.APPROVED
            ).count(),
            "verified_delivery_partners": DeliveryPartnerProfile.objects.filter(
                verification_status=VerificationStatus.VERIFIED
            ).count(),
        }
        return success_response(
            data={"role": request.user.role, "portal": "admin", "metrics": counts},
            message="Admin portal access granted.",
        )


# --- Admin user & approval management ---

class AdminUserListView(APIView):
    permission_classes = [IsPlatformAdmin]

    def get(self, request):
        qs = User.objects.select_related(
            "customer_profile", "vendor_profile", "delivery_profile"
        ).all()
        role = request.query_params.get("role")
        is_active = request.query_params.get("is_active")
        q = request.query_params.get("q", "").strip()

        if role:
            qs = qs.filter(role=role.upper())
        if is_active in {"true", "false"}:
            qs = qs.filter(is_active=(is_active == "true"))
        if q:
            qs = qs.filter(Q(email__icontains=q) | Q(full_name__icontains=q) | Q(phone__icontains=q))

        paginator = StandardPageNumberPagination()
        page = paginator.paginate_queryset(qs, request)
        return paginator.get_paginated_response(UserSerializer(page, many=True).data)


class AdminUserStatusView(APIView):
    permission_classes = [IsPlatformAdmin]

    def patch(self, request, user_id):
        target = get_object_or_404(User, pk=user_id)
        serializer = AdminUserStatusSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        if target.pk == request.user.pk and not serializer.validated_data["is_active"]:
            return error_response(
                message="You cannot deactivate your own administrator account.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        previous = target.is_active
        target.is_active = serializer.validated_data["is_active"]
        target.save(update_fields=["is_active", "updated_at"])
        record_audit_log(
            action="USER_ACTIVATED" if target.is_active else "USER_DEACTIVATED",
            entity_type="User",
            entity_id=target.id,
            actor=request.user,
            changes={
                "from": previous,
                "to": target.is_active,
                "reason": serializer.validated_data.get("reason", ""),
            },
            request=request,
        )
        return success_response(
            data={"user": UserSerializer(target).data},
            message=f"User {'activated' if target.is_active else 'deactivated'} successfully.",
        )


class AdminVendorListView(APIView):
    permission_classes = [IsPlatformAdmin]

    def get(self, request):
        qs = VendorProfile.objects.select_related("user").all()
        approval_status = request.query_params.get("approval_status")
        q = request.query_params.get("q", "").strip()
        if approval_status:
            qs = qs.filter(approval_status=approval_status.upper())
        if q:
            qs = qs.filter(
                Q(business_name__icontains=q)
                | Q(user__email__icontains=q)
                | Q(user__full_name__icontains=q)
            )
        paginator = StandardPageNumberPagination()
        page = paginator.paginate_queryset(qs, request)
        return paginator.get_paginated_response(VendorProfileSerializer(page, many=True).data)


class AdminVendorActionView(APIView):
    permission_classes = [IsPlatformAdmin]
    target_status = None
    requires_reason = False

    def post(self, request, profile_id):
        profile = get_object_or_404(VendorProfile.objects.select_related("user"), pk=profile_id)
        reason = ""
        if self.requires_reason:
            serializer = RejectionReasonSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            reason = serializer.validated_data["reason"]

        updated = update_vendor_approval(
            profile,
            status_value=self.target_status,
            admin_user=request.user,
            reason=reason,
            request=request,
        )
        return success_response(
            data={"vendor": VendorProfileSerializer(updated).data},
            message=f"Vendor status updated to {self.target_status}.",
        )


class AdminVendorApproveView(AdminVendorActionView):
    target_status = ApprovalStatus.APPROVED
    requires_reason = False


class AdminVendorRejectView(AdminVendorActionView):
    target_status = ApprovalStatus.REJECTED
    requires_reason = True


class AdminVendorSuspendView(AdminVendorActionView):
    target_status = ApprovalStatus.SUSPENDED
    requires_reason = True


class AdminDeliveryPartnerListView(APIView):
    permission_classes = [IsPlatformAdmin]

    def get(self, request):
        qs = DeliveryPartnerProfile.objects.select_related("user").all()
        verification_status = request.query_params.get("verification_status")
        q = request.query_params.get("q", "").strip()
        if verification_status:
            qs = qs.filter(verification_status=verification_status.upper())
        if q:
            qs = qs.filter(
                Q(user__email__icontains=q)
                | Q(user__full_name__icontains=q)
                | Q(vehicle_number__icontains=q)
            )
        paginator = StandardPageNumberPagination()
        page = paginator.paginate_queryset(qs, request)
        return paginator.get_paginated_response(DeliveryPartnerProfileSerializer(page, many=True).data)


class AdminDeliveryPartnerActionView(APIView):
    permission_classes = [IsPlatformAdmin]
    target_status = None
    requires_reason = False

    def post(self, request, profile_id):
        profile = get_object_or_404(
            DeliveryPartnerProfile.objects.select_related("user"), pk=profile_id
        )
        reason = ""
        if self.requires_reason:
            serializer = RejectionReasonSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            reason = serializer.validated_data["reason"]

        updated = update_delivery_verification(
            profile,
            status_value=self.target_status,
            admin_user=request.user,
            reason=reason,
            request=request,
        )
        return success_response(
            data={"delivery_partner": DeliveryPartnerProfileSerializer(updated).data},
            message=f"Delivery partner status updated to {self.target_status}.",
        )


class AdminDeliveryPartnerVerifyView(AdminDeliveryPartnerActionView):
    target_status = VerificationStatus.VERIFIED
    requires_reason = False


class AdminDeliveryPartnerRejectView(AdminDeliveryPartnerActionView):
    target_status = VerificationStatus.REJECTED
    requires_reason = True


class AdminDeliveryPartnerSuspendView(AdminDeliveryPartnerActionView):
    target_status = VerificationStatus.SUSPENDED
    requires_reason = True


class AdminAuditLogListView(APIView):
    permission_classes = [IsPlatformAdmin]

    def get(self, request):
        qs = AuditLog.objects.select_related("actor").all()
        action = request.query_params.get("action", "").strip()
        entity_type = request.query_params.get("entity_type", "").strip()
        if action:
            qs = qs.filter(action__icontains=action)
        if entity_type:
            qs = qs.filter(entity_type__iexact=entity_type)
        paginator = StandardPageNumberPagination()
        page = paginator.paginate_queryset(qs, request)
        return paginator.get_paginated_response(AuditLogSerializer(page, many=True).data)
