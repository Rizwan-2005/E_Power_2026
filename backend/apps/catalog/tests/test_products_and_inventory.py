"""Automated tests for Phase 4 Products, Images, Inventory & cross-vendor isolation."""
from io import BytesIO

import pytest
from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import reverse
from PIL import Image
from rest_framework.test import APIClient

from apps.accounts.models import ApprovalStatus, User, UserRole, VendorProfile
from apps.catalog.models import Category, CategoryType, Product, StockMovement
from apps.catalog.services import assert_product_orderable
from apps.stores.models import Store

PASSWORD = "Str0ng!Pass#2026"


def _login(email: str) -> APIClient:
    client = APIClient()
    resp = client.post(reverse("auth-login"), {"email": email, "password": PASSWORD}, format="json")
    assert resp.status_code == 200
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {resp.json()['data']['access']}")
    return client


def _make_vendor_with_store(email: str, name: str, store_status=ApprovalStatus.APPROVED):
    user = User.objects.create_user(email=email, password=PASSWORD, full_name=name, role=UserRole.VENDOR)
    vp = VendorProfile.objects.create(user=user, business_name=name, approval_status=ApprovalStatus.APPROVED)
    store = Store.objects.create(
        vendor=vp,
        name=f"{name} Store",
        address_line="1 Main Rd",
        city="Bengaluru",
        state="KA",
        postal_code="560001",
        latitude="12.971600",
        longitude="77.594600",
        approval_status=store_status,
    )
    return user, store


def _png_bytes(name="item.png"):
    buf = BytesIO()
    Image.new("RGB", (64, 64), color=(15, 81, 50)).save(buf, format="PNG")
    return SimpleUploadedFile(name, buf.getvalue(), content_type="image/png")


