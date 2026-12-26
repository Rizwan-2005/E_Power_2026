import uuid
from decimal import Decimal

from django.conf import settings
from django.db import models


class PlatformSettings(models.Model):
    """Singleton platform configuration row."""

    id = models.PositiveSmallIntegerField(primary_key=True, default=1, editable=False)
    default_commission_pct = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("10.00"))
    base_delivery_fee = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("25.00"))
    per_km_delivery_fee = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("8.00"))
    free_delivery_threshold = models.DecimalField(
        max_digits=10, decimal_places=2, default=Decimal("499.00")
    )
    payment_reservation_ttl_minutes = models.PositiveIntegerField(default=15)
    max_delivery_radius_km = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("15.00"))
    auto_assign_delivery = models.BooleanField(default=True)
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="platform_settings_updates",
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "platform_settings"

    @classmethod
    def get_solo(cls) -> "PlatformSettings":
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj

    def calculate_delivery_fee(self, subtotal: Decimal, distance_km: float = 2.0) -> Decimal:
        if subtotal >= self.free_delivery_threshold:
            return Decimal("0.00")
        dist = max(0.0, float(distance_km))
        fee = self.base_delivery_fee + (Decimal(str(round(dist, 2))) * self.per_km_delivery_fee)
        return fee.quantize(Decimal("0.01"))


class CommissionStatus(models.TextChoices):
    ACCRUED = "ACCRUED", "Accrued"
    SETTLED = "SETTLED", "Settled"
    REVERSED = "REVERSED", "Reversed"


class VendorCommission(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    order = models.OneToOneField(
        "orders.Order",
        on_delete=models.PROTECT,
        related_name="commission",
    )
    store = models.ForeignKey(
        "stores.Store",
        on_delete=models.PROTECT,
        related_name="commissions",
    )
    gross_amount = models.DecimalField(max_digits=10, decimal_places=2)
    commission_rate_pct = models.DecimalField(max_digits=5, decimal_places=2)
    commission_amount = models.DecimalField(max_digits=10, decimal_places=2)
    net_vendor_amount = models.DecimalField(max_digits=10, decimal_places=2)
    status = models.CharField(
        max_length=16,
        choices=CommissionStatus.choices,
        default=CommissionStatus.ACCRUED,
        db_index=True,
    )
    settled_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "vendor_commissions"
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["store", "status"])]
