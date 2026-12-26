"""Reusable Geoapify API client with strict validation, caching & credit tracking."""
import hashlib
import json
import logging
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone

from django.conf import settings
from django.core.cache import cache

from common.geo import haversine_km

logger = logging.getLogger(__name__)

GEOAPIFY_BASE = "https://api.geoapify.com/v1"
ALLOWED_ROUTING_MODES = {"drive", "walk", "bicycle", "scooter", "truck"}


class GeoapifyError(Exception):
    def __init__(self, message: str, status_code: int = 502):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def validate_coordinates(lat, lon) -> tuple[float, float]:
    try:
        lat_f = float(lat)
        lon_f = float(lon)
    except (TypeError, ValueError) as exc:
        raise GeoapifyError("Coordinates must be valid numbers.", status_code=400) from exc
    if not (-90.0 <= lat_f <= 90.0 and -180.0 <= lon_f <= 180.0):
        raise GeoapifyError(
            "Latitude must be between -90 and 90, and longitude between -180 and 180.",
            status_code=400,
        )
    return lat_f, lon_f


def _credit_cache_key() -> str:
    return f"geoapify:credits:{datetime.now(timezone.utc).strftime('%Y-%m-%d')}"


def get_daily_credit_usage() -> dict:
    used = int(cache.get(_credit_cache_key(), 0) or 0)
    limit = int(getattr(settings, "GEOAPIFY_DAILY_CREDIT_LIMIT", 3000))
    return {
        "date_utc": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "credits_used": used,
        "daily_limit": limit,
        "remaining": max(0, limit - used),
    }


def _increment_credit_usage(cost: int = 1) -> None:
    key = _credit_cache_key()
    current = int(cache.get(key, 0) or 0)
    cache.set(key, current + cost, timeout=172800)


def _hash_key(prefix: str, raw: str) -> str:
    digest = hashlib.sha256(raw.encode("utf-8")).hexdigest()[:32]
    return f"geoapify:{prefix}:{digest}"


