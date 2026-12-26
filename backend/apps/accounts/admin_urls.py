from django.urls import path

from .views import (
    AdminAuditLogListView,
    AdminDeliveryPartnerListView,
    AdminDeliveryPartnerRejectView,
    AdminDeliveryPartnerSuspendView,
    AdminDeliveryPartnerVerifyView,
    AdminUserListView,
    AdminUserStatusView,
    AdminVendorApproveView,
    AdminVendorListView,
    AdminVendorRejectView,
    AdminVendorSuspendView,
)

urlpatterns = [
    path("users/", AdminUserListView.as_view(), name="admin-users-list"),
    path("users/<uuid:user_id>/status/", AdminUserStatusView.as_view(), name="admin-users-status"),
    path("vendors/", AdminVendorListView.as_view(), name="admin-vendors-list"),
    path(
        "vendors/<uuid:profile_id>/approve/",
        AdminVendorApproveView.as_view(),
        name="admin-vendors-approve",
    ),
    path(
        "vendors/<uuid:profile_id>/reject/",
        AdminVendorRejectView.as_view(),
        name="admin-vendors-reject",
    ),
    path(
        "vendors/<uuid:profile_id>/suspend/",
        AdminVendorSuspendView.as_view(),
        name="admin-vendors-suspend",
    ),
    path(
        "delivery-partners/",
        AdminDeliveryPartnerListView.as_view(),
        name="admin-delivery-list",
    ),
    path(
        "delivery-partners/<uuid:profile_id>/verify/",
        AdminDeliveryPartnerVerifyView.as_view(),
        name="admin-delivery-verify",
    ),
    path(
        "delivery-partners/<uuid:profile_id>/reject/",
        AdminDeliveryPartnerRejectView.as_view(),
        name="admin-delivery-reject",
    ),
    path(
        "delivery-partners/<uuid:profile_id>/suspend/",
        AdminDeliveryPartnerSuspendView.as_view(),
        name="admin-delivery-suspend",
    ),
    path("audit-logs/", AdminAuditLogListView.as_view(), name="admin-audit-logs"),
]
