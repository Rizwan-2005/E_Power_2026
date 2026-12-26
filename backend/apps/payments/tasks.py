from datetime import timedelta

from celery import shared_task
from django.utils import timezone

from apps.finance.models import PlatformSettings
from apps.orders.models import Order, OrderStatus

from .services import mark_payment_failed


@shared_task
def release_expired_payment_reservations():
    ttl_minutes = PlatformSettings.get_solo().payment_reservation_ttl_minutes
    cutoff = timezone.now() - timedelta(minutes=ttl_minutes)
    expired = Order.objects.filter(status=OrderStatus.PENDING_PAYMENT, created_at__lt=cutoff)
    count = 0
    for order in expired:
        mark_payment_failed(order=order, reason="Online payment session expired.")
        count += 1
    return count
