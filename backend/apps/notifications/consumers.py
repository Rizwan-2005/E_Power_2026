"""Authorized WebSocket consumers for live order tracking and notifications."""
from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer

from apps.accounts.models import UserRole, VerificationStatus
from apps.orders.models import Order
from apps.stores.models import Store


class BaseAuthenticatedConsumer(AsyncJsonWebsocketConsumer):
    async def receive_json(self, content, **kwargs):
        if content.get("type") == "ping":
            await self.send_json({"type": "pong"})


class OrderTrackingConsumer(BaseAuthenticatedConsumer):
    async def connect(self):
        user = self.scope.get("user")
        if not user or not user.is_authenticated:
            await self.close(code=4401)
            return

        self.order_id = self.scope["url_route"]["kwargs"]["order_id"]
        allowed = await self._is_authorized(user, self.order_id)
        if not allowed:
            await self.close(code=4403)
            return

        self.group_name = f"order_{self.order_id}"
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()
        await self.send_json({"type": "connected", "order_id": str(self.order_id)})

    async def disconnect(self, close_code):
        if hasattr(self, "group_name"):
            await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def order_event(self, event):
        await self.send_json(event["payload"])

    @database_sync_to_async
    def _is_authorized(self, user, order_id: str) -> bool:
        order = (
            Order.objects.select_related("customer", "store__vendor", "delivery__partner")
            .filter(pk=order_id)
            .first()
        )
        if not order:
            return False
        if user.role == UserRole.ADMIN:
            return True
        if user.role == UserRole.CUSTOMER and order.customer.user_id == user.id:
            return True
        if user.role == UserRole.VENDOR and order.store.vendor.user_id == user.id:
            return True
        delivery = getattr(order, "delivery", None)
        if (
            user.role == UserRole.DELIVERY_PARTNER
            and delivery
            and delivery.partner
            and delivery.partner.user_id == user.id
        ):
            return True
        return False


class VendorOrdersConsumer(BaseAuthenticatedConsumer):
    async def connect(self):
        user = self.scope.get("user")
        if not user or not user.is_authenticated:
            await self.close(code=4401)
            return
        store_id = self.scope["url_route"]["kwargs"]["store_id"]
        allowed = await self._is_authorized(user, store_id)
        if not allowed:
            await self.close(code=4403)
            return
        self.group_name = f"vendor_store_{store_id}"
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()
        await self.send_json({"type": "connected", "store_id": str(store_id)})

    async def disconnect(self, close_code):
        if hasattr(self, "group_name"):
            await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def order_event(self, event):
        await self.send_json(event["payload"])

    @database_sync_to_async
    def _is_authorized(self, user, store_id: str) -> bool:
        if user.role == UserRole.ADMIN:
            return True
        if user.role != UserRole.VENDOR:
            return False
        return Store.objects.filter(pk=store_id, vendor__user_id=user.id).exists()


class DeliveryAssignmentsConsumer(BaseAuthenticatedConsumer):
    async def connect(self):
        user = self.scope.get("user")
        if not user or not user.is_authenticated:
            await self.close(code=4401)
            return
        profile = getattr(user, "delivery_profile", None)
        if user.role != UserRole.DELIVERY_PARTNER or not profile or profile.verification_status != VerificationStatus.VERIFIED:
            await self.close(code=4403)
            return
        self.group_name = f"delivery_{profile.id}"
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()
        await self.send_json({"type": "connected", "partner_id": str(profile.id)})

    async def disconnect(self, close_code):
        if hasattr(self, "group_name"):
            await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def order_event(self, event):
        await self.send_json(event["payload"])


class NotificationsConsumer(BaseAuthenticatedConsumer):
    async def connect(self):
        user = self.scope.get("user")
        if not user or not user.is_authenticated:
            await self.close(code=4401)
            return
        self.group_name = f"user_notifications_{user.id}"
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()
        await self.send_json({"type": "connected"})

    async def disconnect(self, close_code):
        if hasattr(self, "group_name"):
            await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def notification_event(self, event):
        await self.send_json(event["payload"])
