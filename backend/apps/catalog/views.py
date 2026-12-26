"""Public, vendor, and admin views for Categories, Products, Images, and Inventory."""
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import F, Q
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.views import APIView

from apps.accounts.models import ApprovalStatus
from apps.audit.services import record_audit_log
from common.pagination import StandardPageNumberPagination
from common.permissions import IsApprovedVendor, IsPlatformAdmin
from common.responses import error_response, success_response
from common.validators import validate_image_upload

from .models import Category, CategoryType, Product, ProductImage, StockMovement
from .serializers import (
    CategorySerializer,
    InventoryAdjustSerializer,
    InventorySerializer,
    ProductImageSerializer,
    ProductPublicSerializer,
    ProductVendorSerializer,
    StockMovementSerializer,
)
from .services import (
    add_product_image,
    adjust_inventory,
    create_product_with_inventory,
)


def _public_products_queryset():
    return (
        Product.objects.select_related("store", "category", "inventory")
        .prefetch_related("images")
        .filter(
            is_active=True,
            store__approval_status=ApprovalStatus.APPROVED,
            store__is_active=True,
            store__vendor__approval_status=ApprovalStatus.APPROVED,
            store__vendor__user__is_active=True,
        )
    )


class PublicCategoryListView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        qs = Category.objects.filter(is_active=True).select_related("parent")
        cat_type = request.query_params.get("type", "").upper()
        if cat_type == CategoryType.STORE:
            qs = qs.filter(category_type__in=[CategoryType.STORE, CategoryType.BOTH])
        elif cat_type == CategoryType.PRODUCT:
            qs = qs.filter(category_type__in=[CategoryType.PRODUCT, CategoryType.BOTH])
        return success_response(
            data={"items": CategorySerializer(qs, many=True).data},
            message="Categories retrieved.",
        )


class PublicProductListView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        qs = _public_products_queryset()
        store_slug = request.query_params.get("store", "").strip()
        category_slug = request.query_params.get("category", "").strip()
        q = request.query_params.get("q", "").strip()
        min_price = request.query_params.get("min_price")
        max_price = request.query_params.get("max_price")
        in_stock = request.query_params.get("in_stock", "").lower()
        featured = request.query_params.get("featured", "").lower()
        sort = request.query_params.get("sort", "-created_at")

        if store_slug:
            qs = qs.filter(store__slug=store_slug)
        if category_slug:
            qs = qs.filter(category__slug=category_slug)
        if q:
            qs = qs.filter(
                Q(name__icontains=q) | Q(description__icontains=q) | Q(sku__icontains=q)
            )
        if min_price:
            try:
                qs = qs.filter(price__gte=float(min_price))
            except ValueError:
                pass
        if max_price:
            try:
                qs = qs.filter(price__lte=float(max_price))
            except ValueError:
                pass
        if in_stock == "true":
            qs = qs.filter(
                inventory__is_available=True,
                inventory__stock_quantity__gt=F("inventory__reserved_quantity"),
            )
        if featured == "true":
            qs = qs.filter(is_featured=True)

        allowed_sorts = {
            "price_asc": "price",
            "price_desc": "-price",
            "rating": "-avg_rating",
            "newest": "-created_at",
            "-created_at": "-created_at",
        }
        qs = qs.order_by(allowed_sorts.get(sort, "-created_at"))

        paginator = StandardPageNumberPagination()
        page = paginator.paginate_queryset(qs, request)
        serializer = ProductPublicSerializer(page, many=True, context={"request": request})
        return paginator.get_paginated_response(serializer.data)


class PublicProductSuggestionsView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        q = request.query_params.get("q", "").strip()
        if len(q) < 2:
            return success_response(data={"items": []}, message="Enter at least 2 characters.")
        qs = _public_products_queryset().filter(name__icontains=q)[:8]
        suggestions = [
            {
                "id": str(p.id),
                "name": p.name,
                "store_name": p.store.name,
                "store_slug": p.store.slug,
                "price": str(p.price),
            }
            for p in qs
        ]
        return success_response(data={"items": suggestions}, message="Suggestions retrieved.")


class PublicProductDetailView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, product_id):
        product = get_object_or_404(_public_products_queryset(), pk=product_id)
        return success_response(
            data={"product": ProductPublicSerializer(product, context={"request": request}).data},
            message="Product retrieved.",
        )


# --- Vendor Product & Inventory APIs ---

