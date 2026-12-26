"""Comprehensive automated tests for Phase 6 Checkout, Coupons, COD & Razorpay security."""
import hashlib
import hmac
import json
from decimal import Decimal

import pytest
from django.test import override_settings
from django.urls import reverse
from rest_framework.test import APIClient

from apps.accounts.models import ApprovalStatus, CustomerProfile, User, UserRole, VendorProfile
from apps.addresses.models import Address
from apps.cart.services import add_item_to_cart
from apps.catalog.services import create_product_with_inventory
from apps.orders.models import Order, OrderPaymentStatus, OrderStatus
from apps.payments.models import Payment, PaymentStatus
from apps.promotions.models import Coupon, DiscountType
from apps.stores.models import Store

PASSWORD = "Str0ng!Pass#2026"
RZP_SECRET = "test_secret_key_12345"
WEBHOOK_SECRET = "test_webhook_secret_67890"


def _login(email: str) -> APIClient:
    cli = APIClient()
    r = cli.post(reverse("auth-login"), {"email": email, "password": PASSWORD}, format="json")
    assert r.status_code == 200
    cli.credentials(HTTP_AUTHORIZATION=f"Bearer {r.json()['data']['access']}")
    return cli


def _setup_checkout_scenario(stock=10, price="200.00"):
    cust_user = User.objects.create_user(
        email="buyer@test.local", password=PASSWORD, full_name="Buyer", role=UserRole.CUSTOMER
    )
    cust_prof = CustomerProfile.objects.create(user=cust_user)
    address = Address.objects.create(
        user=cust_user,
        label="Home",
        recipient_name="Buyer",
        phone="9876543210",
        line1="12 MG Road",
        city="Bengaluru",
        state="KA",
        postal_code="560001",
        latitude="12.975600",
        longitude="77.606600",
        is_default=True,
    )
    vendor_user = User.objects.create_user(
        email="seller@test.local", password=PASSWORD, full_name="Seller", role=UserRole.VENDOR
    )
    vp = VendorProfile.objects.create(
        user=vendor_user, business_name="Fresh Mart", approval_status=ApprovalStatus.APPROVED
    )
    store = Store.objects.create(
        vendor=vp,
        name="Fresh Mart Store",
        address_line="100 Feet Rd",
        city="Bengaluru",
        state="KA",
        postal_code="560038",
        latitude="12.971600",
        longitude="77.594600",
        approval_status=ApprovalStatus.APPROVED,
        is_open=True,
    )
    product = create_product_with_inventory(
        store=store,
        validated_data={
            "name": "Organic Rice",
            "sku": "RICE-1",
            "price": Decimal(price),
            "tax_rate": Decimal("5.00"),
            "unit": "5kg",
        },
        initial_stock=stock,
        actor=vendor_user,
    )
    add_item_to_cart(customer_profile=cust_prof, product_id=product.id, quantity=2)
    return cust_user, address, store, product


def _sign(msg: str, secret: str) -> str:
    return hmac.new(secret.encode(), msg.encode(), hashlib.sha256).hexdigest()


