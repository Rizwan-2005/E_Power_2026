"""JWT authentication middleware for Django Channels WebSocket handshakes."""
from urllib.parse import parse_qs

from channels.db import database_sync_to_async
from channels.middleware import BaseMiddleware
from django.contrib.auth.models import AnonymousUser
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import AccessToken

from apps.accounts.models import User


@database_sync_to_async
def _get_user_from_token(raw_token: str):
    if not raw_token:
        return AnonymousUser()
    try:
        token = AccessToken(raw_token)
        user_id = token.get("user_id")
        return (
            User.objects.select_related("customer_profile", "vendor_profile", "delivery_profile")
            .filter(pk=user_id, is_active=True)
            .first()
            or AnonymousUser()
        )
    except (TokenError, Exception):  # noqa: BLE001
        return AnonymousUser()


class JWTQueryAuthMiddleware(BaseMiddleware):
    async def __call__(self, scope, receive, send):
        query_string = scope.get("query_string", b"").decode("utf-8")
        params = parse_qs(query_string)
        raw_token = (params.get("token") or [""])[0]
        scope["user"] = await _get_user_from_token(raw_token)
        return await super().__call__(scope, receive, send)
