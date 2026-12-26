"""Comprehensive automated tests for Phase 2 Auth, JWT cookies, RBAC, and approvals."""
from io import StringIO

import pytest
from django.contrib.auth.tokens import default_token_generator
from django.core import mail
from django.core.management import call_command
from django.urls import reverse
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from rest_framework.test import APIClient

from apps.accounts.models import (
    ApprovalStatus,
    User,
    UserRole,
    VerificationStatus,
)
from apps.audit.models import AuditLog

STRONG_PASSWORD = "Str0ng!Pass#2026"


@pytest.fixture
def api_client():
    return APIClient()


@pytest.fixture
def make_user(db):
    def _create(role=UserRole.CUSTOMER, email="user@test.local", password=STRONG_PASSWORD, **kwargs):
        if role == UserRole.ADMIN:
            return User.objects.create_superuser(
                email=email, password=password, full_name=kwargs.get("full_name", "Admin User")
            )
        user = User.objects.create_user(
            email=email,
            password=password,
            full_name=kwargs.get("full_name", "Test User"),
            role=role,
            is_active=kwargs.get("is_active", True),
        )
        if role == UserRole.CUSTOMER:
            from apps.accounts.models import CustomerProfile

            CustomerProfile.objects.create(user=user)
        elif role == UserRole.VENDOR:
            from apps.accounts.models import VendorProfile

            VendorProfile.objects.create(
                user=user,
                business_name=kwargs.get("business_name", "Green Grocer"),
                approval_status=kwargs.get("approval_status", ApprovalStatus.PENDING),
            )
        elif role == UserRole.DELIVERY_PARTNER:
            from apps.accounts.models import DeliveryPartnerProfile

            DeliveryPartnerProfile.objects.create(
                user=user,
                vehicle_type=kwargs.get("vehicle_type", "BIKE"),
                verification_status=kwargs.get("verification_status", VerificationStatus.PENDING),
            )
        return user

    return _create


def _login_client(email: str, password: str = STRONG_PASSWORD) -> tuple[APIClient, dict]:
    client = APIClient()
    response = client.post(
        reverse("auth-login"),
        {"email": email, "password": password},
        format="json",
    )
    assert response.status_code == 200, response.content
    data = response.json()["data"]
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {data['access']}")
    return client, data


@pytest.mark.django_db
class TestRegistrationAndLogin:
    def test_customer_registration_and_duplicate_blocked(self, api_client):
        payload = {
            "email": "alice@example.com",
            "full_name": "Alice Customer",
            "phone": "9876543210",
            "password": STRONG_PASSWORD,
            "confirm_password": STRONG_PASSWORD,
        }
        resp = api_client.post(reverse("auth-register-customer"), payload, format="json")
        assert resp.status_code == 201
        user_data = resp.json()["data"]["user"]
        assert user_data["role"] == UserRole.CUSTOMER
        assert user_data["email"] == "alice@example.com"
        assert "password" not in user_data

        dup = api_client.post(reverse("auth-register-customer"), payload, format="json")
        assert dup.status_code == 400
        assert dup.json()["success"] is False

    def test_vendor_registration_starts_pending(self, api_client):
        payload = {
            "email": "vendor1@example.com",
            "full_name": "Ravi Store",
            "business_name": "Ravi Fresh Mart",
            "business_license_no": "LIC-901",
            "password": STRONG_PASSWORD,
            "confirm_password": STRONG_PASSWORD,
        }
        resp = api_client.post(reverse("auth-register-vendor"), payload, format="json")
        assert resp.status_code == 201
        vendor_data = resp.json()["data"]["user"]
        assert vendor_data["role"] == UserRole.VENDOR
        assert vendor_data["vendor_profile"]["approval_status"] == ApprovalStatus.PENDING

    def test_delivery_partner_registration_starts_pending(self, api_client):
        payload = {
            "email": "rider1@example.com",
            "full_name": "Kiran Rider",
            "vehicle_type": "SCOOTER",
            "vehicle_number": "KA01AB1234",
            "license_number": "DL-2026-99",
            "password": STRONG_PASSWORD,
            "confirm_password": STRONG_PASSWORD,
        }
        resp = api_client.post(reverse("auth-register-delivery"), payload, format="json")
        assert resp.status_code == 201
        rider_data = resp.json()["data"]["user"]
        assert rider_data["role"] == UserRole.DELIVERY_PARTNER
        assert rider_data["delivery_profile"]["verification_status"] == VerificationStatus.PENDING

    def test_weak_password_and_mismatch_rejected(self, api_client):
        resp = api_client.post(
            reverse("auth-register-customer"),
            {
                "email": "weak@example.com",
                "full_name": "Weak Pass",
                "password": "password",
                "confirm_password": "password1",
            },
            format="json",
        )
        assert resp.status_code == 400
        assert resp.json()["success"] is False

    def test_deactivated_user_cannot_login(self, make_user, api_client):
        make_user(email="inactive@example.com", is_active=False)
        resp = api_client.post(
            reverse("auth-login"),
            {"email": "inactive@example.com", "password": STRONG_PASSWORD},
            format="json",
        )
        assert resp.status_code == 403