def _geoapify_get(path: str, params: dict) -> dict:
    api_key = (getattr(settings, "GEOAPIFY_API_KEY", "") or "").strip()
    if not api_key or api_key == "your_geoapify_api_key":
        raise GeoapifyError(
            "Geoapify API key is not configured on the backend server. Add GEOAPIFY_API_KEY to .env.",
            status_code=503,
        )

    usage = get_daily_credit_usage()
    if usage["credits_used"] >= usage["daily_limit"]:
        raise GeoapifyError(
            "Daily Geoapify free-tier credit limit reached. Please try again tomorrow or enter coordinates manually.",
            status_code=429,
        )

    query = urllib.parse.urlencode({**params, "apiKey": api_key})
    url = f"{GEOAPIFY_BASE}{path}?{query}"
    timeout = int(getattr(settings, "GEOAPIFY_TIMEOUT_SECONDS", 8))

    req = urllib.request.Request(url, headers={"Accept": "application/json"}, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        _increment_credit_usage(1)
        return payload
    except urllib.error.HTTPError as exc:
        if exc.code in (401, 403):
            logger.error("Geoapify authentication failure (HTTP %s)", exc.code)
            raise GeoapifyError("Invalid or unauthorized Geoapify API key.", status_code=502) from exc
        if exc.code == 429:
            logger.warning("Geoapify rate limit/quota hit (HTTP 429)")
            raise GeoapifyError(
                "Location service rate limit reached. Please wait a moment and retry.",
                status_code=429,
            ) from exc
        logger.error("Geoapify HTTP error %s on %s", exc.code, path)
        raise GeoapifyError("Location service returned an error.", status_code=502) from exc
    except (TimeoutError, urllib.error.URLError) as exc:
        reason = getattr(exc, "reason", None)
        if isinstance(exc, TimeoutError) or isinstance(reason, TimeoutError):
            raise GeoapifyError("Location service request timed out.", status_code=504) from exc
        raise GeoapifyError("Could not reach the location service.", status_code=502) from exc
    except (ValueError, UnicodeDecodeError) as exc:
        raise GeoapifyError("Received an invalid response from the location service.", status_code=502) from exc


def _normalize_place(item: dict) -> dict:
    return {
        "place_id": item.get("place_id", ""),
        "formatted": item.get("formatted", ""),
        "address_line1": item.get("address_line1", ""),
        "address_line2": item.get("address_line2", ""),
        "street": item.get("street", ""),
        "city": item.get("city") or item.get("county") or "",
        "state": item.get("state", ""),
        "postcode": item.get("postcode", ""),
        "country": item.get("country", ""),
        "lat": item.get("lat"),
        "lon": item.get("lon"),
    }


def geocode_address(text: str, *, limit: int = 5, lang: str = "en") -> list[dict]:
    cleaned = (text or "").strip()
    if len(cleaned) < 2:
        raise GeoapifyError("Address query must be at least 2 characters.", status_code=400)
    limit = max(1, min(10, int(limit)))

    cache_key = _hash_key("geocode", f"{cleaned.lower()}|{limit}|{lang}")
    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    data = _geoapify_get(
        "/geocode/search",
        {"text": cleaned, "limit": limit, "lang": lang, "format": "json"},
    )
    results = [_normalize_place(item) for item in data.get("results", []) if item.get("lat") is not None]
    ttl = int(getattr(settings, "GEOAPIFY_GEOCODE_CACHE_TTL", 86400))
    cache.set(cache_key, results, timeout=ttl)
    return results


def autocomplete_address(text: str, *, limit: int = 5, lang: str = "en") -> list[dict]:
    cleaned = (text or "").strip()
    if len(cleaned) < 3:
        return []
    limit = max(1, min(8, int(limit)))

    cache_key = _hash_key("auto", f"{cleaned.lower()}|{limit}|{lang}")
    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    data = _geoapify_get(
        "/geocode/autocomplete",
        {"text": cleaned, "limit": limit, "lang": lang, "format": "json"},
    )
    results = [_normalize_place(item) for item in data.get("results", []) if item.get("lat") is not None]
    ttl = int(getattr(settings, "GEOAPIFY_GEOCODE_CACHE_TTL", 86400))
    cache.set(cache_key, results, timeout=ttl)
    return results


def reverse_geocode(lat, lon, *, lang: str = "en") -> dict | None:
    lat_f, lon_f = validate_coordinates(lat, lon)
    cache_key = _hash_key("rev", f"{round(lat_f, 5)}|{round(lon_f, 5)}|{lang}")
    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    data = _geoapify_get(
        "/geocode/reverse",
        {"lat": round(lat_f, 6), "lon": round(lon_f, 6), "lang": lang, "format": "json"},
    )
    raw_results = data.get("results", [])
    result = _normalize_place(raw_results[0]) if raw_results else None
    if result is not None:
        ttl = int(getattr(settings, "GEOAPIFY_GEOCODE_CACHE_TTL", 86400))
        cache.set(cache_key, result, timeout=ttl)
    return result


def calculate_route(
    *,
    origin_lat,
    origin_lon,
    dest_lat,
    dest_lon,
    mode: str = "drive",
) -> dict:
    o_lat, o_lon = validate_coordinates(origin_lat, origin_lon)
    d_lat, d_lon = validate_coordinates(dest_lat, dest_lon)
    clean_mode = (mode or "drive").strip().lower()
    if clean_mode not in ALLOWED_ROUTING_MODES:
        raise GeoapifyError(
            f"Invalid travel mode. Allowed: {', '.join(sorted(ALLOWED_ROUTING_MODES))}.",
            status_code=400,
        )

    cache_key = _hash_key(
        "route",
        f"{round(o_lat, 4)},{round(o_lon, 4)}|{round(d_lat, 4)},{round(d_lon, 4)}|{clean_mode}",
    )
    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    waypoints = f"{o_lat},{o_lon}|{d_lat},{d_lon}"
    data = _geoapify_get(
        "/routing",
        {"waypoints": waypoints, "mode": clean_mode, "format": "geojson", "units": "metric"},
    )
    features = data.get("features") or []
    if not features:
        raise GeoapifyError("No route found between the specified locations.", status_code=404)

    feature = features[0]
    props = feature.get("properties") or {}
    distance_m = props.get("distance")
    duration_s = props.get("time")

    # Convert GeoJSON [lon, lat] coordinate arrays into Leaflet [lat, lon] pairs
    geom = feature.get("geometry") or {}
    geom_coords = geom.get("coordinates") or []
    leaflet_coords = []
    if geom.get("type") == "MultiLineString":
        for line in geom_coords:
            for pt in line:
                if len(pt) >= 2:
                    leaflet_coords.append([pt[1], pt[0]])
    elif geom.get("type") == "LineString":
        for pt in geom_coords:
            if len(pt) >= 2:
                leaflet_coords.append([pt[1], pt[0]])

    route = {
        "mode": clean_mode,
        "origin": {"lat": o_lat, "lon": o_lon},
        "destination": {"lat": d_lat, "lon": d_lon},
        "distance_km": round(float(distance_m) / 1000.0, 2)
        if distance_m is not None
        else round(haversine_km(o_lat, o_lon, d_lat, d_lon), 2),
        "duration_minutes": round(float(duration_s) / 60.0, 1) if duration_s is not None else None,
        "coordinates": leaflet_coords,
        "geojson": feature,
        "cached_at": datetime.now(timezone.utc).isoformat(),
    }
    ttl = int(getattr(settings, "GEOAPIFY_ROUTE_CACHE_TTL", 600))
    cache.set(cache_key, route, timeout=ttl)
    return route
