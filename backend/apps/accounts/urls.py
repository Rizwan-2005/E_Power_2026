from django.urls import path

from .views import (
    AdminPortalProbeView,
    ChangePasswordView,
    CustomerPortalProbeView,
    CustomerRegisterView,
    DeliveryPartnerRegisterView,
    DeliveryPortalProbeView,
    LoginView,
    LogoutView,
    MeView,
    PasswordResetConfirmView,
    PasswordResetRequestView,
    TokenRefreshCookieView,
    VendorPortalProbeView,
    VendorRegisterView,
)

urlpatterns = [
    path("register/customer/", CustomerRegisterView.as_view(), name="auth-register-customer"),
    path("register/vendor/", VendorRegisterView.as_view(), name="auth-register-vendor"),
    path("register/delivery/", DeliveryPartnerRegisterView.as_view(), name="auth-register-delivery"),
    path("login/", LoginView.as_view(), name="auth-login"),
    path("token/refresh/", TokenRefreshCookieView.as_view(), name="auth-token-refresh"),
    path("logout/", LogoutView.as_view(), name="auth-logout"),
    path("me/", MeView.as_view(), name="auth-me"),
    path("change-password/", ChangePasswordView.as_view(), name="auth-change-password"),
    path("password-reset/", PasswordResetRequestView.as_view(), name="auth-password-reset"),
    path(
        "password-reset/confirm/",
        PasswordResetConfirmView.as_view(),
        name="auth-password-reset-confirm",
    ),
    # Role-gated portal checks
    path("portal/customer/", CustomerPortalProbeView.as_view(), name="portal-customer"),
    path("portal/vendor/", VendorPortalProbeView.as_view(), name="portal-vendor"),
    path("portal/delivery/", DeliveryPortalProbeView.as_view(), name="portal-delivery"),
    path("portal/admin/", AdminPortalProbeView.as_view(), name="portal-admin"),
]
