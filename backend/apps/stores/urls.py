from django.urls import path

from .views import PublicNearbyStoresView, PublicStoreDetailView

urlpatterns = [
    path("stores/nearby/", PublicNearbyStoresView.as_view(), name="public-stores-nearby"),
    path("stores/<slug:slug>/", PublicStoreDetailView.as_view(), name="public-store-detail"),
]
