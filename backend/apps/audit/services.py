"""Helper service to record immutable audit trail entries."""
from typing import Any

from .models import AuditLog


def _get_client_ip(request) -> str | None:
    if not request:
        return None
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR", "")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR")


def record_audit_log(
    *,
    action: str,
    entity_type: str,
    entity_id: Any,
    actor=None,
    changes: dict | None = None,
    request=None,
) -> AuditLog:
    if actor is None and request is not None and getattr(request, "user", None):
        if request.user.is_authenticated:
            actor = request.user
    return AuditLog.objects.create(
        actor=actor,
        actor_role=getattr(actor, "role", "") if actor else "",
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id),
        changes=changes or {},
        ip_address=_get_client_ip(request),
        user_agent=(request.META.get("HTTP_USER_AGENT", "")[:512] if request else ""),
    )
