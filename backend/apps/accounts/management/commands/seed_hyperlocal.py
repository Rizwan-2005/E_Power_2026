"""Idempotent development seed command (never hardcodes passwords in source)."""
import os
from decimal import Decimal
from pathlib import Path

from django.core.files import File
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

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
from apps.catalog.models import Category, CategoryType, Product, ProductImage
from apps.catalog.services import create_product_with_inventory
from apps.finance.models import PlatformSettings
from apps.promotions.models import Coupon, DiscountType
from apps.stores.models import DayOfWeek, Store, StoreOperatingHours

SEED_ASSETS_DIR = Path(__file__).resolve().parent / "seed_assets"


def _attach_image_if_missing(instance, field_name: str, filename: str) -> None:
    if getattr(instance, field_name):
        return
    asset_path = SEED_ASSETS_DIR / filename
    if not asset_path.exists():
        return
    with asset_path.open("rb") as fh:
        getattr(instance, field_name).save(filename, File(fh), save=True)


class Command(BaseCommand):
    help = "Seed idempotent localEpower sample data for local development."

    def add_arguments(self, parser):
        parser.add_argument(
            "--password",
            default=os.environ.get("SEED_DEFAULT_PASSWORD", ""),
            help="Password applied to seeded dev accounts (or set SEED_DEFAULT_PASSWORD env var).",
        )

    def handle(self, *args, **options):
        password = options["password"]
        if not password or len(password) < 8:
            raise CommandError(
                "Provide --password <min 8 chars> or set SEED_DEFAULT_PASSWORD env var."
            )

        PlatformSettings.get_solo()

        # Categories (with local WebP imagery)
        cats = {}
        for idx, (name, ctype, cat_img) in enumerate(
            [
                ("Groceries", CategoryType.BOTH, "groceries.webp"),
                ("Fruits & Vegetables", CategoryType.PRODUCT, "fruits-vegetables.webp"),
                ("Dairy & Bakery", CategoryType.BOTH, "dairy-bakery.webp"),
                ("Household Essentials", CategoryType.PRODUCT, "household-essentials.webp"),
            ]
        ):
            cat, _ = Category.objects.get_or_create(
                name=name,
                defaults={"category_type": ctype, "sort_order": idx},
            )
            _attach_image_if_missing(cat, "image", cat_img)
            cats[name] = cat

        # Admin
        admin, _ = User.objects.get_or_create(
            email="admin@hyperlocal.local",
            defaults={
                "full_name": "Platform Admin",
                "role": UserRole.ADMIN,
                "is_staff": True,
                "is_superuser": True,
                "is_active": True,
            },
        )
        admin.set_password(password)
        admin.save()

        # Approved Vendor + Store
        vendor_user, _ = User.objects.get_or_create(
            email="vendor@hyperlocal.local",
            defaults={
                "full_name": "Meera Nair",
                "phone": "9800000001",
                "role": UserRole.VENDOR,
                "is_active": True,
            },
        )
        vendor_user.set_password(password)
        vendor_user.save()
        vp, _ = VendorProfile.objects.get_or_create(
            user=vendor_user,
            defaults={
                "business_name": "Green Valley Fresh",
                "business_license_no": "FSSAI-DEV-1001",
                "approval_status": ApprovalStatus.APPROVED,
                "approved_by": admin,
                "approved_at": timezone.now(),
            },
        )
        store, created_store = Store.objects.get_or_create(
            slug="green-valley-fresh",
            defaults={
                "vendor": vp,
                "category": cats["Groceries"],
                "name": "Green Valley Fresh",
                "description": "Fresh neighborhood groceries, dairy, and farm produce.",
                "phone": "9800000001",
                "address_line": "100 Feet Road, Indiranagar",
                "city": "Bengaluru",
                "state": "Karnataka",
                "postal_code": "560038",
                "latitude": Decimal("12.971600"),
                "longitude": Decimal("77.641200"),
                "delivery_radius_km": Decimal("8.00"),
                "min_order_amount": Decimal("100.00"),
                "approval_status": ApprovalStatus.APPROVED,
                "approved_by": admin,
                "approved_at": timezone.now(),
                "is_open": True,
            },
        )
        if created_store:
            StoreOperatingHours.objects.bulk_create(
                [StoreOperatingHours(store=store, day_of_week=d.value) for d in DayOfWeek]
            )
        _attach_image_if_missing(store, "banner", "green-valley-fresh.webp")

        # Sample products (each with its own matching WebP photograph)
        sample_products = [
            (
                "Organic Alphonso Mangoes",
                "MNG-1KG",
                "1 kg",
                "320.00",
                "380.00",
                "0.00",
                25,
                "Fruits & Vegetables",
                "alphonso-mangoes.webp",
                "Fresh ripe golden Alphonso mangoes in a woven bamboo basket",
            ),
            (
                "Farm Fresh Whole Milk",
                "MLK-1L",
                "1 L",
                "68.00",
                "72.00",
                "0.00",
                40,
                "Dairy & Bakery",
                "whole-milk.webp",
                "Farm fresh whole milk in a glass bottle with poured glass",
            ),
            (
                "Sourdough Artisan Bread",
                "BRD-400G",
                "400 g",
                "110.00",
                "130.00",
                "5.00",
                15,
                "Dairy & Bakery",
                "sourdough-bread.webp",
                "Freshly baked crusty sourdough bread loaf sliced on a wooden board",
            ),
            (
                "Unpolished Toor Dal",
                "DAL-1KG",
                "1 kg",
                "165.00",
                "190.00",
                "0.00",
                30,
                "Groceries",
                "toor-dal.webp",
                "Unpolished golden yellow toor dal lentils in a ceramic bowl",
            ),
        ]
        for name, sku, unit, price, mrp, tax, stock, cat_name, img_file, alt_text in sample_products:
            product = Product.objects.filter(store=store, sku=sku).first()
            if product is None:
                product = create_product_with_inventory(
                    store=store,
                    validated_data={
                        "category": cats[cat_name],
                        "name": name,
                        "sku": sku,
                        "unit": unit,
                        "price": Decimal(price),
                        "compare_at_price": Decimal(mrp),
                        "tax_rate": Decimal(tax),
                        "is_featured": True,
                    },
                    initial_stock=stock,
                    actor=vendor_user,
                )
            if not product.images.exists():
                asset_path = SEED_ASSETS_DIR / img_file
                if asset_path.exists():
                    with asset_path.open("rb") as fh:
                        pi = ProductImage(
                            product=product,
                            alt_text=alt_text,
                            is_primary=True,
                            sort_order=0,
                        )
                        pi.image.save(img_file, File(fh), save=True)

        # Verified Delivery Partner
        rider_user, _ = User.objects.get_or_create(
            email="rider@hyperlocal.local",
            defaults={
                "full_name": "Kiran Rao",
                "phone": "9800000002",
                "role": UserRole.DELIVERY_PARTNER,
                "is_active": True,
            },
        )
        rider_user.set_password(password)
        rider_user.save()
        DeliveryPartnerProfile.objects.get_or_create(
            user=rider_user,
            defaults={
                "vehicle_type": "SCOOTER",
                "vehicle_number": "KA03EV2026",
                "verification_status": VerificationStatus.VERIFIED,
                "verified_by": admin,
                "verified_at": timezone.now(),
                "is_online": True,
                "is_available": True,
            },
        )

        # Customer + Saved Address
        cust_user, _ = User.objects.get_or_create(
            email="customer@hyperlocal.local",
            defaults={
                "full_name": "Aarav Sharma",
                "phone": "9800000003",
                "role": UserRole.CUSTOMER,
                "is_active": True,
            },
        )
        cust_user.set_password(password)
        cust_user.save()
        CustomerProfile.objects.get_or_create(user=cust_user)
        Address.objects.get_or_create(
            user=cust_user,
            label="Home",
            defaults={
                "recipient_name": "Aarav Sharma",
                "phone": "9800000003",
                "line1": "24, 12th Main Road, HAL 2nd Stage",
                "city": "Bengaluru",
                "state": "Karnataka",
                "postal_code": "560038",
                "latitude": Decimal("12.974200"),
                "longitude": Decimal("77.638800"),
                "is_default": True,
            },
        )

        # Sample Coupon
        Coupon.objects.get_or_create(
            code="WELCOME10",
            defaults={
                "title": "10% off your first localEpower order",
                "discount_type": DiscountType.PERCENT,
                "discount_value": Decimal("10.00"),
                "min_order_amount": Decimal("150.00"),
                "max_discount_amount": Decimal("100.00"),
                "is_active": True,
            },
        )

        self.stdout.write(
            self.style.SUCCESS(
                "Seeded localEpower dev data with WebP images (admin@, vendor@, rider@, customer@hyperlocal.local)."
            )
        )
