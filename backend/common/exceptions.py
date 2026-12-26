"""Global DRF exception handler producing consistent error envelopes."""
import logging

from django.conf import settings
from django.core.exceptions import PermissionDenied, ValidationError as DjangoValidationError
from django.db import IntegrityError
from django.http import Http404
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler

logger = logging.getLogger(__name__)


def _extract_message(detail, default_message: str) -> str:
    if isinstance(detail, str):
        return detail
    if isinstance(detail, dict):
        if "detail" in detail and isinstance(detail["detail"], str):
            return detail["detail"]
        return default_message
    if isinstance(detail, list) and detail:
        first = detail[0]
        return first if isinstance(first, str) else default_message
    return default_message


def custom_exception_handler(exc, context):
    if isinstance(exc, DjangoValidationError):
        errors = exc.message_dict if hasattr(exc, "message_dict") else {"non_field_errors": exc.messages}
        return Response(
            {"success": False, "message": "Validation failed", "errors": errors},
            status=status.HTTP_400_BAD_REQUEST,
        )

    if isinstance(exc, IntegrityError):
        logger.warning("Database integrity error in %s", context.get("view"))
        return Response(
            {"success": False, "message": "A database constraint was violated."},
            status=status.HTTP_409_CONFLICT,
        )

    if isinstance(exc, Http404):
        return Response(
            {"success": False, "message": "Resource not found."},
            status=status.HTTP_404_NOT_FOUND,
        )

    if isinstance(exc, PermissionDenied):
        return Response(
            {"success": False, "message": "You do not have permission to perform this action."},
            status=status.HTTP_403_FORBIDDEN,
        )

    response = drf_exception_handler(exc, context)
    if response is not None:
        raw_data = response.data
        message = _extract_message(raw_data, "Request failed")
        payload = {"success": False, "message": message}
        if isinstance(raw_data, dict) and set(raw_data.keys()) != {"detail"}:
            payload["errors"] = raw_data
        elif isinstance(raw_data, list):
            payload["errors"] = {"non_field_errors": raw_data}
        response.data = payload
        return response

    logger.exception("Unhandled server exception in %s", context.get("view"))
    message = str(exc) if settings.DEBUG else "An unexpected server error occurred."
    return Response(
        {"success": False, "message": message},
        status=status.HTTP_500_INTERNAL_SERVER_ERROR,
    )
