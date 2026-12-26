import json

from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.views import APIView

from apps.orders.models import Order
from apps.orders.serializers import OrderSerializer
from common.permissions import IsCustomer
from common.responses import error_response, success_response

from .models import Payment
from .services import (
    GatewayNotConfiguredError,
    PaymentVerificationError,
    create_razorpay_payment_order,
    mark_payment_failed,
    process_razorpay_webhook,
    verify_and_capture_payment,
)


class RazorpayCreateOrderView(APIView):
    permission_classes = [IsCustomer]

    def post(self, request):
        order_id = request.data.get("order_id")
        order = get_object_or_404(Order, pk=order_id, customer=request.user.customer_profile)
        try:
            _, payload = create_razorpay_payment_order(order, actor=request.user)
        except GatewayNotConfiguredError as exc:
            return error_response(message=str(exc), status_code=status.HTTP_503_SERVICE_UNAVAILABLE)
        except PaymentVerificationError as exc:
            return error_response(message=str(exc), status_code=status.HTTP_400_BAD_REQUEST)
        return success_response(data=payload, message="Razorpay payment order created.")


class RazorpayVerifyView(APIView):
    permission_classes = [IsCustomer]

    def post(self, request):
        order_id = request.data.get("order_id")
        gateway_order_id = request.data.get("razorpay_order_id", "")
        gateway_payment_id = request.data.get("razorpay_payment_id", "")
        signature = request.data.get("razorpay_signature", "")

        order = get_object_or_404(Order, pk=order_id, customer=request.user.customer_profile)
        try:
            updated = verify_and_capture_payment(
                order=order,
                gateway_order_id=gateway_order_id,
                gateway_payment_id=gateway_payment_id,
                signature=signature,
                actor=request.user,
            )
        except PaymentVerificationError as exc:
            return error_response(message=str(exc), status_code=status.HTTP_400_BAD_REQUEST)

        updated = (
            Order.objects.select_related("store", "customer__user")
            .prefetch_related("items", "status_history__actor")
            .get(pk=updated.pk)
        )
        return success_response(
            data={"order": OrderSerializer(updated).data},
            message="Payment verified and order placed successfully.",
        )


class RazorpayFailOrCancelView(APIView):
    permission_classes = [IsCustomer]

    def post(self, request, order_id):
        order = get_object_or_404(Order, pk=order_id, customer=request.user.customer_profile)
        reason = str(request.data.get("reason") or "Payment cancelled by customer.")[:255]
        updated = mark_payment_failed(order=order, reason=reason, actor=request.user)
        return success_response(
            data={"order": OrderSerializer(updated).data},
            message="Payment marked failed and reserved stock released.",
        )


class RazorpayWebhookView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        signature = request.headers.get("X-Razorpay-Signature", "")
        raw_body = request.body
        try:
            payload = json.loads(raw_body.decode("utf-8"))
        except (ValueError, UnicodeDecodeError):
            return error_response(message="Invalid JSON webhook payload.", status_code=status.HTTP_400_BAD_REQUEST)

        event_id = (
            request.headers.get("X-Razorpay-Event-Id")
            or payload.get("id")
            or f"{payload.get('event', 'evt')}-{hash(raw_body)}"
        )
        event_type = payload.get("event", "")
        try:
            result = process_razorpay_webhook(
                event_id=str(event_id),
                event_type=str(event_type),
                payload=payload,
                raw_body=raw_body,
                signature=signature,
            )
        except PaymentVerificationError as exc:
            return error_response(message=str(exc), status_code=status.HTTP_400_BAD_REQUEST)
        return success_response(data=result, message="Webhook received.")


class PaymentStatusView(APIView):
    permission_classes = [IsCustomer]

    def get(self, request, order_id):
        order = get_object_or_404(Order, pk=order_id, customer=request.user.customer_profile)
        payments = Payment.objects.filter(order=order).values(
            "id", "method", "status", "amount", "currency", "gateway_order_id", "gateway_payment_id", "failure_reason", "verified_at", "created_at"
        )
        return success_response(
            data={
                "order_id": str(order.id),
                "order_status": order.status,
                "payment_status": order.payment_status,
                "payments": list(payments),
            },
            message="Payment status retrieved.",
        )