class VendorProductListCreateView(APIView):
    permission_classes = [IsApprovedVendor]

    def get(self, request):
        qs = (
            Product.objects.select_related("store", "category", "inventory")
            .prefetch_related("images")
            .filter(store__vendor=request.user.vendor_profile)
        )
        store_id = request.query_params.get("store")
        q = request.query_params.get("q", "").strip()
        if store_id:
            qs = qs.filter(store_id=store_id)
        if q:
            qs = qs.filter(Q(name__icontains=q) | Q(sku__icontains=q))
        paginator = StandardPageNumberPagination()
        page = paginator.paginate_queryset(qs, request)
        return paginator.get_paginated_response(
            ProductVendorSerializer(page, many=True, context={"request": request}).data
        )

    def post(self, request):
        serializer = ProductVendorSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        store = data.pop("store")
        initial_stock = data.pop("initial_stock", 0)
        low_stock_threshold = data.pop("low_stock_threshold", 5)
        is_available = data.pop("is_available", True)

        product = create_product_with_inventory(
            store=store,
            validated_data=data,
            initial_stock=initial_stock,
            low_stock_threshold=low_stock_threshold,
            is_available=is_available,
            actor=request.user,
            request=request,
        )
        product = (
            Product.objects.select_related("store", "category", "inventory")
            .prefetch_related("images")
            .get(pk=product.pk)
        )
        return success_response(
            data={"product": ProductVendorSerializer(product, context={"request": request}).data},
            message="Product created successfully.",
            status_code=status.HTTP_201_CREATED,
        )


class VendorProductDetailView(APIView):
    permission_classes = [IsApprovedVendor]

    def _get_product(self, request, product_id):
        return get_object_or_404(
            Product.objects.select_related("store", "category", "inventory").prefetch_related(
                "images"
            ),
            pk=product_id,
            store__vendor=request.user.vendor_profile,
        )

    def get(self, request, product_id):
        product = self._get_product(request, product_id)
        return success_response(
            data={"product": ProductVendorSerializer(product, context={"request": request}).data},
            message="Product retrieved.",
        )

    def patch(self, request, product_id):
        product = self._get_product(request, product_id)
        serializer = ProductVendorSerializer(
            product, data=request.data, partial=True, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        data.pop("initial_stock", None)
        low_stock = data.pop("low_stock_threshold", None)
        is_avail = data.pop("is_available", None)

        updated = serializer.save(**data)
        if low_stock is not None or is_avail is not None:
            adjust_inventory(
                product_id=updated.id,
                delta=0,
                reason="ADJUSTMENT",
                actor=request.user,
                is_available=is_avail,
                low_stock_threshold=low_stock,
                request=request,
            )
            updated.refresh_from_db()

        record_audit_log(
            action="PRODUCT_UPDATED",
            entity_type="Product",
            entity_id=updated.id,
            actor=request.user,
            request=request,
        )
        return success_response(
            data={"product": ProductVendorSerializer(updated, context={"request": request}).data},
            message="Product updated successfully.",
        )

    def delete(self, request, product_id):
        product = self._get_product(request, product_id)
        pid = str(product.id)
        sku = product.sku
        product.delete()
        record_audit_log(
            action="PRODUCT_DELETED",
            entity_type="Product",
            entity_id=pid,
            actor=request.user,
            changes={"sku": sku},
            request=request,
        )
        return success_response(message="Product deleted.")


class VendorProductImageUploadView(APIView):
    permission_classes = [IsApprovedVendor]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request, product_id):
        product = get_object_or_404(
            Product, pk=product_id, store__vendor=request.user.vendor_profile
        )
        image_file = request.FILES.get("image")
        if not image_file:
            return error_response(
                message="Please attach an image file.",
                errors={"image": ["Image file is required."]},
            )
        try:
            validate_image_upload(image_file)
        except DjangoValidationError as exc:
            return error_response(
                message="Invalid image upload.",
                errors={"image": list(exc.messages)},
            )
        alt_text = str(request.data.get("alt_text", ""))[:180]
        is_primary = str(request.data.get("is_primary", "false")).lower() == "true"
        img = add_product_image(product, image_file, alt_text=alt_text, is_primary=is_primary)
        return success_response(
            data={"image": ProductImageSerializer(img, context={"request": request}).data},
            message="Product image uploaded.",
            status_code=status.HTTP_201_CREATED,
        )


