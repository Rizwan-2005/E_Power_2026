from django.urls import path

from .views import (
    VendorProfileMeView,
    VendorStoreDetailView,
    VendorStoreHoursView,
    VendorStoreListCreateView,
    VendorStoreStatusToggleView,
)

urlpatterns = [
    path("profile/", VendorProfileMeView.as_view(), name="vendor-profile-me"),
    path("stores/", VendorStoreListCreateView.as_view(), name="vendor-stores-list"),
    path("stores/<uuid:store_id>/", VendorStoreDetailView.as_view(), name="vendor-store-detail"),
    path(
        "stores/<uuid:store_id>/status/",
        VendorStoreStatusToggleView.as_view(),
        name="vendor-store-status",
    ),
    path(
        "stores/<uuid:store_id>/hours/",
        VendorStoreHoursView.as_view(),
        name="vendor-store-hours",
    ),
]
