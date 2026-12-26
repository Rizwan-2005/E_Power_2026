"""Real-time channel broadcasts and persistent in-app notification service."""
from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer

from .models import Notification


def _send_group(group_name: str, msg_type: str, payload: dict) -> None:
    layer = get_channel_layer()
    if not layer:
        return
    try:
        async_to_sync(layer.group_send)(group_name, {"type": msg_type, "payload": payload})
    except Exception:  # noqa: BLE001
        pass


def create_notification(*, user, notif_type: str, title: str, body: str = "", data: dict | None = None):
    notif = Notification.objects.create(
        user=user,
        type=notif_type,
        title=title[:160],
        body=body,
        data=data or {},
    )
    _send_group(
        f"user_notifications_{user.id}",
        "notification_event",
        {
            "type": "notification",
            "id": str(notif.id),
            "notif_type": notif.type,
            "title": notif.title,
            "body": notif.body,
            "data": notif.data,
            "is_read": notif.is_read,
            "created_at": notif.created_at.isoformat(),
        },
    )
    return notif


def broadcast_order_event(*, order, event_type: str, extra: dict | None = None) -> None:
    payload = {
        "type": event_type,
        "order_id": str(order.id),
        "order_number": order.order_number,
        "status": order.status,
        **(extra or {}),
    }
    _send_group(f"order_{order.id}", "order_event", payload)
    _send_group(f"vendor_store_{order.store_id}", "order_event", payload)

    delivery = getattr(order, "delivery", None)
    if delivery and delivery.partner_id:
        _send_group(f"delivery_{delivery.partner_id}", "order_event", payload)

    if event_type == "order_status_updated":
        label = order.status.replace("_", " ").title()
        create_notification(
            user=order.customer.user,
            notif_type="ORDER_STATUS",
            title=f"Order {order.order_number}: {label}",
            body=(extra or {}).get("note") or f"Your order is now {label}.",
            data={"order_id": str(order.id), "status": order.status},
        )
        if order.status == "PLACED":
            create_notification(
                user=order.store.vendor.user,
                notif_type="NEW_ORDER",
                title=f"New order {order.order_number}",
                body=f"New order received for {order.store.name}.",
                data={"order_id": str(order.id), "store_id": str(order.store_id)},
            )
        if order.status == "ASSIGNED" and delivery and delivery.partner_id:
            create_notification(
                user=delivery.partner.user,
                notif_type="DELIVERY_ASSIGNED",
                title=f"Assigned delivery {order.order_number}",
                body=f"Pickup from {order.store.name}.",
                data={"order_id": str(order.id), "delivery_id": str(delivery.id)},
            )
