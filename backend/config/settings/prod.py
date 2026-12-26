"""Production Django settings with strict security enforcement."""
import os

from django.core.exceptions import ImproperlyConfigured

from .base import *  # noqa: F401, F403

DEBUG = False

if not SECRET_KEY or len(SECRET_KEY) < 32:  # noqa: F405
    raise ImproperlyConfigured("DJANGO_SECRET_KEY must be set (>= 32 chars) in production.")

if DB_ENGINE != "mysql":  # noqa: F405
    raise ImproperlyConfigured("Production environment must use MySQL 8 (DB_ENGINE=mysql).")

if USE_IN_MEMORY_CHANNELS:  # noqa: F405
    raise ImproperlyConfigured("Production environment must use Redis for Channels.")

# Security headers & HTTPS
SECURE_SSL_REDIRECT = env_bool("SECURE_SSL_REDIRECT", True)  # noqa: F405
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
JWT_COOKIE_SECURE = True
SECURE_HSTS_SECONDS = int(os.environ.get("SECURE_HSTS_SECONDS", "31536000"))  # noqa: F405
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = "DENY"
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")

HEALTH_REQUIRE_REDIS = True
