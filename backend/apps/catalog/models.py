"""Catalog models: Category, Product, ProductImage, Inventory, StockMovement."""
import uuid
from decimal import Decimal

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models
from django.db.models import F, Q
from django.utils.text import slugify

from common.validators import safe_upload_path, validate_image_upload


class CategoryType(models.TextChoices):
    STORE = "STORE", "Store"
    PRODUCT = "PRODUCT", "Product"
    BOTH = "BOTH", "Both"


class StockMovementReason(models.TextChoices):
    RESTOCK = "RESTOCK", "Restock"
    ADJUSTMENT = "ADJUSTMENT", "Manual Adjustment"
    RESERVE = "RESERVE", "Checkout Reservation"
    RELEASE = "RELEASE", "Reservation Released"
    DEDUCT = "DEDUCT", "Order Fulfilled / Deducted"
    RETURN = "RETURN", "Order Returned"


def category_image_upload_to(instance, filename):
    return safe_upload_path("categories", filename)


def product_image_upload_to(instance, filename):
    return safe_upload_path("products", filename)


class Category(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    parent = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="children",
    )
    name = models.CharField(max_length=120)
    slug = models.SlugField(max_length=140, unique=True)
    category_type = models.CharField(
        max_length=16,
        choices=CategoryType.choices,
        default=CategoryType.BOTH,
        db_index=True,
    )
    image = models.ImageField(
        upload_to=category_image_upload_to,
        null=True,
        blank=True,
        validators=[validate_image_upload],
    )
    is_active = models.BooleanField(default=True, db_index=True)
    sort_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "categories"
        ordering = ["sort_order", "name"]
        indexes = [
            models.Index(fields=["parent", "category_type", "is_active"]),
        ]

    def save(self, *args, **kwargs):
        if not self.slug:
            base = slugify(self.name)[:120] or "category"
            slug = base
            counter = 1
            while Category.objects.filter(slug=slug).exclude(pk=self.pk).exists():
                slug = f"{base}-{counter}"
                counter += 1
            self.slug = slug
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return self.name


class Product(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    store = models.ForeignKey(
        "stores.Store",
        on_delete=models.CASCADE,
        related_name="products",
    )
    category = models.ForeignKey(
        Category,
        on_delete=models.PROTECT,
        related_name="products",
        null=True,
        blank=True,
    )
    name = models.CharField(max_length=200)
    slug = models.SlugField(max_length=220)
    sku = models.CharField(max_length=80)
    description = models.TextField(blank=True, default="")
    unit = models.CharField(max_length=40, default="1 unit")
    price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.00"))],
    )
    compare_at_price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True,
        validators=[MinValueValidator(Decimal("0.00"))],
    )
    tax_rate = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=Decimal("0.00"),
        validators=[MinValueValidator(Decimal("0.00"))],
    )
    is_active = models.BooleanField(default=True, db_index=True)
    is_featured = models.BooleanField(default=False)
    avg_rating = models.DecimalField(max_digits=3, decimal_places=2, default=Decimal("0.00"))
    review_count = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "products"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["store", "slug"], name="unique_product_slug_per_store"),
            models.UniqueConstraint(fields=["store", "sku"], name="unique_product_sku_per_store"),
            models.CheckConstraint(condition=Q(price__gte=0), name="product_price_non_negative"),
            models.CheckConstraint(condition=Q(tax_rate__gte=0), name="product_tax_non_negative"),
        ]
        indexes = [
            models.Index(fields=["store", "category", "is_active"]),
            models.Index(fields=["is_active", "is_featured"]),
        ]

    def save(self, *args, **kwargs):
        if not self.slug:
            base = slugify(self.name)[:190] or "product"
            slug = base
            counter = 1
            while Product.objects.filter(store=self.store, slug=slug).exclude(pk=self.pk).exists():
                slug = f"{base}-{counter}"
                counter += 1
            self.slug = slug
        super().save(*args, **kwargs)

    @property
    def is_orderable(self) -> bool:
        inv = getattr(self, "inventory", None)
        return bool(self.is_active and inv and inv.is_available and inv.available_quantity > 0)

    def __str__(self) -> str:
        return f"{self.name} ({self.store.name})"


class ProductImage(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    product = models.ForeignKey(
        Product,
        on_delete=models.CASCADE,
        related_name="images",
    )
    image = models.ImageField(
        upload_to=product_image_upload_to,
        validators=[validate_image_upload],
    )
    alt_text = models.CharField(max_length=180, blank=True, default="")
    is_primary = models.BooleanField(default=False)
    sort_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "product_images"
        ordering = ["-is_primary", "sort_order", "created_at"]
        indexes = [
            models.Index(fields=["product", "is_primary"]),
        ]

    def __str__(self) -> str:
        return f"Image for {self.product.name}"


class Inventory(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    product = models.OneToOneField(
        Product,
        on_delete=models.CASCADE,
        related_name="inventory",
    )
    stock_quantity = models.PositiveIntegerField(default=0)
    reserved_quantity = models.PositiveIntegerField(default=0)
    low_stock_threshold = models.PositiveIntegerField(default=5)
    is_available = models.BooleanField(default=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "inventory"
        constraints = [
            models.CheckConstraint(
                condition=Q(stock_quantity__gte=0),
                name="inventory_stock_non_negative",
            ),
            models.CheckConstraint(
                condition=Q(reserved_quantity__gte=0),
                name="inventory_reserved_non_negative",
            ),
            models.CheckConstraint(
                condition=Q(reserved_quantity__lte=F("stock_quantity")),
                name="inventory_reserved_lte_stock",
            ),
        ]

    @property
    def available_quantity(self) -> int:
        return max(0, int(self.stock_quantity) - int(self.reserved_quantity))

    @property
    def stock_status(self) -> str:
        if not self.is_available:
            return "UNAVAILABLE"
        avail = self.available_quantity
        if avail <= 0:
            return "OUT_OF_STOCK"
        if avail <= self.low_stock_threshold:
            return "LOW_STOCK"
        return "IN_STOCK"

    def __str__(self) -> str:
        return f"Inventory({self.product.sku}: {self.available_quantity}/{self.stock_quantity})"


class StockMovement(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    inventory = models.ForeignKey(
        Inventory,
        on_delete=models.CASCADE,
        related_name="movements",
    )
    delta = models.IntegerField()
    reason = models.CharField(max_length=24, choices=StockMovementReason.choices)
    reference_order_id = models.CharField(max_length=64, blank=True, default="")
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="stock_movements",
    )
    note = models.CharField(max_length=255, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "stock_movements"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["inventory", "created_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.reason} ({self.delta:+d}) for {self.inventory.product.sku}"
