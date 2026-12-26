from django.urls import path

from .views import (
    DeliveryAssignedListView,
    DeliveryAvailabilityView,
    DeliveryCompleteView,
    DeliveryDetailView,
    DeliveryEarningsView,
    DeliveryFailView,
    DeliveryHistoryListView,
    DeliveryLocationConsentView,
    DeliveryLocationPingView,
    DeliveryOutForDeliveryView,
    DeliveryPickupView,
    DeliveryProfileMeView,
)

urlpatterns = [
    path("profile/", DeliveryProfileMeView.as_view(), name="delivery-profile-me"),
    path("availability/", DeliveryAvailabilityView.as_view(), name="delivery-availability"),
    path("location-consent/", DeliveryLocationConsentView.as_view(), name="delivery-location-consent"),
    path("location/", DeliveryLocationPingView.as_view(), name="delivery-location-ping"),
    path("assigned/", DeliveryAssignedListView.as_view(), name="delivery-assigned"),
    path("history/", DeliveryHistoryListView.as_view(), name="delivery-history"),
    path("earnings/", DeliveryEarningsView.as_view(), name="delivery-earnings"),
    path("deliveries/<uuid:delivery_id>/", DeliveryDetailView.as_view(), name="delivery-detail"),
    path("deliveries/<uuid:delivery_id>/pickup/", DeliveryPickupView.as_view(), name="delivery-pickup"),
    path(
        "deliveries/<uuid:delivery_id>/out-for-delivery/",
        DeliveryOutForDeliveryView.as_view(),
        name="delivery-out",
    ),
    path(
        "deliveries/<uuid:delivery_id>/complete/",
        DeliveryCompleteView.as_view(),
        name="delivery-complete",
    ),
    path("deliveries/<uuid:delivery_id>/fail/", DeliveryFailView.as_view(), name="delivery-fail"),
]
