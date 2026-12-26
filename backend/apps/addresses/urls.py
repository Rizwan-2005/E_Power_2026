from django.urls import path

from .views import AddressDetailView, AddressListCreateView, AddressSetDefaultView

urlpatterns = [
    path("addresses/", AddressListCreateView.as_view(), name="addresses-list"),
    path("addresses/<uuid:address_id>/", AddressDetailView.as_view(), name="addresses-detail"),
    path(
        "addresses/<uuid:address_id>/set-default/",
        AddressSetDefaultView.as_view(),
        name="addresses-set-default",
    ),
]