@pytest.mark.django_db
class TestJWTAndPasswordFlows:
    def test_login_sets_httponly_refresh_cookie_refresh_rotates_and_logout_blacklists(self, make_user):
        make_user(email="jwt@example.com")
        client, data = _login_client("jwt@example.com")
        assert "refresh" not in data
        assert "hyperlocal_refresh" in client.cookies
        old_cookie_val = client.cookies["hyperlocal_refresh"].value
        assert client.cookies["hyperlocal_refresh"]["httponly"] is True

        refresh_resp = client.post(reverse("auth-token-refresh"))
        assert refresh_resp.status_code == 200
        assert refresh_resp.json()["data"]["access"]
        new_cookie_val = refresh_resp.cookies["hyperlocal_refresh"].value
        assert new_cookie_val != old_cookie_val

        # Replaying rotated token fails
        replay_client = APIClient()
        replay_client.cookies["hyperlocal_refresh"] = old_cookie_val
        replay_resp = replay_client.post(reverse("auth-token-refresh"))
        assert replay_resp.status_code == 401

        # Logout blacklists current cookie token
        client.cookies["hyperlocal_refresh"] = new_cookie_val
        logout_resp = client.post(reverse("auth-logout"))
        assert logout_resp.status_code == 200
        after_logout = APIClient()
        after_logout.cookies["hyperlocal_refresh"] = new_cookie_val
        assert after_logout.post(reverse("auth-token-refresh")).status_code == 401

    def test_me_patch_prevents_privilege_escalation(self, make_user):
        user = make_user(email="cust@example.com", role=UserRole.CUSTOMER)
        client, _ = _login_client("cust@example.com")
        resp = client.patch(
            reverse("auth-me"),
            {"full_name": "Updated Name", "role": "ADMIN", "is_staff": True, "is_active": False},
            format="json",
        )
        assert resp.status_code == 200
        user.refresh_from_db()
        assert user.full_name == "Updated Name"
        assert user.role == UserRole.CUSTOMER
        assert user.is_staff is False
        assert user.is_active is True

    def test_password_reset_flow_and_non_enumeration(self, make_user, api_client):
        user = make_user(email="resetme@example.com")
        unknown_resp = api_client.post(
            reverse("auth-password-reset"), {"email": "nobody@example.com"}, format="json"
        )
        assert unknown_resp.status_code == 200
        assert len(mail.outbox) == 0

        known_resp = api_client.post(
            reverse("auth-password-reset"), {"email": "resetme@example.com"}, format="json"
        )
        assert known_resp.status_code == 200
        assert len(mail.outbox) == 1

        uid = urlsafe_base64_encode(force_bytes(user.pk))
        token = default_token_generator.make_token(user)

        bad_resp = api_client.post(
            reverse("auth-password-reset-confirm"),
            {
                "uid": uid,
                "token": "invalid-token",
                "new_password": "New!Strong#Pass99",
                "confirm_password": "New!Strong#Pass99",
            },
            format="json",
        )
        assert bad_resp.status_code == 400

        ok_resp = api_client.post(
            reverse("auth-password-reset-confirm"),
            {
                "uid": uid,
                "token": token,
                "new_password": "New!Strong#Pass99",
                "confirm_password": "New!Strong#Pass99",
            },
            format="json",
        )
        assert ok_resp.status_code == 200
        _login_client("resetme@example.com", "New!Strong#Pass99")


