"""Automated tests for Phase 3 Store registration, approval, hours, isolation & discovery."""
from io import BytesIO

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import reverse
from PIL import Image
from rest_framework.test import APIClient

from apps.accounts.models import ApprovalStatus, User, UserRole, VendorProfile
from apps.audit.models import AuditLog
from apps.catalog.models import Category, CategoryType
from apps.stores.models import Store

PASSWORD = "Str0ng!Pass#2026"


def _login(email: str) -> APIClient:
    client = APIClient()
    resp = client.post(reverse("auth-login"), {"email": email, "password": PASSWORD}, format="json")
    assert resp.status_code == 200
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {resp.json()['data']['access']}")
    return client


def _make_vendor(email: str, business: str, approval=ApprovalStatus.APPROVED) -> User:
    user = User.objects.create_user(
        email=email, password=PASSWORD, full_name=business, role=UserRole.VENDOR
    )
    VendorProfile.objects.create(user=user, business_name=business, approval_status=approval)
    return user


def _make_admin(email: str = "admin@stores.local") -> User:
    return User.objects.create_superuser(email=email, password=PASSWORD, full_name="Admin")


def _png_file(name="logo.png"):
    buf = BytesIO()
    Image.new("RGB", (40, 40), color=(15, 81, 50)).save(buf, format="PNG")
    return SimpleUploadedFile(name, buf.getvalue(), content_type="image/png")


