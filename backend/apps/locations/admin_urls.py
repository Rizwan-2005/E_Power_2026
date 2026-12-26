from django.urls import path

from .views import AdminGeoapifyUsageView

urlpatterns = [
    path("location/usage/", AdminGeoapifyUsageView.as_view(), name="admin-location-usage"),
]
