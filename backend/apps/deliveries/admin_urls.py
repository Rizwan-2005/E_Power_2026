from django.urls import path

from .views import AdminAssignDeliveryPartnerView, AdminAvailablePartnersForOrderView

urlpatterns = [
    path(
        "orders/<uuid:order_id>/available-partners/",
        AdminAvailablePartnersForOrderView.as_view(),
        name="admin-order-available-partners",
    ),
    path(
        "orders/<uuid:order_id>/assign-partner/",
        AdminAssignDeliveryPartnerView.as_view(),
        name="admin-order-assign-partner",
    ),
]