@pytest.mark.django_db
class TestProductsAndInventory:
    def test_product_crud_image_upload_and_public_filtering(self):
        cat = Category.objects.create(name="Fruits", category_type=CategoryType.PRODUCT)
        _, store = _make_vendor_with_store("pv1@test.local", "Orchard")
        v_cli = _login("pv1@test.local")

        create_resp = v_cli.post(
            reverse("vendor-products-list"),
            {
                "store": str(store.id),
                "category": str(cat.id),
                "name": "Organic Apples",
                "sku": "APP-500",
                "unit": "500g",
                "price": "120.00",
                "compare_at_price": "150.00",
                "tax_rate": "5.00",
                "initial_stock": 20,
                "low_stock_threshold": 5,
            },
            format="json",
        )
        assert create_resp.status_code == 201
        product = create_resp.json()["data"]["product"]
        pid = product["id"]
        assert product["inventory"]["stock_quantity"] == 20
        assert product["inventory"]["stock_status"] == "IN_STOCK"
        assert product["is_orderable"] is True
        assert StockMovement.objects.filter(inventory__product_id=pid).count() == 1

        # Upload invalid file rejected; valid PNG accepted
        bad = SimpleUploadedFile("bad.txt", b"hello", content_type="text/plain")
        assert (
            v_cli.post(reverse("vendor-product-images", args=[pid]), {"image": bad}, format="multipart").status_code
            == 400
        )
        ok_img = v_cli.post(
            reverse("vendor-product-images", args=[pid]),
            {"image": _png_bytes(), "alt_text": "Red apples", "is_primary": "true"},
            format="multipart",
        )
        assert ok_img.status_code == 201

        # Public listing & suggestions
        anon = APIClient()
        pub = anon.get(f"{reverse('public-products-list')}?category=fruits&in_stock=true")
        assert pub.status_code == 200
        assert len(pub.json()["data"]["items"]) == 1
        assert pub.json()["data"]["items"][0]["primary_image"] is not None

        sugg = anon.get(f"{reverse('public-products-suggestions')}?q=app")
        assert sugg.status_code == 200
        assert len(sugg.json()["data"]["items"]) == 1

        # Pending store products hidden from public
        _, pending_store = _make_vendor_with_store("pv2@test.local", "PendingShop", ApprovalStatus.PENDING)
        v2_cli = _login("pv2@test.local")
        p2 = v2_cli.post(
            reverse("vendor-products-list"),
            {
                "store": str(pending_store.id),
                "name": "Hidden Item",
                "sku": "HID-1",
                "price": "50.00",
                "initial_stock": 10,
            },
            format="json",
        )
        assert p2.status_code == 201
        assert anon.get(reverse("public-product-detail", args=[p2.json()["data"]["product"]["id"]])).status_code == 404

    def test_negative_inventory_and_unavailable_ordering_blocked(self):
        _, store = _make_vendor_with_store("inv@test.local", "StockStore")
        v_cli = _login("inv@test.local")
        resp = v_cli.post(
            reverse("vendor-products-list"),
            {
                "store": str(store.id),
                "name": "Fresh Milk",
                "sku": "MLK-1L",
                "price": "60.00",
                "initial_stock": 4,
                "low_stock_threshold": 5,
            },
            format="json",
        )
        assert resp.status_code == 201
        pid = resp.json()["data"]["product"]["id"]
        assert resp.json()["data"]["product"]["inventory"]["stock_status"] == "LOW_STOCK"

        # Dropping below 0 rejected
        neg = v_cli.patch(
            reverse("vendor-inventory-adjust", args=[pid]),
            {"delta": -5, "reason": "ADJUSTMENT", "note": "Spoilage"},
            format="json",
        )
        assert neg.status_code == 400

        # Valid adjustment to 0 -> OUT_OF_STOCK & not orderable
        zero = v_cli.patch(
            reverse("vendor-inventory-adjust", args=[pid]),
            {"delta": -4, "reason": "ADJUSTMENT", "note": "Sold offline"},
            format="json",
        )
        assert zero.status_code == 200
        assert zero.json()["data"]["inventory"]["stock_status"] == "OUT_OF_STOCK"

        product = Product.objects.select_related("inventory").get(pk=pid)
        with pytest.raises(ValidationError):
            assert_product_orderable(product, 1)

        # Restock + mark unavailable -> still not orderable
        restock = v_cli.patch(
            reverse("vendor-inventory-adjust", args=[pid]),
            {"delta": 10, "reason": "RESTOCK", "is_available": False},
            format="json",
        )
        assert restock.status_code == 200
        product.refresh_from_db()
        with pytest.raises(ValidationError):
            assert_product_orderable(product, 1)

    def test_cross_vendor_product_and_inventory_isolation(self):
        _, store_a = _make_vendor_with_store("isoa@test.local", "VendorA")
        _make_vendor_with_store("isob@test.local", "VendorB")
        cli_a = _login("isoa@test.local")
        cli_b = _login("isob@test.local")

        prod_a = cli_a.post(
            reverse("vendor-products-list"),
            {"store": str(store_a.id), "name": "Item A", "sku": "SKU-A", "price": "99.00", "initial_stock": 5},
            format="json",
        ).json()["data"]["product"]

        # Vendor B cannot create product inside Vendor A's store
        assert (
            cli_b.post(
                reverse("vendor-products-list"),
                {"store": str(store_a.id), "name": "Injected", "sku": "INJ-1", "price": "10.00"},
                format="json",
            ).status_code
            == 400
        )
        # Vendor B cannot read/edit/delete/adjust Vendor A's product or inventory
        assert cli_b.get(reverse("vendor-product-detail", args=[prod_a["id"]])).status_code == 404
        assert (
            cli_b.patch(
                reverse("vendor-product-detail", args=[prod_a["id"]]),
                {"price": "1.00"},
                format="json",
            ).status_code
            == 404
        )
        assert cli_b.delete(reverse("vendor-product-detail", args=[prod_a["id"]])).status_code == 404
        assert (
            cli_b.patch(
                reverse("vendor-inventory-adjust", args=[prod_a["id"]]),
                {"delta": 50, "reason": "RESTOCK"},
                format="json",
            ).status_code
            == 404
        )
