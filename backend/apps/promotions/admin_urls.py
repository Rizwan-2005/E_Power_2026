from django.urls import path

from .views import AdminCouponDetailView, AdminCouponListCreateView

urlpatterns = [
    path("coupons/", AdminCouponListCreateView.as_view(), name="admin-coupons-list"),
    path("coupons/<uuid:coupon_id>/", AdminCouponDetailView.as_view(), name="admin-coupons-detail"),
]
