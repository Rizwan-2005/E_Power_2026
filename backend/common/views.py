"""System health-check and API v1 root discovery views."""
import logging
from datetime import datetime, timezone

import redis
from django.conf import settings
from django.db import connection
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny

from common.responses import success_response

logger = logging.getLogger(__name__)


def _check_database() -> dict:
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
        return {"status": "ok", "engine": settings.DB_ENGINE}
    except Exception as exc:  # noqa: BLE001
        logger.error("Health check database failure: %s", exc.__class__.__name__)
        return {"status": "error", "engine": settings.DB_ENGINE}


def _check_redis() -> dict:
    if settings.USE_IN_MEMORY_CHANNELS:
        return {"status": "in_memory_mode"}
    try:
        client = redis.from_url(settings.REDIS_URL, socket_connect_timeout=1, socket_timeout=1)
        client.ping()
        return {"status": "ok"}
    except Exception as exc:  # noqa: BLE001
        logger.warning("Health check Redis unreachable: %s", exc.__class__.__name__)
        return {"status": "unavailable"}


@extend_schema(
    summary="System health check",
    description="Verifies Django API responsiveness, database connectivity, and Redis status.",
    responses={200: dict, 503: dict},
)
@api_view(["GET"])
@permission_classes([AllowAny])
def health_check_view(request):
    db_status = _check_database()
    redis_status = _check_redis()

    db_ok = db_status["status"] == "ok"
    redis_ok = redis_status["status"] in {"ok", "in_memory_mode"}
    require_redis = getattr(settings, "HEALTH_REQUIRE_REDIS", False)

    overall_healthy = db_ok and (redis_ok or not require_redis)
    overall_label = "healthy" if (db_ok and redis_ok) else ("degraded" if overall_healthy else "unhealthy")

    http_status = status.HTTP_200_OK if overall_healthy else status.HTTP_503_SERVICE_UNAVAILABLE
    return success_response(
        data={
            "service": "hyperlocal-api",
            "version": "1.0.0",
            "status": overall_label,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "checks": {
                "database": db_status,
                "redis": redis_status,
            },
        },
        message=f"Service is {overall_label}",
        status_code=http_status,
    )


@extend_schema(
    summary="API v1 root",
    description="Lists initialized localEpower API endpoints and documentation links.",
)
@api_view(["GET"])
@permission_classes([AllowAny])
def api_root_view(request):
    return success_response(
        data={
            "name": "localEpower API",
            "version": "v1",
            "phase": "Production Marketplace",
            "links": {
                "health": "/api/health/",
                "schema": "/api/schema/",
                "docs": "/api/docs/",
            },
        },
        message="localEpower API v1 is ready",
    )
