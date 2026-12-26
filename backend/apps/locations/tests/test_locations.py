"""Automated tests for Geoapify geocoding, reverse geocoding, routing, caching & security."""
from decimal import Decimal

import pytest
from django.test import override_settings
from django.urls import reverse
from rest_framework.test import APIClient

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
from apps.cart.services import add_item_to_cart
from apps.catalog.services import create_product_with_inventory
from apps.deliveries.services import assign_delivery_partner
from apps.locations import services as loc_services
from apps.orders.models import OrderStatus
from apps.orders.services import create_order_from_cart
from apps.orders.state_machine import transition_order_status
from apps.stores.models import Store

PASSWORD = "Str0ng!Pass#2026"


def _login(email: str) -> APIClient:
    cli = APIClient()
    r = cli.post(reverse("auth-login"), {"email": email, "password": PASSWORD}, format="json")
    assert r.status_code == 200
    cli.credentials(HTTP_AUTHORIZATION=f"Bearer {r.json()['data']['access']}")
    return cli


@pytest.mark.django_db
class TestGeoapifyLocations:
    @override_settings(GEOAPIFY_API_KEY="test-geo-key")
    def test_geocode_reverse_autocomplete_and_caching(self, monkeypatch):
        calls = {"count": 0}

        def fake_get(path, params):
            calls["count"] += 1
            if "reverse" in path:
                return {
                    "results": [
                        {
                            "place_id": "p-rev",
                            "formatted": "100 Feet Rd, Bengaluru",
                            "city": "Bengaluru",
                            "state": "Karnataka",
                            "postcode": "560038",
                            "lat": 12.9716,
                            "lon": 77.6412,
                        }
                    ]
                }
            return {
                "results": [
                    {
                        "place_id": "p-1",
                        "formatted": "Indiranagar, Bengaluru",
                        "city": "Bengaluru",
                        "state": "Karnataka",
                        "postcode": "560038",
                        "lat": 12.9716,
                        "lon": 77.6412,
                    }
                ]
            }

        monkeypatch.setattr(loc_services, "_geoapify_get", fake_get)
        anon = APIClient()

        # Geocode + cached repeat
        r1 = anon.get(f"{reverse('location-geocode')}?text=Indiranagar")
        r2 = anon.get(f"{reverse('location-geocode')}?text=indiranagar")
        assert r1.status_code == 200
        assert r2.status_code == 200
        assert r1.json()["data"]["items"][0]["lat"] == 12.9716
        assert calls["count"] == 1  # second call served from cache

        # Reverse geocode + invalid coords
        rev = anon.get(f"{reverse('location-reverse-geocode')}?lat=12.9716&lon=77.6412")
        assert rev.status_code == 200
        assert rev.json()["data"]["location"]["city"] == "Bengaluru"
        assert anon.get(f"{reverse('location-reverse-geocode')}?lat=999&lon=77.6").status_code == 400

        # Autocomplete under 3 chars returns empty without hitting provider
        short = anon.get(f"{reverse('location-autocomplete')}?text=in")
        assert short.status_code == 200
        assert short.json()["data"]["items"] == []

    @override_settings(GEOAPIFY_API_KEY="")
    def test_missing_api_key_returns_503(self):
        anon = APIClient()
        resp = anon.get(f"{reverse('location-geocode')}?text=Bengaluru")
        assert resp.status_code == 503
        assert resp.json()["success"] is False

    @override_settings(GEOAPIFY_API_KEY="test-geo-key")
    def test_rate_limit_and_route_authorization_and_location_post(self, monkeypatch):
        c_u = User.objects.create_user(email="lc@test.local", password=PASSWORD, full_name="Cust", role=UserRole.CUSTOMER)
        cp = CustomerProfile.objects.create(user=c_u)
        other_u = User.objects.create_user(email="lo@test.local", password=PASSWORD, full_name="Other", role=UserRole.CUSTOMER)
        CustomerProfile.objects.create(user=other_u)
        addr = Address.objects.create(
            user=c_u, label="Home", recipient_name="Cust", phone="9999999999",
            line1="12 Main Rd", city="Bengaluru", state="KA", postal_code="560038",
            latitude="12.978000", longitude="77.640000", is_default=True,
        )
        v_u = User.objects.create_user(email="lv@test.local", password=PASSWORD, full_name="Vend", role=UserRole.VENDOR)
        vp = VendorProfile.objects.create(user=v_u, business_name="Loc Mart", approval_status=ApprovalStatus.APPROVED)
        store = Store.objects.create(
            vendor=vp, name="Loc Store", address_line="MG Road", city="Bengaluru", state="KA",
            postal_code="560001", latitude="12.971600", longitude="77.594600",
            approval_status=ApprovalStatus.APPROVED, is_open=True,
        )
        prod = create_product_with_inventory(
            store=store,
            validated_data={"name": "Tea", "sku": "T-LOC", "price": Decimal("50.00"), "unit": "1"},
            initial_stock=10, actor=v_u,
        )
        r_u = User.objects.create_user(email="lr@test.local", password=PASSWORD, full_name="Rider", role=UserRole.DELIVERY_PARTNER)
        dp = DeliveryPartnerProfile.objects.create(
            user=r_u, vehicle_type="BIKE", verification_status=VerificationStatus.VERIFIED,
            is_online=True, is_available=True, location_consent=True,
        )
        adm = User.objects.create_superuser(email="la@test.local", password=PASSWORD, full_name="Admin")
        add_item_to_cart(customer_profile=cp, product_id=prod.id, quantity=1)
        order, _ = create_order_from_cart(customer=cp, address_id=addr.id, payment_method="COD")
        transition_order_status(order=order, to_status=OrderStatus.ACCEPTED, actor=v_u)
        transition_order_status(order=order, to_status=OrderStatus.PACKED, actor=v_u)
        delivery = assign_delivery_partner(order=order, actor=adm, partner=dp)

        def fake_route(path, params):
            assert path == "/routing"
            return {
                "type": "FeatureCollection",
                "features": [
                    {
                        "type": "Feature",
                        "properties": {"distance": 4200, "time": 720},
                        "geometry": {
                            "type": "LineString",
                            "coordinates": [[77.5946, 12.9716], [77.6400, 12.9780]],
                        },
                    }
                ],
            }

        monkeypatch.setattr(loc_services, "_geoapify_get", fake_route)

        # Unauthorized customer blocked from route
        other_cli = _login("lo@test.local")
        assert other_cli.get(reverse("delivery-route", args=[delivery.id])).status_code == 403
        assert other_cli.get(reverse("order-route", args=[order.id])).status_code == 403

        # Authorized customer receives converted Leaflet [lat, lon] coords
        cust_cli = _login("lc@test.local")
        route_resp = cust_cli.get(reverse("delivery-route", args=[delivery.id]))
        assert route_resp.status_code == 200
        route = route_resp.json()["data"]["route"]
        assert route["distance_km"] == 4.2
        assert route["duration_minutes"] == 12.0
        assert route["coordinates"][0] == [12.9716, 77.5946]

        # Rider posts location via POST /api/v1/deliveries/{id}/location/
        rider_cli = _login("lr@test.local")
        ping = rider_cli.post(
            reverse("delivery-location-by-id", args=[delivery.id]),
            {"latitude": "12.975000", "longitude": "77.610000"},
            format="json",
        )
        assert ping.status_code == 200
        assert ping.json()["data"]["deliveries_updated"] == 1

        # Admin credit usage endpoint protected
        assert cust_cli.get(reverse("admin-location-usage")).status_code == 403
        assert _login("la@test.local").get(reverse("admin-location-usage")).status_code == 200

        # Geoapify 429 handled cleanly
        def fake_429(path, params):
            raise loc_services.GeoapifyError("Rate limit hit", status_code=429)

        monkeypatch.setattr(loc_services, "_geoapify_get", fake_429)
        assert cust_cli.get(f"{reverse('location-geocode')}?text=UniqueAddress123").status_code == 429
