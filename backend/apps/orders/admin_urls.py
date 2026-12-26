from django.urls import path

from .views import AdminOrderDetailView, AdminOrderListView, AdminOrderStatusUpdateView

urlpatterns = [
    path("orders/", AdminOrderListView.as_view(), name="admin-orders-list"),
    path("orders/<uuid:order_id>/", AdminOrderDetailView.as_view(), name="admin-order-detail"),
    path(
        "orders/<uuid:order_id>/status/",
        AdminOrderStatusUpdateView.as_view(),
        name="admin-order-status",
    ),
]
