"""Shared DRF permission classes enforcing HyperLocal RBAC and approval gates."""
from rest_framework.permissions import BasePermission


class IsCustomer(BasePermission):
    message = "Customer access is required."

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_active and user.role == "CUSTOMER")


class IsVendor(BasePermission):
    message = "Vendor account access is required."

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_active and user.role == "VENDOR")


class IsApprovedVendor(BasePermission):
    message = "Your vendor account must be approved by an administrator."

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated and user.is_active and user.role == "VENDOR"):
            return False
        profile = getattr(user, "vendor_profile", None)
        return bool(profile and profile.approval_status == "APPROVED")


class IsDeliveryPartner(BasePermission):
    message = "Delivery partner account access is required."

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user and user.is_authenticated and user.is_active and user.role == "DELIVERY_PARTNER"
        )


class IsVerifiedDeliveryPartner(BasePermission):
    message = "Your delivery partner account must be verified by an administrator."

    def has_permission(self, request, view):
        user = request.user
        if not (
            user and user.is_authenticated and user.is_active and user.role == "DELIVERY_PARTNER"
        ):
            return False
        profile = getattr(user, "delivery_profile", None)
        return bool(profile and profile.verification_status == "VERIFIED")


class IsPlatformAdmin(BasePermission):
    message = "Platform administrator access is required."

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_active and user.role == "ADMIN")
