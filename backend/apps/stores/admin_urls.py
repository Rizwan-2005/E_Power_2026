from django.urls import path

from .views import (
    AdminStoreApproveView,
    AdminStoreListView,
    AdminStoreRejectView,
    AdminStoreSuspendView,
)

urlpatterns = [
    path("stores/", AdminStoreListView.as_view(), name="admin-stores-list"),
    path("stores/<uuid:store_id>/approve/", AdminStoreApproveView.as_view(), name="admin-stores-approve"),
    path("stores/<uuid:store_id>/reject/", AdminStoreRejectView.as_view(), name="admin-stores-reject"),
    path("stores/<uuid:store_id>/suspend/", AdminStoreSuspendView.as_view(), name="admin-stores-suspend"),
]
