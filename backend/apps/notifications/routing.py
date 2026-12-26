from django.urls import re_path

from .consumers import (
    DeliveryAssignmentsConsumer,
    NotificationsConsumer,
    OrderTrackingConsumer,
    VendorOrdersConsumer,
)

websocket_urlpatterns = [
    re_path(r"ws/orders/(?P<order_id>[0-9a-f-]+)/$", OrderTrackingConsumer.as_asgi()),
    re_path(r"ws/vendor/(?P<store_id>[0-9a-f-]+)/orders/$", VendorOrdersConsumer.as_asgi()),
    re_path(r"ws/delivery/assignments/$", DeliveryAssignmentsConsumer.as_asgi()),
    re_path(r"ws/notifications/$", NotificationsConsumer.as_asgi()),
]
