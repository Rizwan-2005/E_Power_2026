from django.urls import path

from .views import (
    VendorOrderAcceptView,
    VendorOrderDetailView,
    VendorOrderListView,
    VendorOrderPackView,
    VendorOrderRejectView,
)

urlpatterns = [
    path("orders/", VendorOrderListView.as_view(), name="vendor-orders-list"),
    path("orders/<uuid:order_id>/", VendorOrderDetailView.as_view(), name="vendor-order-detail"),
    path("orders/<uuid:order_id>/accept/", VendorOrderAcceptView.as_view(), name="vendor-order-accept"),
    path("orders/<uuid:order_id>/reject/", VendorOrderRejectView.as_view(), name="vendor-order-reject"),
    path("orders/<uuid:order_id>/pack/", VendorOrderPackView.as_view(), name="vendor-order-pack"),
]
