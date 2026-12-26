"""Store and StoreOperatingHours models."""
import uuid
from decimal import Decimal

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils.text import slugify

from apps.accounts.models import ApprovalStatus, VendorProfile
from apps.catalog.models import Category
from common.validators import safe_upload_path, validate_image_upload


def store_logo_upload_to(instance, filename):
    return safe_upload_path("stores/logos", filename)


def store_banner_upload_to(instance, filename):
    return safe_upload_path("stores/banners", filename)


class Store(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    vendor = models.ForeignKey(
        VendorProfile,
        on_delete=models.CASCADE,
        related_name="stores",
    )
    category = models.ForeignKey(
        Category,
        on_delete=models.PROTECT,
        related_name="stores",
        null=True,
        blank=True,
    )
    name = models.CharField(max_length=180)
    slug = models.SlugField(max_length=200, unique=True)
    description = models.TextField(blank=True, default="")
    logo = models.ImageField(
        upload_to=store_logo_upload_to,
        null=True,
        blank=True,
        validators=[validate_image_upload],
    )
    banner = models.ImageField(
        upload_to=store_banner_upload_to,
        null=True,
        blank=True,
        validators=[validate_image_upload],
    )
    phone = models.CharField(max_length=20, blank=True, default="")
    email = models.EmailField(blank=True, default="")
    address_line = models.CharField(max_length=255)
    city = models.CharField(max_length=100)
    state = models.CharField(max_length=100)
    postal_code = models.CharField(max_length=20)
    latitude = models.DecimalField(
        max_digits=9,
        decimal_places=6,
        validators=[MinValueValidator(Decimal("-90")), MaxValueValidator(Decimal("90"))],
    )
    longitude = models.DecimalField(
        max_digits=9,
        decimal_places=6,
        validators=[MinValueValidator(Decimal("-180")), MaxValueValidator(Decimal("180"))],
    )
    delivery_radius_km = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=Decimal("5.00"),
        validators=[MinValueValidator(Decimal("0.50")), MaxValueValidator(Decimal("50.00"))],
    )
    min_order_amount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=Decimal("0.00"),
        validators=[MinValueValidator(Decimal("0.00"))],
    )
    approval_status = models.CharField(
        max_length=20,
        choices=ApprovalStatus.choices,
        default=ApprovalStatus.PENDING,
        db_index=True,
    )
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="approved_stores",
    )
    approved_at = models.DateTimeField(null=True, blank=True)
    rejection_reason = models.TextField(blank=True, default="")
    is_open = models.BooleanField(default=True)
    is_active = models.BooleanField(default=True)
    avg_rating = models.DecimalField(max_digits=3, decimal_places=2, default=Decimal("0.00"))
    review_count = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "stores"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["approval_status", "is_active", "is_open"]),
            models.Index(fields=["latitude", "longitude"]),
            models.Index(fields=["category", "approval_status"]),
        ]

    def save(self, *args, **kwargs):
        if not self.slug:
            base = slugify(self.name)[:170] or "store"
            slug = base
            counter = 1
            while Store.objects.filter(slug=slug).exclude(pk=self.pk).exists():
                slug = f"{base}-{counter}"
                counter += 1
            self.slug = slug
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.name} ({self.approval_status})"


class DayOfWeek(models.IntegerChoices):
    MONDAY = 0, "Monday"
    TUESDAY = 1, "Tuesday"
    WEDNESDAY = 2, "Wednesday"
    THURSDAY = 3, "Thursday"
    FRIDAY = 4, "Friday"
    SATURDAY = 5, "Saturday"
    SUNDAY = 6, "Sunday"


class StoreOperatingHours(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    store = models.ForeignKey(
        Store,
        on_delete=models.CASCADE,
        related_name="operating_hours",
    )
    day_of_week = models.IntegerField(choices=DayOfWeek.choices)
    open_time = models.TimeField(default="08:00")
    close_time = models.TimeField(default="22:00")
    is_closed = models.BooleanField(default=False)

    class Meta:
        db_table = "store_operating_hours"
        ordering = ["day_of_week"]
        constraints = [
            models.UniqueConstraint(
                fields=["store", "day_of_week"],
                name="unique_store_day_of_week",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.store.name} - {self.get_day_of_week_display()}"
