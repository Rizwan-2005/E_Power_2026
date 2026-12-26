from django.urls import path

from .views import AdminCategoryDetailView, AdminCategoryListCreateView

urlpatterns = [
    path("categories/", AdminCategoryListCreateView.as_view(), name="admin-categories-list"),
    path(
        "categories/<uuid:category_id>/",
        AdminCategoryDetailView.as_view(),
        name="admin-categories-detail",
    ),
]
