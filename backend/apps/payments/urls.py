from django.urls import path

from .views import (
    PaymentStatusView,
    RazorpayCreateOrderView,
    RazorpayFailOrCancelView,
    RazorpayVerifyView,
    RazorpayWebhookView,
)

urlpatterns = [
    path("payments/razorpay/create-order/", RazorpayCreateOrderView.as_view(), name="payments-razorpay-create"),
    path("payments/razorpay/verify/", RazorpayVerifyView.as_view(), name="payments-razorpay-verify"),
    path("payments/webhooks/razorpay/", RazorpayWebhookView.as_view(), name="payments-razorpay-webhook"),
    path("payments/<uuid:order_id>/cancel/", RazorpayFailOrCancelView.as_view(), name="payments-cancel"),
    path("payments/<uuid:order_id>/status/", PaymentStatusView.as_view(), name="payments-status"),
]
