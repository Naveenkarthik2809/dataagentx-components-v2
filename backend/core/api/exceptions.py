# core/api/exceptions.py
from rest_framework.views import exception_handler
from core.api.response import ResponseEnvelope


def custom_exception_handler(exc, context):
    """
    Custom DRF exception handler that wraps all exceptions in ResponseEnvelope format.

    Catches DRF and Django exceptions, formats them using the standardized
    envelope so error responses are consistent with success responses.
    """
    response = exception_handler(exc, context)
    if response is not None:
        envelope, _ = ResponseEnvelope.error(
            message=str(exc.detail) if hasattr(exc, "detail") else str(exc),
            data=response.data if hasattr(response, "data") else None,
            status_code=response.status_code,
        )
        response.data = envelope
    return response