@pytest.mark.django_db
class TestVendorAndStoreWorkflow:
    def test_store_registration_starts_pending_and_hidden_from_customers(self):
        cat = Category.objects.create(name="Groceries", category_type=CategoryType.STORE)
        _make_vendor("v1@test.local", "Green Mart", ApprovalStatus.APPROVED)
        _make_admin()

        v_cli = _login("v1@test.local")
        payload = {
            "name": "Green Mart Indiranagar",
            "category": str(cat.id),
            "address_line": "100 Feet Road",
            "city": "Bengaluru",
            "state": "Karnataka",
            "postal_code": "560038",
            "latitude": "12.971600",
            "longitude": "77.641200",
            "delivery_radius_km": "6.00",
            "approval_status": "APPROVED",  # Attempted privilege escalation
        }
        create_resp = v_cli.post(reverse("vendor-stores-list"), payload, format="json")
        assert create_resp.status_code == 201
        store = create_resp.json()["data"]["store"]
        assert store["approval_status"] == ApprovalStatus.PENDING
        assert len(store["operating_hours"]) == 7

        # Public cannot see pending store
        anon = APIClient()
        list_resp = anon.get(reverse("public-stores-nearby"))
        assert list_resp.status_code == 200
        assert len(list_resp.json()["data"]["items"]) == 0
        assert anon.get(reverse("public-store-detail", args=[store["slug"]])).status_code == 404

        # Vendor cannot force-open pending store
        assert (
            v_cli.patch(
                reverse("vendor-store-status", args=[store["id"]]),
                {"is_open": True},
                format="json",
            ).status_code
            == 400
        )

        # Admin approves store -> now visible to customers
        adm_cli = _login("admin@stores.local")
        assert adm_cli.post(reverse("admin-stores-approve", args=[store["id"]])).status_code == 200
        assert len(anon.get(reverse("public-stores-nearby")).json()["data"]["items"]) == 1
        assert anon.get(reverse("public-store-detail", args=[store["slug"]])).status_code == 200
        assert AuditLog.objects.filter(action="STORE_APPROVED", entity_id=store["id"]).exists()

        # Admin suspends store -> immediately hidden again & forced closed
        bad_susp = adm_cli.post(reverse("admin-stores-suspend", args=[store["id"]]), {}, format="json")
        assert bad_susp.status_code == 400
        assert (
            adm_cli.post(
                reverse("admin-stores-suspend", args=[store["id"]]),
                {"reason": "Health inspection hold."},
                format="json",
            ).status_code
            == 200
        )
        assert len(anon.get(reverse("public-stores-nearby")).json()["data"]["items"]) == 0
        assert Store.objects.get(pk=store["id"]).is_open is False

    def test_cross_vendor_isolation_enforced(self):
        v1 = _make_vendor("va@test.local", "Store A")
        _make_vendor("vb@test.local", "Store B")
        store_a = Store.objects.create(
            vendor=v1.vendor_profile,
            name="Alpha Shop",
            address_line="1 Main St",
            city="Bengaluru",
            state="KA",
            postal_code="560001",
            latitude="12.971600",
            longitude="77.594600",
            approval_status=ApprovalStatus.APPROVED,
        )
        b_cli = _login("vb@test.local")
        assert b_cli.get(reverse("vendor-store-detail", args=[store_a.id])).status_code == 404
        assert (
            b_cli.patch(
                reverse("vendor-store-detail", args=[store_a.id]),
                {"name": "Hijacked"},
                format="json",
            ).status_code
            == 404
        )
        assert (
            b_cli.patch(
                reverse("vendor-store-status", args=[store_a.id]),
                {"is_open": False},
                format="json",
            ).status_code
            == 404
        )
        assert b_cli.delete(reverse("vendor-store-detail", args=[store_a.id])).status_code == 404

    def test_nearby_haversine_filtering_and_hours_validation(self):
        v = _make_vendor("geo@test.local", "Geo Vendor")
        near = Store.objects.create(
            vendor=v.vendor_profile,
            name="Near Store",
            address_line="MG Road",
            city="Bengaluru",
            state="KA",
            postal_code="560001",
            latitude="12.975600",
            longitude="77.606600",
            delivery_radius_km="5.00",
            approval_status=ApprovalStatus.APPROVED,
        )
        Store.objects.create(
            vendor=v.vendor_profile,
            name="Far Store",
            address_line="Airport Road",
            city="Bengaluru",
            state="KA",
            postal_code="560300",
            latitude="13.198600",
            longitude="77.706600",
            delivery_radius_km="5.00",
            approval_status=ApprovalStatus.APPROVED,
        )
        anon = APIClient()
        resp = anon.get(f"{reverse('public-stores-nearby')}?lat=12.9716&lng=77.5946&radius_km=5")
        assert resp.status_code == 200
        items = resp.json()["data"]["items"]
        assert len(items) == 1
        assert items[0]["name"] == "Near Store"
        assert items[0]["distance_km"] < 2.0

        # Invalid operating hours rejected
        v_cli = _login("geo@test.local")
        bad_hours = v_cli.put(
            reverse("vendor-store-hours", args=[near.id]),
            {
                "hours": [
                    {
                        "day_of_week": 0,
                        "open_time": "20:00",
                        "close_time": "09:00",
                        "is_closed": False,
                    }
                ]
            },
            format="json",
        )
        assert bad_hours.status_code == 400

        ok_hours = v_cli.put(
            reverse("vendor-store-hours", args=[near.id]),
            {
                "hours": [
                    {
                        "day_of_week": 0,
                        "open_time": "09:00",
                        "close_time": "21:00",
                        "is_closed": False,
                    }
                ]
            },
            format="json",
        )
        assert ok_hours.status_code == 200

    def test_store_logo_upload_validation(self):
        _make_vendor("img@test.local", "Img Mart")
        v_cli = _login("img@test.local")
        bad_file = SimpleUploadedFile("evil.exe", b"not-an-image", content_type="application/octet-stream")
        bad_resp = v_cli.post(
            reverse("vendor-stores-list"),
            {
                "name": "Bad Logo Store",
                "address_line": "1 St",
                "city": "BLR",
                "state": "KA",
                "postal_code": "560001",
                "latitude": "12.971600",
                "longitude": "77.594600",
                "logo": bad_file,
            },
            format="multipart",
        )
        assert bad_resp.status_code == 400

        ok_resp = v_cli.post(
            reverse("vendor-stores-list"),
            {
                "name": "Good Logo Store",
                "address_line": "1 St",
                "city": "BLR",
                "state": "KA",
                "postal_code": "560001",
                "latitude": "12.971600",
                "longitude": "77.594600",
                "logo": _png_file(),
            },
            format="multipart",
        )
        assert ok_resp.status_code == 201
