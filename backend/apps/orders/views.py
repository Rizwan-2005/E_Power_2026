from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.views import APIView

from apps.accounts.serializers import RejectionReasonSerializer
from apps.addresses.models import Address
from apps.cart.models import Cart
from common.pagination import StandardPageNumberPagination
from common.permissions import IsApprovedVendor, IsCustomer, IsPlatformAdmin
from common.responses import error_response, success_response

from .models import Order, OrderStatus
from .serializers import CheckoutSerializer, CouponPreviewSerializer, OrderSerializer
from .services import compute_checkout_totals, create_order_from_cart
from .state_machine import (
    InvalidOrderTransitionError,
    UnauthorizedTransitionError,
    transition_order_status,
)


def _reload_order(order_id):
    return (
        Order.objects.select_related("store", "customer__user")
        .prefetch_related("items", "status_history__actor")
        .get(pk=order_id)
    )


class CheckoutPreviewView(APIView):
    permission_classes = [IsCustomer]

    def post(self, request):
        serializer = CouponPreviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        cart = Cart.objects.select_related("store").filter(customer=request.user.customer_profile).first()
        if not cart or not cart.items.exists():
            return error_response(message="Your cart is empty.", errors={"cart": ["Your cart is empty."]})
        address = None
        if serializer.validated_data.get("address_id"):
            address = Address.objects.filter(
                pk=serializer.validated_data["address_id"], user=request.user
            ).first()
        try:
            totals = compute_checkout_totals(
                cart=cart,
                customer=request.user.customer_profile,
                address=address,
                coupon_code=serializer.validated_data["coupon_code"],
            )
        except DjangoValidationError as exc:
            return error_response(
                message="Could not apply coupon.",
                errors=exc.message_dict if hasattr(exc, "message_dict") else {"coupon_code": exc.messages},
            )
        return success_response(
            data={
                "subtotal": str(totals["subtotal"]),
                "discount_amount": str(totals["discount_amount"]),
                "tax_amount": str(totals["tax_amount"]),
                "delivery_fee": str(totals["delivery_fee"]),
                "total_amount": str(totals["total_amount"]),
                "distance_km": str(totals["distance_km"]),
                "coupon_code": totals["coupon"].code if totals["coupon"] else "",
            },
            message="Checkout summary calculated.",
        )