@pytest.mark.django_db
class TestCheckoutAndPayments:
    def test_cod_checkout_price_snapshot_coupon_and_idempotency(self):
        _, address, _, product = _setup_checkout_scenario(stock=5, price="200.00")
        Coupon.objects.create(
            code="SAVE50",
            title="Flat ₹50 Off",
            discount_type=DiscountType.FLAT,
            discount_value=Decimal("50.00"),
            min_order_amount=Decimal("200.00"),
        )
        cli = _login("buyer@test.local")

        payload = {
            "address_id": str(address.id),
            "payment_method": "COD",
            "coupon_code": "save50",
            "idempotency_key": "idem-cod-001",
        }
        r1 = cli.post(reverse("orders-checkout"), payload, format="json")
        assert r1.status_code == 201
        order = r1.json()["data"]["order"]
        assert order["status"] == OrderStatus.PLACED
        assert order["payment_status"] == OrderPaymentStatus.COD_PENDING
        assert order["subtotal"] == "400.00"
        assert order["discount_amount"] == "50.00"
        assert order["tax_amount"] == "20.00"
        assert Decimal(order["delivery_fee"]) > Decimal("0.00")

        # Duplicate checkout returns existing order idempotently
        r_dup = cli.post(reverse("orders-checkout"), payload, format="json")
        assert r_dup.status_code == 200
        assert r_dup.json()["data"]["duplicate"] is True
        assert r_dup.json()["data"]["order"]["id"] == order["id"]

        # Stock deducted once (5 -> 3)
        product.inventory.refresh_from_db()
        assert product.inventory.stock_quantity == 3

        # Price change does NOT mutate historical OrderItem snapshot
        product.price = Decimal("999.00")
        product.save()
        detail = cli.get(reverse("orders-detail", args=[order["id"]])).json()["data"]["order"]
        assert detail["items"][0]["unit_price_snapshot"] == "200.00"

    @override_settings(
        RAZORPAY_KEY_ID="rzp_test_abc",
        RAZORPAY_KEY_SECRET=RZP_SECRET,
        RAZORPAY_WEBHOOK_SECRET=WEBHOOK_SECRET,
    )
    def test_razorpay_verify_bad_signature_and_cancel_flows(self, monkeypatch):
        from apps.payments import services as pay_services

        monkeypatch.setattr(
            pay_services,
            "_call_razorpay_create_order",
            lambda amount_paise, receipt: {"id": "order_rzp_mock123", "amount": amount_paise},
        )
        _, address, _, product = _setup_checkout_scenario(stock=4, price="150.00")
        cli = _login("buyer@test.local")

        # Checkout creates PENDING_PAYMENT & reserves stock (2 reserved)
        co = cli.post(
            reverse("orders-checkout"),
            {"address_id": str(address.id), "payment_method": "RAZORPAY"},
            format="json",
        )
        assert co.status_code == 201
        order_id = co.json()["data"]["order"]["id"]
        assert co.json()["data"]["order"]["status"] == OrderStatus.PENDING_PAYMENT
        product.inventory.refresh_from_db()
        assert product.inventory.reserved_quantity == 2
        assert product.inventory.stock_quantity == 4

        # Create Razorpay order — secret never returned
        rp = cli.post(reverse("payments-razorpay-create"), {"order_id": order_id}, format="json")
        assert rp.status_code == 200
        data = rp.json()["data"]
        assert data["razorpay_order_id"] == "order_rzp_mock123"
        assert RZP_SECRET not in json.dumps(data)

        # Invalid signature rejected
        bad = cli.post(
            reverse("payments-razorpay-verify"),
            {
                "order_id": order_id,
                "razorpay_order_id": "order_rzp_mock123",
                "razorpay_payment_id": "pay_fake_1",
                "razorpay_signature": "forged-sig",
            },
            format="json",
        )
        assert bad.status_code == 400
        assert Order.objects.get(pk=order_id).status == OrderStatus.PENDING_PAYMENT

        # Valid signature captures & deducts stock (stock 4->2, reserved 2->0)
        valid_sig = _sign("order_rzp_mock123|pay_valid_1", RZP_SECRET)
        ok = cli.post(
            reverse("payments-razorpay-verify"),
            {
                "order_id": order_id,
                "razorpay_order_id": "order_rzp_mock123",
                "razorpay_payment_id": "pay_valid_1",
                "razorpay_signature": valid_sig,
            },
            format="json",
        )
        assert ok.status_code == 200
        assert ok.json()["data"]["order"]["status"] == OrderStatus.PLACED
        assert ok.json()["data"]["order"]["payment_status"] == OrderPaymentStatus.PAID
        product.inventory.refresh_from_db()
        assert product.inventory.stock_quantity == 2
        assert product.inventory.reserved_quantity == 0

    @override_settings(
        RAZORPAY_KEY_ID="rzp_test_abc",
        RAZORPAY_KEY_SECRET=RZP_SECRET,
        RAZORPAY_WEBHOOK_SECRET=WEBHOOK_SECRET,
    )
    def test_webhook_idempotency_and_failed_payment_stock_release(self, monkeypatch):
        from apps.payments import services as pay_services

        monkeypatch.setattr(
            pay_services,
            "_call_razorpay_create_order",
            lambda amount_paise, receipt: {"id": "order_rzp_wh1", "amount": amount_paise},
        )
        _, address, _, product = _setup_checkout_scenario(stock=5, price="100.00")
        cli = _login("buyer@test.local")

        co = cli.post(
            reverse("orders-checkout"),
            {"address_id": str(address.id), "payment_method": "RAZORPAY"},
            format="json",
        )
        order_id = co.json()["data"]["order"]["id"]
        cli.post(reverse("payments-razorpay-create"), {"order_id": order_id}, format="json")

        body_dict = {
            "event": "payment.failed",
            "payload": {
                "payment": {
                    "entity": {
                        "id": "pay_wh_fail",
                        "order_id": "order_rzp_wh1",
                        "error_description": "Card declined",
                    }
                }
            },
        }
        raw_body = json.dumps(body_dict).encode("utf-8")
        sig = _sign(raw_body.decode("utf-8"), WEBHOOK_SECRET)

        anon = APIClient()
        # Bad webhook signature rejected
        assert (
            anon.post(
                reverse("payments-razorpay-webhook"),
                data=raw_body,
                content_type="application/json",
                HTTP_X_RAZORPAY_SIGNATURE="wrong",
                HTTP_X_RAZORPAY_EVENT_ID="evt_001",
            ).status_code
            == 400
        )
        # Valid webhook marks failed & releases reserved stock
        w1 = anon.post(
            reverse("payments-razorpay-webhook"),
            data=raw_body,
            content_type="application/json",
            HTTP_X_RAZORPAY_SIGNATURE=sig,
            HTTP_X_RAZORPAY_EVENT_ID="evt_001",
        )
        assert w1.status_code == 200
        assert w1.json()["data"]["duplicate"] is False
        assert Order.objects.get(pk=order_id).status == OrderStatus.PAYMENT_FAILED
        assert Payment.objects.get(gateway_order_id="order_rzp_wh1").status == PaymentStatus.FAILED
        product.inventory.refresh_from_db()
        assert product.inventory.reserved_quantity == 0
        assert product.inventory.stock_quantity == 5

        # Duplicate event acknowledged without reprocessing
        w2 = anon.post(
            reverse("payments-razorpay-webhook"),
            data=raw_body,
            content_type="application/json",
            HTTP_X_RAZORPAY_SIGNATURE=sig,
            HTTP_X_RAZORPAY_EVENT_ID="evt_001",
        )
        assert w2.status_code == 200
        assert w2.json()["data"]["duplicate"] is True
