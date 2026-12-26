"""REST endpoints for Geoapify geocoding, reverse geocoding, autocomplete & routing."""
from decimal import Decimal

from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.accounts.models import UserRole
from apps.deliveries.models import Delivery
from apps.deliveries.serializers import LocationUpdateSerializer
from apps.deliveries.services import DeliveryAssignmentError, record_partner_location
from apps.orders.models import Order
from common.permissions import IsPlatformAdmin, IsVerifiedDeliveryPartner
from common.responses import error_response, success_response

from .services import (
    GeoapifyError,
    autocomplete_address,
    calculate_route,
    geocode_address,
    get_daily_credit_usage,
    reverse_geocode,
)


def _is_order_authorized(user, order: Order) -> bool:
    if user.role == UserRole.ADMIN:
        return True
    if user.role == UserRole.CUSTOMER and order.customer.user_id == user.id:
        return True
    if user.role == UserRole.VENDOR and order.store.vendor.user_id == user.id:
        return True
    delivery = getattr(order, "delivery", None)
    if (
        user.role == UserRole.DELIVERY_PARTNER
        and delivery
        and delivery.partner
        and delivery.partner.user_id == user.id
    ):
        return True
    return False


class GeocodeView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "location_search"

    def get(self, request):
        text = request.query_params.get("text", "")
        limit = request.query_params.get("limit", "5")
        try:
            limit_int = int(limit)
        except ValueError:
            return error_response(message="limit must be an integer.", status_code=status.HTTP_400_BAD_REQUEST)
        try:
            results = geocode_address(text, limit=limit_int)
        except GeoapifyError as exc:
            return error_response(message=exc.message, status_code=exc.status_code)
        return success_response(data={"items": results}, message="Address geocoded.")


class AutocompleteView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "location_search"

    def get(self, request):
        text = request.query_params.get("text", "")
        limit = request.query_params.get("limit", "5")
        try:
            limit_int = int(limit)
        except ValueError:
            return error_response(message="limit must be an integer.", status_code=status.HTTP_400_BAD_REQUEST)
        try:
            results = autocomplete_address(text, limit=limit_int)
        except GeoapifyError as exc:
            return error_response(message=exc.message, status_code=exc.status_code)
        return success_response(data={"items": results}, message="Address suggestions retrieved.")


class ReverseGeocodeView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "location_search"

    def get(self, request):
        lat = request.query_params.get("lat")
        lon = request.query_params.get("lon") or request.query_params.get("lng")
        if lat is None or lon is None:
            return error_response(
                message="Both lat and lon query parameters are required.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        try:
            result = reverse_geocode(lat, lon)
        except GeoapifyError as exc:
            return error_response(message=exc.message, status_code=exc.status_code)
        if not result:
            return error_response(
                message="No address found for those coordinates.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        return success_response(data={"location": result}, message="Coordinates reverse-geocoded.")


def _route_for_order(order: Order, mode: str):
    store = order.store
    dropoff = order.delivery_address_snapshot or {}
    d_lat = dropoff.get("latitude")
    d_lon = dropoff.get("longitude")
    if d_lat is None or d_lon is None:
        raise GeoapifyError(
            "Delivery address does not have coordinates yet for routing.",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    return calculate_route(
        origin_lat=Decimal(str(store.latitude)),
        origin_lon=Decimal(str(store.longitude)),
        dest_lat=Decimal(str(d_lat)),
        dest_lon=Decimal(str(d_lon)),
        mode=mode,
    )


class DeliveryRouteView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "location_route"

    def get(self, request, delivery_id):
        delivery = get_object_or_404(
            Delivery.objects.select_related("order__customer", "order__store__vendor", "partner"),
            pk=delivery_id,
        )
        if not _is_order_authorized(request.user, delivery.order):
            return error_response(
                message="You are not authorized to view this delivery route.",
                status_code=status.HTTP_403_FORBIDDEN,
            )
        mode = request.query_params.get("mode", "drive")
        try:
            route = _route_for_order(delivery.order, mode)
        except GeoapifyError as exc:
            return error_response(message=exc.message, status_code=exc.status_code)
        return success_response(data={"route": route}, message="Delivery route calculated.")


class OrderRouteView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "location_route"

    def get(self, request, order_id):
        order = get_object_or_404(
            Order.objects.select_related("customer", "store__vendor", "delivery__partner"),
            pk=order_id,
        )
        if not _is_order_authorized(request.user, order):
            return error_response(
                message="You are not authorized to view this order route.",
                status_code=status.HTTP_403_FORBIDDEN,
            )
        mode = request.query_params.get("mode", "drive")
        try:
            route = _route_for_order(order, mode)
        except GeoapifyError as exc:
            return error_response(message=exc.message, status_code=exc.status_code)
        return success_response(data={"route": route}, message="Order route calculated.")


class DeliveryByIdLocationPingView(APIView):
    """POST /api/v1/deliveries/{id}/location/ authorized strictly for assigned partner."""

    permission_classes = [IsVerifiedDeliveryPartner]

    def post(self, request, delivery_id):
        delivery = get_object_or_404(
            Delivery.objects.select_related("partner"),
            pk=delivery_id,
            partner=request.user.delivery_profile,
        )
        serializer = LocationUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            result = record_partner_location(
                partner=delivery.partner,
                latitude=serializer.validated_data["latitude"],
                longitude=serializer.validated_data["longitude"],
                accuracy_m=serializer.validated_data.get("accuracy_m"),
            )
        except DeliveryAssignmentError as exc:
            return error_response(message=str(exc), status_code=status.HTTP_400_BAD_REQUEST)
        return success_response(data=result, message="Delivery location updated.")


class AdminGeoapifyUsageView(APIView):
    permission_classes = [IsPlatformAdmin]

    def get(self, request):
        return success_response(
            data={"usage": get_daily_credit_usage()},
            message="Geoapify credit usage retrieved.",
        )
