from django.contrib import admin

from .models import Category, Inventory, Product, ProductImage, StockMovement


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ("name", "slug", "category_type", "is_active", "sort_order")
    list_filter = ("category_type", "is_active")
    search_fields = ("name", "slug")


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = ("name", "sku", "store", "price", "is_active")
    list_filter = ("is_active", "is_featured")
    search_fields = ("name", "sku", "store__name")


admin.site.register(ProductImage)
admin.site.register(Inventory)
admin.site.register(StockMovement)
