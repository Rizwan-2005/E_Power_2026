import uuid
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models
from django.utils import timezone


class DiscountType(models.TextChoices):
    PERCENT = "PERCENT", "Percentage"
    FLAT = "FLAT", "Flat Amount"


class Coupon(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    code = models.CharField(max_length=40, unique=True)
    title = models.CharField(max_length=160)
    discount_type = models.CharField(max_length=16, choices=DiscountType.choices, default=DiscountType.PERCENT)
    discount_value = models.DecimalField(
        max_digits=10, decimal_places=2, validators=[MinValueValidator(Decimal("0.01"))]
    )
    min_order_amount = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    max_discount_amount = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True
    )
    usage_limit_total = models.PositiveIntegerField(null=True, blank=True)
    usage_limit_per_user = models.PositiveIntegerField(default=1)
    used_count = models.PositiveIntegerField(default=0)
    store = models.ForeignKey(
        "stores.Store",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="coupons",
    )
    starts_at = models.DateTimeField(default=timezone.now)
    expires_at = models.DateTimeField(null=True, blank=True)
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "coupons"
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["is_active", "starts_at", "expires_at"])]

    def save(self, *args, **kwargs):
        self.code = self.code.strip().upper()
        super().save(*args, **kwargs)

    def calculate_discount(self, *, subtotal: Decimal, customer, store) -> Decimal:
        now = timezone.now()
        if not self.is_active:
            raise ValidationError("This coupon is inactive.")
        if self.starts_at and now < self.starts_at:
            raise ValidationError("This coupon is not active yet.")
        if self.expires_at and now > self.expires_at:
            raise ValidationError("This coupon has expired.")
        if self.store_id and self.store_id != store.id:
            raise ValidationError("This coupon is not valid for this store.")
        if subtotal < self.min_order_amount:
            raise ValidationError(f"Minimum order amount for {self.code} is ₹{self.min_order_amount}.")
        if self.usage_limit_total is not None and self.used_count >= self.usage_limit_total:
            raise ValidationError("This coupon has reached its usage limit.")
        user_uses = CouponRedemption.objects.filter(coupon=self, customer=customer).count()
        if self.usage_limit_per_user and user_uses >= self.usage_limit_per_user:
            raise ValidationError("You have already used this coupon.")

        if self.discount_type == DiscountType.PERCENT:
            discount = (subtotal * self.discount_value / Decimal("100")).quantize(Decimal("0.01"))
            if self.max_discount_amount is not None:
                discount = min(discount, self.max_discount_amount)
        else:
            discount = min(self.discount_value, subtotal)
        return discount.quantize(Decimal("0.01"))

    def __str__(self) -> str:
        return self.code


class CouponRedemption(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    coupon = models.ForeignKey(Coupon, on_delete=models.PROTECT, related_name="redemptions")
    customer = models.ForeignKey(
        "accounts.CustomerProfile",
        on_delete=models.CASCADE,
        related_name="coupon_redemptions",
    )
    order = models.OneToOneField(
        "orders.Order",
        on_delete=models.CASCADE,
        related_name="coupon_redemption",
    )
    discount_applied = models.DecimalField(max_digits=10, decimal_places=2)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "coupon_redemptions"
        indexes = [models.Index(fields=["coupon", "customer"])]
