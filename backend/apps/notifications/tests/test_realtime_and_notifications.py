"""Tests for Phase 9 Notifications REST API & JWT-authorized WebSocket consumers."""
from decimal import Decimal

import pytest
from asgiref.sync import sync_to_async
from channels.routing import URLRouter
from channels.testing import WebsocketCommunicator
from django.urls import reverse
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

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
from apps.deliveries.services import assign_delivery_partner, record_partner_location
from apps.notifications.models import Notification
from apps.notifications.routing import websocket_urlpatterns
from apps.notifications.ws_auth import JWTQueryAuthMiddleware
from apps.orders.models import OrderStatus
from apps.orders.services import create_order_from_cart
from apps.orders.state_machine import transition_order_status
from apps.stores.models import Store

PASSWORD = "Str0ng!Pass#2026"


def _ws_app():
    return JWTQueryAuthMiddleware(URLRouter(websocket_urlpatterns))


def _token_for(user) -> str:
    return str(AccessToken.for_user(user))


def _setup_order_actors():
    cust = User.objects.create_user(email="ws_c@test.local", password=PASSWORD, full_name="Cust", role=UserRole.CUSTOMER)
    cp = CustomerProfile.objects.create(user=cust)
    other_cust = User.objects.create_user(email="ws_other@test.local", password=PASSWORD, full_name="Other", role=UserRole.CUSTOMER)
    CustomerProfile.objects.create(user=other_cust)
    addr = Address.objects.create(
        user=cust, label="Home", recipient_name="Cust", phone="9999999999",
        line1="12 St", city="BLR", state="KA", postal_code="560001", is_default=True,
    )
    vend = User.objects.create_user(email="ws_v@test.local", password=PASSWORD, full_name="Vend", role=UserRole.VENDOR)
    vp = VendorProfile.objects.create(user=vend, business_name="WS Mart", approval_status=ApprovalStatus.APPROVED)
    store = Store.objects.create(
        vendor=vp, name="WS Store", address_line="1 Main", city="BLR", state="KA",
        postal_code="560001", latitude="12.971600", longitude="77.594600",
        approval_status=ApprovalStatus.APPROVED, is_open=True,
    )
    prod = create_product_with_inventory(
        store=store,
        validated_data={"name": "Juice", "sku": "JUC-1", "price": Decimal("80.00"), "unit": "1L"},
        initial_stock=10, actor=vend,
    )
    rider = User.objects.create_user(email="ws_r@test.local", password=PASSWORD, full_name="Rider", role=UserRole.DELIVERY_PARTNER)
    dp = DeliveryPartnerProfile.objects.create(
        user=rider, vehicle_type="BIKE", verification_status=VerificationStatus.VERIFIED,
        is_online=True, is_available=True, location_consent=True,
    )
    admin = User.objects.create_superuser(email="ws_adm@test.local", password=PASSWORD, full_name="Admin")
    add_item_to_cart(customer_profile=cp, product_id=prod.id, quantity=1)
    order, _ = create_order_from_cart(customer=cp, address_id=addr.id, payment_method="COD")
    return cust, other_cust, vend, rider, dp, admin, store, order


@pytest.mark.django_db
class TestNotificationREST:
    def test_inbox_mark_read_and_isolation(self):
        u1 = User.objects.create_user(email="n1@test.local", password=PASSWORD, full_name="N1", role=UserRole.CUSTOMER)
        u2 = User.objects.create_user(email="n2@test.local", password=PASSWORD, full_name="N2", role=UserRole.CUSTOMER)
        n = Notification.objects.create(user=u1, type="ORDER_STATUS", title="Order Accepted", body="On track")

        cli1 = APIClient()
        cli1.credentials(HTTP_AUTHORIZATION=f"Bearer {_token_for(u1)}")
        cli2 = APIClient()
        cli2.credentials(HTTP_AUTHORIZATION=f"Bearer {_token_for(u2)}")

        list_r = cli1.get(reverse("notifications-list"))
        assert list_r.status_code == 200
        assert list_r.json()["data"]["unread_count"] == 1

        # Other user cannot mark u1's notification read
        assert cli2.post(reverse("notifications-read", args=[n.id])).status_code == 404

        assert cli1.post(reverse("notifications-read", args=[n.id])).status_code == 200
        assert cli1.get(reverse("notifications-list")).json()["data"]["unread_count"] == 0


@pytest.mark.django_db(transaction=True)
@pytest.mark.asyncio
class TestWebSockets:
    async def test_unauthenticated_and_unauthorized_connections_rejected(self):
        _, other_cust, _, _, _, _, _, order = await sync_to_async(_setup_order_actors)()

        # No token -> rejected
        anon_comm = WebsocketCommunicator(_ws_app(), f"/ws/orders/{order.id}/")
        connected, close_code = await anon_comm.connect()
        assert connected is False
        assert close_code == 4401

        # Wrong customer -> rejected
        other_tok = await sync_to_async(_token_for)(other_cust)
        other_comm = WebsocketCommunicator(_ws_app(), f"/ws/orders/{order.id}/?token={other_tok}")
        connected, close_code = await other_comm.connect()
        assert connected is False
        assert close_code == 4403

    async def test_live_order_status_and_location_broadcast_across_roles(self):
        cust, _, vend, _, dp, admin, _, order = await sync_to_async(_setup_order_actors)()
        cust_tok = await sync_to_async(_token_for)(cust)
        vend_tok = await sync_to_async(_token_for)(vend)

        c_comm = WebsocketCommunicator(_ws_app(), f"/ws/orders/{order.id}/?token={cust_tok}")
        v_comm = WebsocketCommunicator(_ws_app(), f"/ws/vendor/{order.store_id}/orders/?token={vend_tok}")

        assert (await c_comm.connect())[0] is True
        assert (await c_comm.receive_json_from())["type"] == "connected"
        assert (await v_comm.connect())[0] is True
        assert (await v_comm.receive_json_from())["type"] == "connected"

        # Vendor accepts -> BOTH customer and vendor sessions receive live event
        await sync_to_async(transition_order_status)(order=order, to_status=OrderStatus.ACCEPTED, actor=vend)
        c_msg = await c_comm.receive_json_from(timeout=3)
        v_msg = await v_comm.receive_json_from(timeout=3)
        assert c_msg["type"] == "order_status_updated"
        assert c_msg["status"] == "ACCEPTED"
        assert v_msg["status"] == "ACCEPTED"

        # Pack & assign -> rider GPS ping reaches customer live
        await sync_to_async(transition_order_status)(order=order, to_status=OrderStatus.PACKED, actor=vend)
        await c_comm.receive_json_from(timeout=3)
        await sync_to_async(assign_delivery_partner)(order=order, actor=admin, partner=dp)
        await c_comm.receive_json_from(timeout=3)
        await sync_to_async(record_partner_location)(
            partner=dp, latitude=Decimal("12.974500"), longitude=Decimal("77.599000")
        )
        loc_msg = await c_comm.receive_json_from(timeout=3)
        assert loc_msg["type"] == "delivery_location_updated"
        assert loc_msg["latitude"] == "12.974500"

        await c_comm.disconnect()
        await v_comm.disconnect()
