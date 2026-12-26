from django.urls import path

from .views import (
    AutocompleteView,
    DeliveryByIdLocationPingView,
    DeliveryRouteView,
    GeocodeView,
    OrderRouteView,
    ReverseGeocodeView,
)

urlpatterns = [
    path("location/geocode/", GeocodeView.as_view(), name="location-geocode"),
    path("location/autocomplete/", AutocompleteView.as_view(), name="location-autocomplete"),
    path("location/reverse-geocode/", ReverseGeocodeView.as_view(), name="location-reverse-geocode"),
    path("deliveries/<uuid:delivery_id>/route/", DeliveryRouteView.as_view(), name="delivery-route"),
    path(
        "deliveries/<uuid:delivery_id>/location/",
        DeliveryByIdLocationPingView.as_view(),
        name="delivery-location-by-id",
    ),
    path("orders/<uuid:order_id>/route/", OrderRouteView.as_view(), name="order-route"),
]
