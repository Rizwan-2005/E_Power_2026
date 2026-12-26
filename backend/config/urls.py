"""Root URL configuration for HyperLocal."""
from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

from common.views import api_root_view, health_check_view

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", health_check_view, name="health-check"),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger-ui"),
    path("api/v1/", api_root_view, name="api-v1-root"),
    path("api/v1/auth/", include("apps.accounts.urls")),
    path("api/v1/", include("apps.catalog.urls")),
    path("api/v1/", include("apps.stores.urls")),
    path("api/v1/", include("apps.addresses.urls")),
    path("api/v1/", include("apps.cart.urls")),
    path("api/v1/", include("apps.orders.urls")),
    path("api/v1/", include("apps.payments.urls")),
    path("api/v1/", include("apps.notifications.urls")),
    path("api/v1/", include("apps.locations.urls")),
    path("api/v1/vendor/", include("apps.stores.vendor_urls")),
    path("api/v1/vendor/", include("apps.catalog.vendor_urls")),
    path("api/v1/vendor/", include("apps.orders.vendor_urls")),
    path("api/v1/delivery/", include("apps.deliveries.urls")),
    path("api/v1/admin/", include("apps.accounts.admin_urls")),
    path("api/v1/admin/", include("apps.catalog.admin_urls")),
    path("api/v1/admin/", include("apps.stores.admin_urls")),
    path("api/v1/admin/", include("apps.orders.admin_urls")),
    path("api/v1/admin/", include("apps.deliveries.admin_urls")),
    path("api/v1/admin/", include("apps.finance.admin_urls")),
    path("api/v1/admin/", include("apps.promotions.admin_urls")),
    path("api/v1/admin/", include("apps.locations.admin_urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
