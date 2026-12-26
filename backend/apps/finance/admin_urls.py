from django.urls import path

from .views import (
    AdminAnalyticsOverviewView,
    AdminCommissionSettleView,
    AdminCommissionsListView,
    AdminPaymentsListView,
    AdminPlatformSettingsView,
)

urlpatterns = [
    path("analytics/overview/", AdminAnalyticsOverviewView.as_view(), name="admin-analytics-overview"),
    path("payments/", AdminPaymentsListView.as_view(), name="admin-payments-list"),
    path("commissions/", AdminCommissionsListView.as_view(), name="admin-commissions-list"),
    path(
        "commissions/<uuid:commission_id>/settle/",
        AdminCommissionSettleView.as_view(),
        name="admin-commission-settle",
    ),
    path("settings/", AdminPlatformSettingsView.as_view(), name="admin-settings"),
]
