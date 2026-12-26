"""Razorpay Test Mode server-side order creation, HMAC verification & webhooks."""
import base64
import hashlib
import hmac
import json
import urllib.error
import urllib.request
from decimal import Decimal

from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.audit.services import record_audit_log
from apps.orders.models import Order, OrderPaymentStatus, OrderStatus, OrderStatusHistory, PaymentMethod
from apps.orders.services import mark_order_paid_and_place, release_order_stock

from .models import Payment, PaymentStatus, PaymentWebhookEvent


class GatewayNotConfiguredError(Exception):
    pass


class PaymentVerificationError(Exception):
    pass


def _amount_in_paise(amount: Decimal) -> int:
    return int((Decimal(amount) * 100).quantize(Decimal("1")))


def _call_razorpay_create_order(*, amount_paise: int, receipt: str) -> dict:
    key_id = settings.RAZORPAY_KEY_ID
    key_secret = settings.RAZORPAY_KEY_SECRET
    if not key_id or not key_secret:
        raise GatewayNotConfiguredError(
            "Razorpay Test Mode keys are not configured on the backend server."
        )
    auth = base64.b64encode(f"{key_id}:{key_secret}".encode()).decode()
    body = json.dumps(
        {
            "amount": amount_paise,
            "currency": "INR",
            "receipt": receipt[:40],
            "payment_capture": 1,
        }
    ).encode("utf-8")
    req = urllib.request.Request(
        "https://api.razorpay.com/v1/orders",
        data=body,
        headers={
            "Authorization": f"Basic {auth}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        raise PaymentVerificationError(f"Razorpay order creation failed ({exc.code}).") from exc


def verify_razorpay_signature(*, gateway_order_id: str, gateway_payment_id: str, signature: str) -> bool:
    secret = settings.RAZORPAY_KEY_SECRET
    if not secret or not signature:
        return False
    message = f"{gateway_order_id}|{gateway_payment_id}".encode("utf-8")
    expected = hmac.new(secret.encode("utf-8"), message, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)


def verify_webhook_signature(*, raw_body: bytes, signature: str) -> bool:
    secret = settings.RAZORPAY_WEBHOOK_SECRET
    if not secret or not signature:
        return False
    expected = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)


@transaction.atomic
def create_razorpay_payment_order(order: Order, actor=None) -> tuple[Payment, dict]:
    if order.payment_method != PaymentMethod.RAZORPAY:
        raise PaymentVerificationError("This order does not use Razorpay payment.")
    if order.payment_status == OrderPaymentStatus.PAID:
        raise PaymentVerificationError("This order is already paid.")

    existing = Payment.objects.filter(order=order, status=PaymentStatus.INITIATED).first()
    if existing and existing.gateway_order_id:
        return existing, {
            "key_id": settings.RAZORPAY_KEY_ID,
            "razorpay_order_id": existing.gateway_order_id,
            "amount": _amount_in_paise(existing.amount),
            "currency": existing.currency,
            "order_id": str(order.id),
            "order_number": order.order_number,
        }

    amount_paise = _amount_in_paise(order.total_amount)
    gateway_resp = _call_razorpay_create_order(amount_paise=amount_paise, receipt=order.order_number)
    payment = Payment.objects.create(
        order=order,
        method=PaymentMethod.RAZORPAY,
        status=PaymentStatus.INITIATED,
        amount=order.total_amount,
        currency="INR",
        gateway_order_id=gateway_resp["id"],
        idempotency_key=f"rzp-{order.id}-{gateway_resp['id']}",
    )
    record_audit_log(
        action="PAYMENT_INITIATED",
        entity_type="Payment",
        entity_id=payment.id,
        actor=actor,
        changes={"order_number": order.order_number, "gateway_order_id": payment.gateway_order_id},
    )
    return payment, {
        "key_id": settings.RAZORPAY_KEY_ID,
        "razorpay_order_id": payment.gateway_order_id,
        "amount": amount_paise,
        "currency": payment.currency,
        "order_id": str(order.id),
        "order_number": order.order_number,
    }


@transaction.atomic
def verify_and_capture_payment(
    *,
    order: Order,
    gateway_order_id: str,
    gateway_payment_id: str,
    signature: str,
    actor=None,
) -> Order:
    payment = (
        Payment.objects.select_for_update()
        .filter(order=order, gateway_order_id=gateway_order_id)
        .first()
    )
    if not payment:
        raise PaymentVerificationError("Matching payment record was not found.")

    # Idempotent return if already captured with same payment id
    if payment.status == PaymentStatus.CAPTURED:
        if payment.gateway_payment_id == gateway_payment_id:
            return order
        raise PaymentVerificationError("Order has already been paid with a different transaction.")

    if not verify_razorpay_signature(
        gateway_order_id=gateway_order_id,
        gateway_payment_id=gateway_payment_id,
        signature=signature,
    ):
        payment.status = PaymentStatus.FAILED
        payment.failure_code = "INVALID_SIGNATURE"
        payment.failure_reason = "HMAC signature verification failed."
        payment.save(update_fields=["status", "failure_code", "failure_reason", "updated_at"])
        record_audit_log(
            action="PAYMENT_SIGNATURE_FAILED",
            entity_type="Payment",
            entity_id=payment.id,
            actor=actor,
            changes={"gateway_order_id": gateway_order_id},
        )
        raise PaymentVerificationError("Payment signature verification failed.")

    payment.status = PaymentStatus.CAPTURED
    payment.gateway_payment_id = gateway_payment_id
    payment.gateway_signature = signature
    payment.verified_at = timezone.now()
    payment.save(
        update_fields=["status", "gateway_payment_id", "gateway_signature", "verified_at", "updated_at"]
    )
    return mark_order_paid_and_place(order, actor=actor, note="Razorpay signature verified")


@transaction.atomic
def mark_payment_failed(*, order: Order, reason: str = "Payment cancelled or failed", actor=None) -> Order:
    order = Order.objects.select_for_update().get(pk=order.pk)
    if order.payment_status == OrderPaymentStatus.PAID:
        return order
    Payment.objects.filter(order=order, status=PaymentStatus.INITIATED).update(
        status=PaymentStatus.FAILED,
        failure_reason=reason[:500],
    )
    if order.status == OrderStatus.PENDING_PAYMENT:
        previous = order.status
        order.status = OrderStatus.PAYMENT_FAILED
        order.payment_status = OrderPaymentStatus.FAILED
        order.save(update_fields=["status", "payment_status", "updated_at"])
        OrderStatusHistory.objects.create(
            order=order,
            from_status=previous,
            to_status=OrderStatus.PAYMENT_FAILED,
            actor=actor,
            actor_role=getattr(actor, "role", "CUSTOMER") if actor else "SYSTEM",
            note=reason[:255],
        )
        release_order_stock(order, reason=reason)
    return order


@transaction.atomic
def process_razorpay_webhook(*, event_id: str, event_type: str, payload: dict, raw_body: bytes, signature: str):
    valid = verify_webhook_signature(raw_body=raw_body, signature=signature)
    if not valid:
        raise PaymentVerificationError("Invalid webhook signature.")

    try:
        webhook_event = PaymentWebhookEvent.objects.create(
            event_id=event_id,
            event_type=event_type,
            signature_valid=True,
            payload=payload,
        )
    except IntegrityError:
        # Duplicate webhook event — acknowledge idempotently without re-processing
        return {"duplicate": True, "processed": False}

    entity = payload.get("payload", {}).get("payment", {}).get("entity", {})
    gateway_order_id = entity.get("order_id")
    gateway_payment_id = entity.get("id")

    if gateway_order_id:
        payment = Payment.objects.select_for_update().select_related("order").filter(
            gateway_order_id=gateway_order_id
        ).first()
        if payment:
            if event_type == "payment.captured" and payment.status != PaymentStatus.CAPTURED:
                payment.status = PaymentStatus.CAPTURED
                payment.gateway_payment_id = gateway_payment_id or payment.gateway_payment_id
                payment.verified_at = timezone.now()
                payment.save(update_fields=["status", "gateway_payment_id", "verified_at", "updated_at"])
                mark_order_paid_and_place(payment.order, note="Razorpay webhook payment.captured")
            elif event_type == "payment.failed" and payment.status == PaymentStatus.INITIATED:
                payment.failure_code = str(entity.get("error_code", "GATEWAY_FAILED"))[:80]
                mark_payment_failed(
                    order=payment.order,
                    reason=str(entity.get("error_description") or "Razorpay payment failed"),
                )

    webhook_event.processed = True
    webhook_event.processed_at = timezone.now()
    webhook_event.save(update_fields=["processed", "processed_at"])
    return {"duplicate": False, "processed": True}
