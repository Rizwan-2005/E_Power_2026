"""Automated tests for Phase 5 Addresses and single-vendor Cart."""
from decimal import Decimal

import pytest
from django.urls import reverse
from rest_framework.test import APIClient

from apps.accounts.models import ApprovalStatus, CustomerProfile, User, UserRole, VendorProfile
from apps.catalog.services import create_product_with_inventory
from apps.stores.models import Store

PASSWORD = "Str0ng!Pass#2026"


def _login(email: str) -> APIClient:
    cli = APIClient()
    resp = cli.post(reverse("auth-login"), {"email": email, "password": PASSWORD}, format="json")
    assert resp.status_code == 200
    cli.credentials(HTTP_AUTHORIZATION=f"Bearer {resp.json()['data']['access']}")
    return cli


def _make_customer(email: str):
    user = User.objects.create_user(email=email, password=PASSWORD, full_name="Cust", role=UserRole.CUSTOMER)
    CustomerProfile.objects.create(user=user)
    return user


def _make_store_with_product(email: str, name: str, price="100.00", stock=5):
    u = User.objects.create_user(email=email, password=PASSWORD, full_name=name, role=UserRole.VENDOR)
    vp = VendorProfile.objects.create(user=u, business_name=name, approval_status=ApprovalStatus.APPROVED)
    store = Store.objects.create(
        vendor=vp,
        name=f"{name} Store",
        address_line="1 Main Rd",
        city="Bengaluru",
        state="KA",
        postal_code="560001",
        latitude="12.971600",
        longitude="77.594600",
        approval_status=ApprovalStatus.APPROVED,
    )
    product = create_product_with_inventory(
        store=store,
        validated_data={"name": f"{name} Item", "sku": f"{name}-1", "price": Decimal(price), "unit": "1kg"},
        initial_stock=stock,
        actor=u,
    )
    return store, product


@pytest.mark.django_db
class TestAddressesAndCart:
    def test_address_crud_and_owner_isolation(self):
        _make_customer("a1@test.local")
        _make_customer("a2@test.local")
        c1 = _login("a1@test.local")
        c2 = _login("a2@test.local")

        r1 = c1.post(
            reverse("addresses-list"),
            {
                "label": "Home",
                "recipient_name": "Alice",
                "phone": "9999999999",
                "line1": "12 MG Road",
                "city": "Bengaluru",
                "state": "KA",
                "postal_code": "560001",
            },
            format="json",
        )
        assert r1.status_code == 201
        addr1 = r1.json()["data"]["address"]
        assert addr1["is_default"] is True

        # Second user cannot read or delete first user's address
        assert c2.get(reverse("addresses-detail", args=[addr1["id"]])).status_code == 404
        assert c2.delete(reverse("addresses-detail", args=[addr1["id"]])).status_code == 404

        r2 = c1.post(
            reverse("addresses-list"),
            {
                "label": "Work",
                "recipient_name": "Alice",
                "phone": "9999999999",
                "line1": "88 Indiranagar",
                "city": "Bengaluru",
                "state": "KA",
                "postal_code": "560038",
                "is_default": True,
            },
            format="json",
        )
        assert r2.status_code == 201
        addr2_id = r2.json()["data"]["address"]["id"]
        assert c1.get(reverse("addresses-detail", args=[addr1["id"]])).json()["data"]["address"]["is_default"] is False
        assert c1.post(reverse("addresses-set-default", args=[addr1["id"]])).status_code == 200
        assert c1.get(reverse("addresses-detail", args=[addr2_id])).json()["data"]["address"]["is_default"] is False

    def test_single_vendor_cart_conflict_stock_guard_and_totals(self):
        _make_customer("shopper@test.local")
        _, prod_a = _make_store_with_product("sa@test.local", "Alpha", price="120.00", stock=3)
        _, prod_b = _make_store_with_product("sb@test.local", "Beta", price="80.00", stock=5)
        cli = _login("shopper@test.local")

        # Add 2 of prod_a
        add1 = cli.post(
            reverse("cart-item-add"),
            {"product_id": str(prod_a.id), "quantity": 2},
            format="json",
        )
        assert add1.status_code == 201
        cart = add1.json()["data"]["cart"]
        assert cart["subtotal"] == "240.00"
        assert cart["item_count"] == 2
        item_id = cart["items"][0]["id"]

        # Exceeding stock blocked
        over = cli.patch(reverse("cart-item-detail", args=[item_id]), {"quantity": 4}, format="json")
        assert over.status_code == 400

        # Different store returns 409 STORE_CONFLICT
        conflict = cli.post(
            reverse("cart-item-add"),
            {"product_id": str(prod_b.id), "quantity": 1},
            format="json",
        )
        assert conflict.status_code == 409
        assert conflict.json()["errors"]["code"] == "STORE_CONFLICT"

        # replace_cart=True switches cleanly
        switched = cli.post(
            reverse("cart-item-add"),
            {"product_id": str(prod_b.id), "quantity": 2, "replace_cart": True},
            format="json",
        )
        assert switched.status_code == 201
        new_cart = switched.json()["data"]["cart"]
        assert len(new_cart["items"]) == 1
        assert new_cart["subtotal"] == "160.00"
        assert new_cart["store_name"] == "Beta Store"

        # Clear cart resets store
        cleared = cli.delete(reverse("cart-detail"))
        assert cleared.status_code == 200
        assert cleared.json()["data"]["cart"]["store"] is None
        assert cleared.json()["data"]["cart"]["item_count"] == 0
