from django.urls import path

from .views import (
    PublicCategoryListView,
    PublicProductDetailView,
    PublicProductListView,
    PublicProductSuggestionsView,
)

urlpatterns = [
    path("categories/", PublicCategoryListView.as_view(), name="public-categories-list"),
    path("products/", PublicProductListView.as_view(), name="public-products-list"),
    path(
        "products/suggestions/",
        PublicProductSuggestionsView.as_view(),
        name="public-products-suggestions",
    ),
    path(
        "products/<uuid:product_id>/",
        PublicProductDetailView.as_view(),
        name="public-product-detail",
    ),
]
