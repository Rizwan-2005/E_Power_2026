from django.urls import path

from .views import (
    VendorInventoryAdjustView,
    VendorInventoryListView,
    VendorInventoryMovementsView,
    VendorProductDetailView,
    VendorProductImageDeleteView,
    VendorProductImageUploadView,
    VendorProductListCreateView,
)

urlpatterns = [
    path("products/", VendorProductListCreateView.as_view(), name="vendor-products-list"),
    path(
        "products/<uuid:product_id>/",
        VendorProductDetailView.as_view(),
        name="vendor-product-detail",
    ),
    path(
        "products/<uuid:product_id>/images/",
        VendorProductImageUploadView.as_view(),
        name="vendor-product-images",
    ),
    path(
        "products/<uuid:product_id>/images/<uuid:image_id>/",
        VendorProductImageDeleteView.as_view(),
        name="vendor-product-image-delete",
    ),
    path("inventory/", VendorInventoryListView.as_view(), name="vendor-inventory-list"),
    path(
        "inventory/<uuid:product_id>/adjust/",
        VendorInventoryAdjustView.as_view(),
        name="vendor-inventory-adjust",
    ),
    path(
        "inventory/<uuid:product_id>/movements/",
        VendorInventoryMovementsView.as_view(),
        name="vendor-inventory-movements",
    ),
]
