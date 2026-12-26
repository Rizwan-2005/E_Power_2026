"""Automated tests for Phase 8 Delivery assignment, proximity, consent & state guards."""
from decimal import Decimal

import pytest
from django.urls import reverse
from rest_framework.test import APIClient

from apps.accounts.models import (
    ApprovalStatus,
    CustomerProfile,
    DeliveryPartnerProfile,
    User,
    UserRole,
    VendorProfile,
    VerificationStatus,
)
from apps.addresses.models import Address
from apps.cart.services import add_item_to_cart
from apps.catalog.services import create_product_with_inventory
from apps.deliveries.models import DeliveryStatus
from apps.orders.models import OrderStatus
from apps.orders.services import create_order_from_cart
from apps.orders.state_machine import transition_order_status
from apps.stores.models import Store

PASSWORD = "Str0ng!Pass#2026"


def _login(email: str) -> APIClient:
    cli = APIClient()
    r = cli.post(reverse("auth-login"), {"email": email, "password": PASSWORD}, format="json")
    assert r.status_code == 200
    cli.credentials(HTTP_AUTHORIZATION=f"Bearer {r.json()['data']['access']}")
    return cli


def _make_rider(email: str, name: str, lat=None, lng=None, is_online=True, consent=False):
    u = User.objects.create_user(email=email, password=PASSWORD, full_name=name, role=UserRole.DELIVERY_PARTNER)
    dp = DeliveryPartnerProfile.objects.create(
        user=u,
        vehicle_type="BIKE",
        verification_status=VerificationStatus.VERIFIED,
        is_online=is_online,
        is_available=True,
        location_consent=consent,
        last_lat=Decimal(lat) if lat else None,
        last_lng=Decimal(lng) if lng else None,
    )
    return u, dp


def _make_packed_order():
    c_u = User.objects.create_user(email="c@del.local", password=PASSWORD, full_name="Cust", role=UserRole.CUSTOMER)
    cp = CustomerProfile.objects.create(user=c_u)
    addr = Address.objects.create(
        user=c_u, label="Home", recipient_name="Cust", phone="9999999999",
        line1="50 Indiranagar", city="BLR", state="KA", postal_code="560038",
        latitude="12.978000", longitude="77.640000", is_default=True,
    )
    v_u = User.objects.create_user(email="v@del.local", password=PASSWORD, full_name="Vend", role=UserRole.VENDOR)
    vp = VendorProfile.objects.create(user=v_u, business_name="Del Store", approval_status=ApprovalStatus.APPROVED)
    store = Store.objects.create(
        vendor=vp, name="Del Store", address_line="MG Road", city="BLR", state="KA",
        postal_code="560001", latitude="12.971600", longitude="77.594600",
        approval_status=ApprovalStatus.APPROVED, is_open=True,
    )
    prod = create_product_with_inventory(
        store=store,
        validated_data={"name": "Bread", "sku": "BRD-1", "price": Decimal("40.00"), "unit": "1 loaf"},
        initial_stock=10, actor=v_u,
    )
    admin = User.objects.create_superuser(email="adm@del.local", password=PASSWORD, full_name="Admin")
    add_item_to_cart(customer_profile=cp, product_id=prod.id, quantity=2)
    order, _ = create_order_from_cart(customer=cp, address_id=addr.id, payment_method="COD")
    transition_order_status(order=order, to_status=OrderStatus.ACCEPTED, actor=v_u)
    transition_order_status(order=order, to_status=OrderStatus.PACKED, actor=v_u)
    return order, admin


@pytest.mark.django_db
class TestDeliveryModule:
    def test_proximity_assignment_blocks_double_assign_and_enforces_sequence(self):
        order, _ = _make_packed_order()
        _, rider_far = _make_rider("far@del.local", "Far Rider", lat="13.100000", lng="77.700000", consent=True)
        _, rider_near = _make_rider("near@del.local", "Near Rider", lat="12.972000", lng="77.595000", consent=True)

        a_cli = _login("adm@del.local")
        assign_resp = a_cli.post(reverse("admin-order-assign-partner", args=[order.id]), {}, format="json")
        assert assign_resp.status_code == 200
        delivery = assign_resp.json()["data"]["delivery"]
        assert delivery["partner"] == str(rider_near.id)
        did = delivery["id"]

        # Double assignment rejected
        assert a_cli.post(reverse("admin-order-assign-partner", args=[order.id]), {}, format="json").status_code == 409

        # Other rider cannot access or update assigned delivery
        far_cli = _login("far@del.local")
        assert far_cli.get(reverse("delivery-detail", args=[did])).status_code == 404
        assert far_cli.post(reverse("delivery-pickup", args=[did])).status_code == 404

        # Assigned rider cannot mark DELIVERED before PICKED_UP
        near_cli = _login("near@del.local")
        assert near_cli.post(reverse("delivery-complete", args=[did])).status_code == 409

        # Full valid sequence
        assert near_cli.post(reverse("delivery-pickup", args=[did])).status_code == 200
        assert near_cli.post(reverse("delivery-out", args=[did])).status_code == 200
        done = near_cli.post(reverse("delivery-complete", args=[did]))
        assert done.status_code == 200
        assert done.json()["data"]["delivery"]["status"] == DeliveryStatus.DELIVERED

        # Earnings reflect completed delivery
        earn = near_cli.get(reverse("delivery-earnings")).json()["data"]
        assert earn["total_deliveries"] == 1
        assert Decimal(earn["total_earnings"]) > Decimal("0.00")

    def test_gps_location_requires_explicit_consent(self):
        order, _ = _make_packed_order()
        _, rider = _make_rider("gps@del.local", "GPS Rider", consent=False)
        a_cli = _login("adm@del.local")
        a_cli.post(reverse("admin-order-assign-partner", args=[order.id]), {"partner_id": str(rider.id)}, format="json")

        r_cli = _login("gps@del.local")
        assert (
            r_cli.post(
                reverse("delivery-location-ping"),
                {"latitude": "12.973000", "longitude": "77.596000"},
                format="json",
            ).status_code
            == 400
        )

        # Grant consent -> ping succeeds
        assert r_cli.patch(reverse("delivery-location-consent"), {"location_consent": True}, format="json").status_code == 200
        ok = r_cli.post(
            reverse("delivery-location-ping"),
            {"latitude": "12.973000", "longitude": "77.596000"},
            format="json",
        )
        assert ok.status_code == 200
        assert ok.json()["data"]["deliveries_updated"] == 1
