"""Public, vendor, and admin views for store management and discovery."""
from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.views import APIView

from apps.accounts.models import ApprovalStatus
from apps.accounts.serializers import RejectionReasonSerializer, VendorProfileSerializer
from apps.audit.services import record_audit_log
from common.geo import bounding_box, haversine_km
from common.pagination import StandardPageNumberPagination
from common.permissions import IsApprovedVendor, IsPlatformAdmin, IsVendor
from common.responses import error_response, success_response

from .models import Store
from .serializers import (
    StoreOperatingHoursBulkSerializer,
    StoreOperatingHoursSerializer,
    StorePublicSerializer,
    StoreStatusToggleSerializer,
    StoreVendorSerializer,
)
from .services import (
    create_store_for_vendor,
    replace_store_operating_hours,
    update_store_approval,
)


def _public_stores_queryset():
    """Only active approved stores belonging to active approved vendors are visible."""
    return (
        Store.objects.select_related("category", "vendor__user")
        .prefetch_related("operating_hours")
        .filter(
            approval_status=ApprovalStatus.APPROVED,
            is_active=True,
            vendor__approval_status=ApprovalStatus.APPROVED,
            vendor__user__is_active=True,
        )
    )


class PublicNearbyStoresView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        qs = _public_stores_queryset()
        category_slug = request.query_params.get("category", "").strip()
        q = request.query_params.get("q", "").strip()
        open_now = request.query_params.get("open_now", "").lower()

        if category_slug:
            qs = qs.filter(category__slug=category_slug)
        if q:
            qs = qs.filter(Q(name__icontains=q) | Q(description__icontains=q) | Q(city__icontains=q))
        if open_now == "true":
            qs = qs.filter(is_open=True)

        lat_raw = request.query_params.get("lat")
        lng_raw = request.query_params.get("lng")
        radius_raw = request.query_params.get("radius_km", "10")

        if lat_raw is not None and lng_raw is not None:
            try:
                lat = float(lat_raw)
                lng = float(lng_raw)
                radius_km = max(0.5, min(50.0, float(radius_raw)))
            except ValueError:
                return error_response(
                    message="Invalid coordinates or radius_km value.",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            if not (-90 <= lat <= 90 and -180 <= lng <= 180):
                return error_response(
                    message="Latitude must be [-90, 90] and longitude [-180, 180].",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )

            min_lat, max_lat, min_lng, max_lng = bounding_box(lat, lng, radius_km)
            qs = qs.filter(
                latitude__gte=min_lat,
                latitude__lte=max_lat,
                longitude__gte=min_lng,
                longitude__lte=max_lng,
            )
            results = []
            for store in qs:
                dist = haversine_km(lat, lng, store.latitude, store.longitude)
                if dist <= radius_km and dist <= float(store.delivery_radius_km):
                    store.distance_km = round(dist, 2)
                    results.append(store)
            results.sort(key=lambda s: s.distance_km)
            return success_response(
                data={"items": StorePublicSerializer(results, many=True).data},
                message="Nearby stores retrieved.",
            )

        paginator = StandardPageNumberPagination()
        page = paginator.paginate_queryset(qs.order_by("-avg_rating", "-created_at"), request)
        return paginator.get_paginated_response(StorePublicSerializer(page, many=True).data)


class PublicStoreDetailView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, slug):
        store = get_object_or_404(_public_stores_queryset(), slug=slug)
        return success_response(
            data={"store": StorePublicSerializer(store).data},
            message="Store retrieved.",
        )


# --- Vendor endpoints ---

class VendorProfileMeView(APIView):
    permission_classes = [IsVendor]

    def get(self, request):
        return success_response(
            data={"vendor_profile": VendorProfileSerializer(request.user.vendor_profile).data},
            message="Vendor profile retrieved.",
        )

    def patch(self, request):
        serializer = VendorProfileSerializer(
            request.user.vendor_profile, data=request.data, partial=True
        )
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        record_audit_log(
            action="VENDOR_PROFILE_UPDATED",
            entity_type="VendorProfile",
            entity_id=updated.id,
            actor=request.user,
            request=request,
        )
        return success_response(
            data={"vendor_profile": VendorProfileSerializer(updated).data},
            message="Vendor profile updated.",
        )


class VendorStoreListCreateView(APIView):
    permission_classes = [IsApprovedVendor]

    def get(self, request):
        stores = (
            Store.objects.select_related("category", "vendor__user")
            .prefetch_related("operating_hours")
            .filter(vendor=request.user.vendor_profile)
        )
        return success_response(
            data={"items": StoreVendorSerializer(stores, many=True).data},
            message="Stores retrieved.",
        )

    def post(self, request):
        serializer = StoreVendorSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        store = create_store_for_vendor(
            request.user.vendor_profile, serializer.validated_data, request=request
        )
        return success_response(
            data={"store": StoreVendorSerializer(store).data},
            message="Store registered and submitted for administrator approval.",
            status_code=status.HTTP_201_CREATED,
        )