@pytest.mark.django_db
class TestRolePermissionsAndAdminApprovals:
    def test_unauthenticated_requests_denied(self, api_client):
        for name in ("portal-customer", "portal-vendor", "portal-delivery", "portal-admin", "admin-vendors-list"):
            assert api_client.get(reverse(name)).status_code == 401

    def test_rbac_isolation_across_all_roles(self, make_user):
        make_user(email="c@test.local", role=UserRole.CUSTOMER)
        make_user(email="vp@test.local", role=UserRole.VENDOR, approval_status=ApprovalStatus.PENDING)
        make_user(email="va@test.local", role=UserRole.VENDOR, approval_status=ApprovalStatus.APPROVED)
        make_user(email="rp@test.local", role=UserRole.DELIVERY_PARTNER, verification_status=VerificationStatus.PENDING)
        make_user(email="rv@test.local", role=UserRole.DELIVERY_PARTNER, verification_status=VerificationStatus.VERIFIED)
        make_user(email="adm@test.local", role=UserRole.ADMIN)

        c_cli, _ = _login_client("c@test.local")
        vp_cli, _ = _login_client("vp@test.local")
        va_cli, _ = _login_client("va@test.local")
        rp_cli, _ = _login_client("rp@test.local")
        rv_cli, _ = _login_client("rv@test.local")
        adm_cli, _ = _login_client("adm@test.local")

        # Customer
        assert c_cli.get(reverse("portal-customer")).status_code == 200
        assert c_cli.get(reverse("portal-vendor")).status_code == 403
        assert c_cli.get(reverse("portal-delivery")).status_code == 403
        assert c_cli.get(reverse("portal-admin")).status_code == 403
        assert c_cli.get(reverse("admin-vendors-list")).status_code == 403

        # Pending vendor blocked; approved vendor allowed ONLY vendor portal
        assert vp_cli.get(reverse("portal-vendor")).status_code == 403
        assert va_cli.get(reverse("portal-vendor")).status_code == 200
        assert va_cli.get(reverse("portal-customer")).status_code == 403
        assert va_cli.get(reverse("portal-admin")).status_code == 403

        # Pending rider blocked; verified rider allowed ONLY delivery portal
        assert rp_cli.get(reverse("portal-delivery")).status_code == 403
        assert rv_cli.get(reverse("portal-delivery")).status_code == 200
        assert rv_cli.get(reverse("portal-vendor")).status_code == 403
        assert rv_cli.get(reverse("portal-admin")).status_code == 403

        # Admin allowed admin portal & management APIs
        assert adm_cli.get(reverse("portal-admin")).status_code == 200
        assert adm_cli.get(reverse("admin-vendors-list")).status_code == 200
        assert adm_cli.get(reverse("admin-audit-logs")).status_code == 200

    def test_admin_vendor_approve_and_suspend_workflow(self, make_user):
        make_user(email="adm2@test.local", role=UserRole.ADMIN)
        vendor = make_user(email="vflow@test.local", role=UserRole.VENDOR, approval_status=ApprovalStatus.PENDING)
        adm_cli, _ = _login_client("adm2@test.local")
        v_cli, _ = _login_client("vflow@test.local")

        assert v_cli.get(reverse("portal-vendor")).status_code == 403

        # Approve
        pid = vendor.vendor_profile.id
        approve_resp = adm_cli.post(reverse("admin-vendors-approve", args=[pid]))
        assert approve_resp.status_code == 200
        assert v_cli.get(reverse("portal-vendor")).status_code == 200

        # Suspend requires reason
        bad_suspend = adm_cli.post(reverse("admin-vendors-suspend", args=[pid]), {}, format="json")
        assert bad_suspend.status_code == 400

        ok_suspend = adm_cli.post(
            reverse("admin-vendors-suspend", args=[pid]),
            {"reason": "License expired pending renewal."},
            format="json",
        )
        assert ok_suspend.status_code == 200
        assert v_cli.get(reverse("portal-vendor")).status_code == 403
        assert AuditLog.objects.filter(entity_id=str(pid), action="VENDOR_APPROVED").exists()
        assert AuditLog.objects.filter(entity_id=str(pid), action="VENDOR_SUSPENDED").exists()

    def test_admin_delivery_verify_and_cannot_deactivate_self(self, make_user):
        admin = make_user(email="adm3@test.local", role=UserRole.ADMIN)
        rider = make_user(email="rflow@test.local", role=UserRole.DELIVERY_PARTNER)
        adm_cli, _ = _login_client("adm3@test.local")
        r_cli, _ = _login_client("rflow@test.local")

        assert r_cli.get(reverse("portal-delivery")).status_code == 403
        pid = rider.delivery_profile.id
        assert adm_cli.post(reverse("admin-delivery-verify", args=[pid])).status_code == 200
        assert r_cli.get(reverse("portal-delivery")).status_code == 200

        self_deact = adm_cli.patch(
            reverse("admin-users-status", args=[admin.id]),
            {"is_active": False},
            format="json",
        )
        assert self_deact.status_code == 400

    def test_create_platform_admin_command(self):
        out = StringIO()
        call_command(
            "create_platform_admin",
            "--email",
            "boss@hyperlocal.local",
            "--password",
            STRONG_PASSWORD,
            stdout=out,
        )
        assert "Created platform admin" in out.getvalue()
        admin = User.objects.get(email="boss@hyperlocal.local")
        assert admin.role == UserRole.ADMIN
        assert admin.is_superuser is True