class VendorProductImageDeleteView(APIView):
    permission_classes = [IsApprovedVendor]

    def delete(self, request, product_id, image_id):
        img = get_object_or_404(
            ProductImage,
            pk=image_id,
            product_id=product_id,
            product__store__vendor=request.user.vendor_profile,
        )
        img.delete()
        return success_response(message="Product image removed.")


class VendorInventoryListView(APIView):
    permission_classes = [IsApprovedVendor]

    def get(self, request):
        qs = (
            Product.objects.select_related("store", "category", "inventory")
            .filter(store__vendor=request.user.vendor_profile)
            .order_by("inventory__stock_quantity", "name")
        )
        low_only = request.query_params.get("low_stock", "").lower()
        if low_only == "true":
            qs = qs.filter(
                inventory__stock_quantity__lte=F("inventory__low_stock_threshold")
                + F("inventory__reserved_quantity")
            )
        items = [
            {
                "product_id": str(p.id),
                "product_name": p.name,
                "sku": p.sku,
                "store_name": p.store.name,
                "is_active": p.is_active,
                "inventory": InventorySerializer(p.inventory).data,
            }
            for p in qs
        ]
        return success_response(data={"items": items}, message="Inventory retrieved.")


class VendorInventoryAdjustView(APIView):
    permission_classes = [IsApprovedVendor]

    def patch(self, request, product_id):
        product = get_object_or_404(
            Product, pk=product_id, store__vendor=request.user.vendor_profile
        )
        serializer = InventoryAdjustSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        inv = adjust_inventory(
            product_id=product.id,
            delta=serializer.validated_data["delta"],
            reason=serializer.validated_data["reason"],
            actor=request.user,
            note=serializer.validated_data.get("note", ""),
            is_available=serializer.validated_data.get("is_available"),
            low_stock_threshold=serializer.validated_data.get("low_stock_threshold"),
            request=request,
        )
        return success_response(
            data={"inventory": InventorySerializer(inv).data},
            message="Inventory updated successfully.",
        )


class VendorInventoryMovementsView(APIView):
    permission_classes = [IsApprovedVendor]

    def get(self, request, product_id):
        product = get_object_or_404(
            Product.objects.select_related("inventory"),
            pk=product_id,
            store__vendor=request.user.vendor_profile,
        )
        movements = StockMovement.objects.select_related("actor").filter(
            inventory=product.inventory
        )[:50]
        return success_response(
            data={"items": StockMovementSerializer(movements, many=True).data},
            message="Stock movements retrieved.",
        )


# --- Admin Category APIs ---

class AdminCategoryListCreateView(APIView):
    permission_classes = [IsPlatformAdmin]

    def get(self, request):
        qs = Category.objects.select_related("parent").all()
        q = request.query_params.get("q", "").strip()
        if q:
            qs = qs.filter(Q(name__icontains=q) | Q(slug__icontains=q))
        return success_response(
            data={"items": CategorySerializer(qs, many=True).data},
            message="Categories retrieved.",
        )

    def post(self, request):
        serializer = CategorySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        category = serializer.save()
        record_audit_log(
            action="CATEGORY_CREATED",
            entity_type="Category",
            entity_id=category.id,
            actor=request.user,
            changes={"name": category.name, "type": category.category_type},
            request=request,
        )
        return success_response(
            data={"category": CategorySerializer(category).data},
            message="Category created.",
            status_code=status.HTTP_201_CREATED,
        )


class AdminCategoryDetailView(APIView):
    permission_classes = [IsPlatformAdmin]

    def patch(self, request, category_id):
        category = get_object_or_404(Category, pk=category_id)
        serializer = CategorySerializer(category, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        record_audit_log(
            action="CATEGORY_UPDATED",
            entity_type="Category",
            entity_id=updated.id,
            actor=request.user,
            changes={"name": updated.name, "is_active": updated.is_active},
            request=request,
        )
        return success_response(
            data={"category": CategorySerializer(updated).data},
            message="Category updated.",
        )

    def delete(self, request, category_id):
        category = get_object_or_404(Category, pk=category_id)
        cat_id = category.id
        cat_name = category.name
        category.delete()
        record_audit_log(
            action="CATEGORY_DELETED",
            entity_type="Category",
            entity_id=cat_id,
            actor=request.user,
            changes={"name": cat_name},
            request=request,
        )
        return success_response(message="Category deleted.")