class VendorStoreDetailView(APIView):
    permission_classes = [IsApprovedVendor]

    def _get_store(self, request, store_id):
        return get_object_or_404(
            Store.objects.select_related("category", "vendor__user").prefetch_related(
                "operating_hours"
            ),
            pk=store_id,
            vendor=request.user.vendor_profile,
        )

    def get(self, request, store_id):
        store = self._get_store(request, store_id)
        return success_response(
            data={"store": StoreVendorSerializer(store).data},
            message="Store retrieved.",
        )

    def patch(self, request, store_id):
        store = self._get_store(request, store_id)
        serializer = StoreVendorSerializer(store, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        record_audit_log(
            action="STORE_UPDATED",
            entity_type="Store",
            entity_id=updated.id,
            actor=request.user,
            request=request,
        )
        return success_response(
            data={"store": StoreVendorSerializer(updated).data},
            message="Store updated.",
        )

    def delete(self, request, store_id):
        store = self._get_store(request, store_id)
        store_id_str = str(store.id)
        name = store.name
        store.delete()
        record_audit_log(
            action="STORE_DELETED",
            entity_type="Store",
            entity_id=store_id_str,
            actor=request.user,
            changes={"name": name},
            request=request,
        )
        return success_response(message="Store deleted.")


class VendorStoreStatusToggleView(APIView):
    permission_classes = [IsApprovedVendor]

    def patch(self, request, store_id):
        store = get_object_or_404(Store, pk=store_id, vendor=request.user.vendor_profile)
        serializer = StoreStatusToggleSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        next_open = serializer.validated_data["is_open"]
        if next_open and store.approval_status != ApprovalStatus.APPROVED:
            return error_response(
                message="Only approved stores can be opened to customers.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        store.is_open = next_open
        store.save(update_fields=["is_open", "updated_at"])
        record_audit_log(
            action="STORE_OPENED" if store.is_open else "STORE_CLOSED",
            entity_type="Store",
            entity_id=store.id,
            actor=request.user,
            changes={"is_open": store.is_open},
            request=request,
        )
        return success_response(
            data={"store": StoreVendorSerializer(store).data},
            message=f"Store is now {'open' if store.is_open else 'closed'}.",
        )


class VendorStoreHoursView(APIView):
    permission_classes = [IsApprovedVendor]

    def get(self, request, store_id):
        store = get_object_or_404(Store, pk=store_id, vendor=request.user.vendor_profile)
        return success_response(
            data={"hours": StoreOperatingHoursSerializer(store.operating_hours.all(), many=True).data},
            message="Operating hours retrieved.",
        )

    def put(self, request, store_id):
        store = get_object_or_404(Store, pk=store_id, vendor=request.user.vendor_profile)
        serializer = StoreOperatingHoursBulkSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        hours = replace_store_operating_hours(
            store, serializer.validated_data["hours"], actor=request.user, request=request
        )
        return success_response(
            data={"hours": StoreOperatingHoursSerializer(hours, many=True).data},
            message="Operating hours updated.",
        )


# --- Admin store approval endpoints ---

class AdminStoreListView(APIView):
    permission_classes = [IsPlatformAdmin]

    def get(self, request):
        qs = (
            Store.objects.select_related("category", "vendor__user")
            .prefetch_related("operating_hours")
            .all()
        )
        approval_status = request.query_params.get("approval_status")
        q = request.query_params.get("q", "").strip()
        if approval_status:
            qs = qs.filter(approval_status=approval_status.upper())
        if q:
            qs = qs.filter(
                Q(name__icontains=q)
                | Q(city__icontains=q)
                | Q(vendor__business_name__icontains=q)
            )
        paginator = StandardPageNumberPagination()
        page = paginator.paginate_queryset(qs, request)
        return paginator.get_paginated_response(StoreVendorSerializer(page, many=True).data)


class AdminStoreActionView(APIView):
    permission_classes = [IsPlatformAdmin]
    target_status = None
    requires_reason = False

    def post(self, request, store_id):
        store = get_object_or_404(Store.objects.select_related("vendor__user"), pk=store_id)
        reason = ""
        if self.requires_reason:
            serializer = RejectionReasonSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            reason = serializer.validated_data["reason"]
        updated = update_store_approval(
            store,
            status_value=self.target_status,
            admin_user=request.user,
            reason=reason,
            request=request,
        )
        return success_response(
            data={"store": StoreVendorSerializer(updated).data},
            message=f"Store status updated to {self.target_status}.",
        )


class AdminStoreApproveView(AdminStoreActionView):
    target_status = ApprovalStatus.APPROVED
    requires_reason = False


class AdminStoreRejectView(AdminStoreActionView):
    target_status = ApprovalStatus.REJECTED
    requires_reason = True


class AdminStoreSuspendView(AdminStoreActionView):
    target_status = ApprovalStatus.SUSPENDED
    requires_reason = True
