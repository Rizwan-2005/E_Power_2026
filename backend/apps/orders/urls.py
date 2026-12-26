from django.urls import path

from .views import (
    CheckoutPreviewView,
    CheckoutView,
    CustomerOrderCancelView,
    CustomerOrderDetailView,
    CustomerOrderListView,
)

urlpatterns = [
    path("orders/preview/", CheckoutPreviewView.as_view(), name="orders-preview"),
    path("orders/checkout/", CheckoutView.as_view(), name="orders-checkout"),
    path("orders/", CustomerOrderListView.as_view(), name="orders-list"),
    path("orders/<uuid:order_id>/", CustomerOrderDetailView.as_view(), name="orders-detail"),
    path("orders/<uuid:order_id>/cancel/", CustomerOrderCancelView.as_view(), name="orders-cancel"),
]
