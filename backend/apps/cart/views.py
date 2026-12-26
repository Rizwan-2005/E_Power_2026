from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.catalog.models import Product
from common.permissions import IsCustomer
from common.responses import error_response, success_response

from .models import CartItem
from .serializers import CartItemAddSerializer, CartItemUpdateSerializer, CartSerializer
from .services import (
    StoreConflictError,
    _reload_cart,
    add_item_to_cart,
    clear_cart,
    get_or_create_cart,
    remove_cart_item,
    update_cart_item_quantity,
)


class CartView(APIView):
    permission_classes = [IsCustomer]

    def get(self, request):
        cart = _reload_cart(get_or_create_cart(request.user.customer_profile).id)
        return success_response(
            data={"cart": CartSerializer(cart, context={"request": request}).data},
            message="Cart retrieved.",
        )

    def delete(self, request):
        cart = clear_cart(customer_profile=request.user.customer_profile)
        return success_response(
            data={"cart": CartSerializer(cart, context={"request": request}).data},
            message="Cart cleared.",
        )


class CartItemAddView(APIView):
    permission_classes = [IsCustomer]

    def post(self, request):
        serializer = CartItemAddSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            cart = add_item_to_cart(
                customer_profile=request.user.customer_profile,
                product_id=serializer.validated_data["product_id"],
                quantity=serializer.validated_data["quantity"],
                replace_cart=serializer.validated_data["replace_cart"],
            )
        except Product.DoesNotExist:
            return error_response(
                message="Product not found or unavailable.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        except StoreConflictError as exc:
            return Response(
                {
                    "success": False,
                    "message": str(exc),
                    "errors": {
                        "code": "STORE_CONFLICT",
                        "current_store": exc.current_store.name,
                        "requested_store": exc.requested_store.name,
                    },
                },
                status=status.HTTP_409_CONFLICT,
            )
        except DjangoValidationError as exc:
            return error_response(
                message="Cannot add product to cart.",
                errors=exc.message_dict if hasattr(exc, "message_dict") else {"product": exc.messages},
            )
        return success_response(
            data={"cart": CartSerializer(cart, context={"request": request}).data},
            message="Added to cart.",
            status_code=status.HTTP_201_CREATED,
        )


class CartItemDetailView(APIView):
    permission_classes = [IsCustomer]

    def patch(self, request, item_id):
        serializer = CartItemUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            cart = update_cart_item_quantity(
                customer_profile=request.user.customer_profile,
                item_id=item_id,
                quantity=serializer.validated_data["quantity"],
            )
        except CartItem.DoesNotExist:
            return error_response(
                message="Cart item not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        except DjangoValidationError as exc:
            return error_response(
                message="Insufficient stock.",
                errors=exc.message_dict if hasattr(exc, "message_dict") else {"quantity": exc.messages},
            )
        return success_response(
            data={"cart": CartSerializer(cart, context={"request": request}).data},
            message="Cart updated.",
        )

    def delete(self, request, item_id):
        try:
            cart = remove_cart_item(
                customer_profile=request.user.customer_profile,
                item_id=item_id,
            )
        except CartItem.DoesNotExist:
            return error_response(
                message="Cart item not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        return success_response(
            data={"cart": CartSerializer(cart, context={"request": request}).data},
            message="Item removed from cart.",
        )
