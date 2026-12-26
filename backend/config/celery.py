"""Celery application instance for HyperLocal."""
import os

from celery import Celery

env = os.environ.get("DJANGO_ENV", "dev").lower()
default_settings = "config.settings.prod" if env == "prod" else "config.settings.dev"
os.environ.setdefault("DJANGO_SETTINGS_MODULE", default_settings)

app = Celery("hyperlocal")
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()
