"""Tests for Phase 1 health check, API envelope, and OpenAPI docs."""
import pytest
from django.urls import reverse
from rest_framework.test import APIClient


@pytest.mark.django_db
class TestSystemEndpoints:
    def setup_method(self):
        self.client = APIClient()

    def test_health_check_envelope_and_db_ok(self):
        response = self.client.get(reverse("health-check"))
        assert response.status_code == 200
        body = response.json()
        assert body["success"] is True
        assert body["data"]["service"] == "hyperlocal-api"
        assert body["data"]["checks"]["database"]["status"] == "ok"
        assert body["data"]["status"] in {"healthy", "degraded"}

    def test_api_v1_root(self):
        response = self.client.get(reverse("api-v1-root"))
        assert response.status_code == 200
        body = response.json()
        assert body["success"] is True
        assert body["data"]["version"] == "v1"
        assert body["data"]["links"]["docs"] == "/api/docs/"

    def test_openapi_schema_and_swagger_docs(self):
        schema_response = self.client.get(reverse("schema"))
        assert schema_response.status_code == 200
        docs_response = self.client.get(reverse("swagger-ui"))
        assert docs_response.status_code == 200

    def test_health_check_503_when_db_fails(self, monkeypatch):
        from common import views as common_views

        monkeypatch.setattr(
            common_views,
            "_check_database",
            lambda: {"status": "error", "engine": "mysql"},
        )
        response = self.client.get(reverse("health-check"))
        assert response.status_code == 503
        body = response.json()
        assert body["data"]["status"] == "unhealthy"
        assert body["data"]["checks"]["database"]["status"] == "error"
