"""Shared pytest fixtures keeping DRF throttle cache isolated per test."""
import pytest
from django.core.cache import cache


@pytest.fixture(autouse=True)
def clear_throttle_cache():
    cache.clear()
    yield
    cache.clear()
