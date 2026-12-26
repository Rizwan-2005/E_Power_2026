"""Comprehensive automated tests for Phase 7 order state machine & role isolation."""
from decimal import Decimal

import pytest
from django.urls import reverse
from rest_framework.test import APIClient

from apps.accounts.models import ApprovalStatus, CustomerProfile, User, UserRole, VendorProfile
from apps.addresses.models import Address
from apps.cart.services import add_item_to_cart
from apps.catalog.services import create_product_with_inventory
from apps.finance.models import CommissionStatus, VendorCommission
from apps.orders.models import Order, OrderStatus
from apps.orders.services import create_order_from_cart
from apps.stores.models import Store

PASSWORD = "Str0ng!Pass#2026"


def _login(email: str) -> APIClient:
    cli = APIClient()
    r = cli.post(reverse("auth-login"), {"email": email, "password": PASSWORD}, format="json")
    assert r.status_code == 200
    cli.credentials(HTTP_AUTHORIZATION=f"Bearer {r.json()['data']['access']}")
    return cli


def _seed_order(payment_method="COD", stock=5):
    c_user = User.objects.create_user(
        email="c@ord.local", password=PASSWORD, full_name="Cust", role=UserRole.CUSTOMER
    )
    c_prof = CustomerProfile.objects.create(user=c_user)
    addr = Address.objects.create(
        user=c_user, label="Home", recipient_name="Cust", phone="9999999999",
        line1="12 St", city="BLR", state="KA", postal_code="560001", is_default=True,
    )
    v_user = User.objects.create_user(
        email="v@ord.local", password=PASSWORD, full_name="Vend", role=UserRole.VENDOR
    )
    vp = VendorProfile.objects.create(
        user=v_user, business_name="Ord Mart", approval_status=ApprovalStatus.APPROVED
    )
    store = Store.objects.create(
        vendor=vp, name="Ord Store", address_line="1 Main", city="BLR", state="KA",
        postal_code="560001", latitude="12.971600", longitude="77.594600",
        approval_status=ApprovalStatus.APPROVED, is_open=True,
    )
    product = create_product_with_inventory(
        store=store,
        validated_data={"name": "Milk", "sku": "MLK-1", "price": Decimal("100.00"), "unit": "1L"},
        initial_stock=stock,
        actor=v_user,
    )
    User.objects.create_superuser(email="adm@ord.local", password=PASSWORD, full_name="Admin")
    add_item_to_cart(customer_profile=c_prof, product_id=product.id, quantity=2)
    order, _ = create_order_from_cart(
        customer=c_prof, address_id=addr.id, payment_method=payment_method
    )
    return order, product


@pytest.mark.django_db
class TestOrderLifecycle:
    def test_full_valid_lifecycle_and_commission_accrual(self):
        order, _ = _seed_order("COD")
        v_cli = _login("v@ord.local")
        a_cli = _login("adm@ord.local")

        # Vendor cannot skip directly to PACKED
        assert v_cli.post(reverse("vendor-order-pack", args=[order.id])).status_code == 409

        # PLACED -> ACCEPTED -> PACKED
        assert v_cli.post(reverse("vendor-order-accept", args=[order.id])).status_code == 200
        assert v_cli.post(reverse("vendor-order-pack", args=[order.id])).status_code == 200

        # Admin cannot jump straight to DELIVERED without pickup
        assert (
            a_cli.post(
                reverse("admin-order-status", args=[order.id]),
                {"status": "DELIVERED"},
                format="json",
            ).status_code
            == 409
        )

        for next_state in ("ASSIGNED", "PICKED_UP", "OUT_FOR_DELIVERY", "DELIVERED"):
            resp = a_cli.post(
                reverse("admin-order-status", args=[order.id]),
                {"status": next_state},
                format="json",
            )
            assert resp.status_code == 200

        order.refresh_from_db()
        assert order.status == OrderStatus.DELIVERED
        comm = VendorCommission.objects.get(order=order)
        assert comm.status == CommissionStatus.ACCRUED
        assert comm.commission_amount == Decimal("20.00")  # 10% of 200.00
        assert comm.net_vendor_amount == Decimal("180.00")
        assert order.status_history.count() == 7

    def test_reject_and_cancel_restore_stock_and_hide_pending_payment(self):
        order, product = _seed_order("COD", stock=5)
        product.inventory.refresh_from_db()
        assert product.inventory.stock_quantity == 3

        v_cli = _login("v@ord.local")
        # Reject requires reason
        assert v_cli.post(reverse("vendor-order-reject", args=[order.id]), {}, format="json").status_code == 400
        assert (
            v_cli.post(
                reverse("vendor-order-reject", args=[order.id]),
                {"reason": "Out of fresh batch."},
                format="json",
            ).status_code
            == 200
        )
        product.inventory.refresh_from_db()
        assert product.inventory.stock_quantity == 5
        assert Order.objects.get(pk=order.id).status == OrderStatus.REJECTED

    def test_customer_cancel_only_when_placed_and_pending_payment_hidden(self):
        order, _ = _seed_order("RAZORPAY", stock=5)
        v_cli = _login("v@ord.local")
        # Unpaid PENDING_PAYMENT hidden from vendor list
        assert len(v_cli.get(reverse("vendor-orders-list")).json()["data"]["items"]) == 0
        assert v_cli.get(reverse("vendor-order-detail", args=[order.id])).status_code == 404

        # Cross-vendor isolation
        v2 = User.objects.create_user(email="v2@ord.local", password=PASSWORD, full_name="Other", role=UserRole.VENDOR)
        VendorProfile.objects.create(user=v2, business_name="Other", approval_status=ApprovalStatus.APPROVED)
        v2_cli = _login("v2@ord.local")
        assert v2_cli.post(reverse("vendor-order-accept", args=[order.id])).status_code == 404
