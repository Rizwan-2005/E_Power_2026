"""Transactional store services (creation, hours, approval workflow)."""
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import ApprovalStatus, User, VendorProfile
from apps.audit.services import record_audit_log

from .models import DayOfWeek, Store, StoreOperatingHours


@transaction.atomic
def create_store_for_vendor(vendor_profile: VendorProfile, validated_data: dict, request=None) -> Store:
    store = Store.objects.create(
        vendor=vendor_profile,
        approval_status=ApprovalStatus.PENDING,
        **validated_data,
    )
    # Seed default 7-day operating hours (08:00 - 22:00)
    StoreOperatingHours.objects.bulk_create(
        [
            StoreOperatingHours(store=store, day_of_week=day.value)
            for day in DayOfWeek
        ]
    )
    record_audit_log(
        action="STORE_CREATED",
        entity_type="Store",
        entity_id=store.id,
        actor=vendor_profile.user,
        changes={"name": store.name, "approval_status": store.approval_status},
        request=request,
    )
    return store


@transaction.atomic
def replace_store_operating_hours(store: Store, hours_data: list[dict], actor: User, request=None):
    for entry in hours_data:
        StoreOperatingHours.objects.update_or_create(
            store=store,
            day_of_week=entry["day_of_week"],
            defaults={
                "open_time": entry["open_time"],
                "close_time": entry["close_time"],
                "is_closed": entry.get("is_closed", False),
            },
        )
    record_audit_log(
        action="STORE_HOURS_UPDATED",
        entity_type="Store",
        entity_id=store.id,
        actor=actor,
        changes={"days_updated": len(hours_data)},
        request=request,
    )
    return store.operating_hours.all()


@transaction.atomic
def update_store_approval(
    store: Store,
    *,
    status_value: str,
    admin_user: User,
    reason: str = "",
    request=None,
) -> Store:
    previous = store.approval_status
    store.approval_status = status_value
    if status_value == ApprovalStatus.APPROVED:
        store.approved_by = admin_user
        store.approved_at = timezone.now()
        store.rejection_reason = ""
    else:
        store.rejection_reason = reason
        store.is_open = False
    store.save(
        update_fields=[
            "approval_status",
            "approved_by",
            "approved_at",
            "rejection_reason",
            "is_open",
            "updated_at",
        ]
    )
    record_audit_log(
        action=f"STORE_{status_value}",
        entity_type="Store",
        entity_id=store.id,
        actor=admin_user,
        changes={"from": previous, "to": status_value, "reason": reason},
        request=request,
    )
    return store
