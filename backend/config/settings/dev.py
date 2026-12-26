"""Local development Django settings."""
import os

from .base import *  # noqa: F401, F403

DEBUG = True

if not SECRET_KEY:  # noqa: F405
    SECRET_KEY = os.environ.get(
        "DJANGO_SECRET_KEY",
        "dev-only-insecure-secret-key-change-via-env-before-deploy-1234567890",
    )

ALLOWED_HOSTS = ALLOWED_HOSTS or ["localhost", "127.0.0.1"]  # noqa: F405
EMAIL_BACKEND = os.environ.get(
    "EMAIL_BACKEND",
    "django.core.mail.backends.console.EmailBackend",
)
