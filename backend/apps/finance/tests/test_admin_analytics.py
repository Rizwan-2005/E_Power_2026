"""Automated tests for Phase 10 Admin Analytics, Coupons, Commissions & Settings."""
from decimal import Decimal

import pytest
from django.urls import reverse
from rest_framework.test import APIClient

from apps.accounts.models import ApprovalStatus, CustomerProfile, User, UserRole, VendorProfile
from apps.addresses.models import Address
from apps.audit.models import AuditLog
from apps.cart.services import add_item_to_cart
from apps.catalog.services import create_product_with_inventory
from apps.finance.models import CommissionStatus, VendorCommission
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


@pytest.mark.django_db
class TestAdminAnalyticsAndFinance:
    def test_real_db_analytics_coupons_commission_settlement_and_settings(self):
        User.objects.create_superuser(email="adm@fin.local", password=PASSWORD, full_name="Admin")
        c_u = User.objects.create_user(email="c@fin.local", password=PASSWORD, full_name="Cust", role=UserRole.CUSTOMER)
        cp = CustomerProfile.objects.create(user=c_u)
        addr = Address.objects.create(
            user=c_u, label="Home", recipient_name="Cust", phone="9999999999",
            line1="12 St", city="BLR", state="KA", postal_code="560001", is_default=True,
        )
        v_u = User.objects.create_user(email="v@fin.local", password=PASSWORD, full_name="Vend", role=UserRole.VENDOR)
        vp = VendorProfile.objects.create(user=v_u, business_name="Fin Mart", approval_status=ApprovalStatus.APPROVED)
        store = Store.objects.create(
            vendor=vp, name="Fin Store", address_line="1 Main", city="BLR", state="KA",
            postal_code="560001", latitude="12.971600", longitude="77.594600",
            approval_status=ApprovalStatus.APPROVED, is_open=True,
        )
        prod = create_product_with_inventory(
            store=store,
            validated_data={"name": "Tea", "sku": "TEA-1", "price": Decimal("300.00"), "unit": "500g"},
            initial_stock=10, actor=v_u,
        )
        add_item_to_cart(customer_profile=cp, product_id=prod.id, quantity=2)
        order, _ = create_order_from_cart(customer=cp, address_id=addr.id, payment_method="COD")
        admin = User.objects.get(email="adm@fin.local")
        for st in (OrderStatus.ACCEPTED, OrderStatus.PACKED, OrderStatus.ASSIGNED, OrderStatus.PICKED_UP, OrderStatus.OUT_FOR_DELIVERY, OrderStatus.DELIVERED):
            transition_order_status(order=order, to_status=st, actor=admin)

        # Non-admin blocked
        c_cli = _login("c@fin.local")
        assert c_cli.get(reverse("admin-analytics-overview")).status_code == 403
        assert c_cli.get(reverse("admin-coupons-list")).status_code == 403
        assert c_cli.get(reverse("admin-settings")).status_code == 403

        a_cli = _login("adm@fin.local")
        overview = a_cli.get(reverse("admin-analytics-overview")).json()["data"]
        assert overview["kpis"]["total_orders"] == 1
        assert overview["kpis"]["delivered_orders"] == 1
        assert Decimal(overview["kpis"]["gmv"]) == order.total_amount
        assert Decimal(overview["kpis"]["commission_revenue"]) == Decimal("60.00")
        assert len(overview["revenue_series"]) == 1

        # Settle commission
        comm = VendorCommission.objects.get(order=order)
        settle = a_cli.post(reverse("admin-commission-settle", args=[comm.id]))
        assert settle.status_code == 200
        assert settle.json()["data"]["commission"]["status"] == CommissionStatus.SETTLED

        # Coupon CRUD
        c_create = a_cli.post(
            reverse("admin-coupons-list"),
            {"code": "WELCOME10", "title": "10% Off", "discount_type": "PERCENT", "discount_value": "10.00"},
            format="json",
        )
        assert c_create.status_code == 201
        cid = c_create.json()["data"]["coupon"]["id"]
        assert a_cli.patch(reverse("admin-coupons-detail", args=[cid]), {"is_active": False}, format="json").status_code == 200
        assert a_cli.delete(reverse("admin-coupons-detail", args=[cid])).status_code == 200

        # Settings update audited
        st_patch = a_cli.patch(
            reverse("admin-settings"),
            {"default_commission_pct": "12.50", "free_delivery_threshold": "599.00"},
            format="json",
        )
        assert st_patch.status_code == 200
        assert st_patch.json()["data"]["settings"]["default_commission_pct"] == "12.50"
        assert AuditLog.objects.filter(action="PLATFORM_SETTINGS_UPDATED").exists()