class CheckoutView(APIView):
    permission_classes = [IsCustomer]

    def post(self, request):
        serializer = CheckoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            order, created = create_order_from_cart(
                customer=request.user.customer_profile,
                address_id=serializer.validated_data["address_id"],
                payment_method=serializer.validated_data["payment_method"],
                coupon_code=serializer.validated_data.get("coupon_code", ""),
                customer_notes=serializer.validated_data.get("customer_notes", ""),
                idempotency_key=serializer.validated_data.get("idempotency_key", ""),
                request=request,
            )
        except DjangoValidationError as exc:
            return error_response(
                message="Checkout validation failed.",
                errors=exc.message_dict if hasattr(exc, "message_dict") else {"checkout": exc.messages},
            )
        order = _reload_order(order.pk)
        return success_response(
            data={"order": OrderSerializer(order).data, "duplicate": not created},
            message="Order placed successfully." if created else "Order already created.",
            status_code=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class CustomerOrderListView(APIView):
    permission_classes = [IsCustomer]

    def get(self, request):
        qs = (
            Order.objects.select_related("store", "customer__user")
            .prefetch_related("items", "status_history__actor")
            .filter(customer=request.user.customer_profile)
        )
        status_filter = request.query_params.get("status", "").upper()
        if status_filter:
            qs = qs.filter(status=status_filter)
        paginator = StandardPageNumberPagination()
        page = paginator.paginate_queryset(qs, request)
        return paginator.get_paginated_response(OrderSerializer(page, many=True).data)


class CustomerOrderDetailView(APIView):
    permission_classes = [IsCustomer]

    def get(self, request, order_id):
        order = get_object_or_404(
            Order.objects.select_related("store", "customer__user").prefetch_related(
                "items", "status_history__actor"
            ),
            pk=order_id,
            customer=request.user.customer_profile,
        )
        return success_response(
            data={"order": OrderSerializer(order).data},
            message="Order retrieved.",
        )


class CustomerOrderCancelView(APIView):
    permission_classes = [IsCustomer]

    def post(self, request, order_id):
        order = get_object_or_404(Order, pk=order_id, customer=request.user.customer_profile)
        reason = str(request.data.get("reason") or "Cancelled by customer.")[:255]
        try:
            updated = transition_order_status(
                order=order,
                to_status=OrderStatus.CANCELLED,
                actor=request.user,
                note=reason,
                request=request,
            )
        except InvalidOrderTransitionError as exc:
            return error_response(message=exc.message, status_code=status.HTTP_409_CONFLICT)
        except UnauthorizedTransitionError as exc:
            return error_response(message=exc.message, status_code=status.HTTP_403_FORBIDDEN)
        return success_response(
            data={"order": OrderSerializer(_reload_order(updated.pk)).data},
            message="Order cancelled successfully.",
        )


# --- Vendor Order Management ---

class VendorOrderListView(APIView):
    permission_classes = [IsApprovedVendor]

    def get(self, request):
        # Hide unpaid PENDING_PAYMENT orders from vendors completely
        qs = (
            Order.objects.select_related("store", "customer__user")
            .prefetch_related("items", "status_history__actor")
            .filter(store__vendor=request.user.vendor_profile)
            .exclude(status__in=[OrderStatus.PENDING_PAYMENT, OrderStatus.PAYMENT_FAILED])
        )
        status_filter = request.query_params.get("status", "").upper()
        if status_filter:
            qs = qs.filter(status=status_filter)
        paginator = StandardPageNumberPagination()
        page = paginator.paginate_queryset(qs, request)
        return paginator.get_paginated_response(OrderSerializer(page, many=True).data)


class VendorOrderDetailView(APIView):
    permission_classes = [IsApprovedVendor]

    def get(self, request, order_id):
        order = get_object_or_404(
            Order.objects.select_related("store", "customer__user")
            .prefetch_related("items", "status_history__actor")
            .exclude(status=OrderStatus.PENDING_PAYMENT),
            pk=order_id,
            store__vendor=request.user.vendor_profile,
        )
        return success_response(
            data={"order": OrderSerializer(order).data},
            message="Order retrieved.",
        )


class _VendorOrderTransitionView(APIView):
    permission_classes = [IsApprovedVendor]
    target_status = None
    requires_reason = False

    def post(self, request, order_id):
        order = get_object_or_404(Order, pk=order_id, store__vendor=request.user.vendor_profile)
        note = str(request.data.get("note", ""))[:255]
        if self.requires_reason:
            serializer = RejectionReasonSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            note = serializer.validated_data["reason"]
        try:
            updated = transition_order_status(
                order=order,
                to_status=self.target_status,
                actor=request.user,
                note=note,
                request=request,
            )
        except InvalidOrderTransitionError as exc:
            return error_response(message=exc.message, status_code=status.HTTP_409_CONFLICT)
        except UnauthorizedTransitionError as exc:
            return error_response(message=exc.message, status_code=status.HTTP_403_FORBIDDEN)
        return success_response(
            data={"order": OrderSerializer(_reload_order(updated.pk)).data},
            message=f"Order updated to {self.target_status}.",
        )


class VendorOrderAcceptView(_VendorOrderTransitionView):
    target_status = OrderStatus.ACCEPTED


class VendorOrderRejectView(_VendorOrderTransitionView):
    target_status = OrderStatus.REJECTED
    requires_reason = True


class VendorOrderPackView(_VendorOrderTransitionView):
    target_status = OrderStatus.PACKED


# --- Admin Order Monitoring ---

class AdminOrderListView(APIView):
    permission_classes = [IsPlatformAdmin]

    def get(self, request):
        qs = Order.objects.select_related("store", "customer__user").prefetch_related(
            "items", "status_history__actor"
        )
        status_filter = request.query_params.get("status", "").upper()
        q = request.query_params.get("q", "").strip()
        if status_filter:
            qs = qs.filter(status=status_filter)
        if q:
            qs = qs.filter(
                Q(order_number__icontains=q)
                | Q(store__name__icontains=q)
                | Q(customer__user__email__icontains=q)
            )
        paginator = StandardPageNumberPagination()
        page = paginator.paginate_queryset(qs, request)
        return paginator.get_paginated_response(OrderSerializer(page, many=True).data)


class AdminOrderDetailView(APIView):
    permission_classes = [IsPlatformAdmin]

    def get(self, request, order_id):
        order = get_object_or_404(
            Order.objects.select_related("store", "customer__user").prefetch_related(
                "items", "status_history__actor"
            ),
            pk=order_id,
        )
        return success_response(data={"order": OrderSerializer(order).data}, message="Order retrieved.")


class AdminOrderStatusUpdateView(APIView):
    permission_classes = [IsPlatformAdmin]

    def post(self, request, order_id):
        order = get_object_or_404(Order, pk=order_id)
        to_status = str(request.data.get("status", "")).upper()
        note = str(request.data.get("note", ""))[:255]
        try:
            updated = transition_order_status(
                order=order,
                to_status=to_status,
                actor=request.user,
                note=note,
                request=request,
            )
        except InvalidOrderTransitionError as exc:
            return error_response(message=exc.message, status_code=status.HTTP_409_CONFLICT)
        except UnauthorizedTransitionError as exc:
            return error_response(message=exc.message, status_code=status.HTTP_403_FORBIDDEN)
        return success_response(
            data={"order": OrderSerializer(_reload_order(updated.pk)).data},
            message=f"Order updated to {to_status}.",
        )
