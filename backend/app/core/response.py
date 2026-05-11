"""
Response helpers — produce consistent API envelope responses.

All responses follow the format:
{
    "success": true/false,
    "data": <payload | null>,
    "message": "<description>",
    "meta": <PaginationMeta dict | null>,
    "requestId": "<injected by middleware>",
    "timestamp": "<injected by middleware>"
}

Usage:
    from app.core.response import success_response, error_response

    return success_response(data=items, meta=pagination_meta.to_dict())
    return error_response(message="Not found", status_code=404)
"""

from typing import Any, Optional

from fastapi.responses import JSONResponse


def success_response(
    data: Any = None,
    message: str = "Success",
    meta: Optional[dict] = None,
    status_code: int = 200,
) -> JSONResponse:
    """Return a successful API envelope response."""
    return JSONResponse(
        status_code=status_code,
        content={
            "success": True,
            "data": data,
            "message": message,
            "meta": meta,
        },
    )


def error_response(
    message: str = "Error",
    data: Any = None,
    meta: Optional[dict] = None,
    status_code: int = 400,
) -> JSONResponse:
    """Return an error API envelope response."""
    return JSONResponse(
        status_code=status_code,
        content={
            "success": False,
            "data": data,
            "message": message,
            "meta": meta,
        },
    )


def validation_error_response(errors: dict[str, str], status_code: int = 422) -> JSONResponse:
    """Return a validation error response with field-level details."""
    return JSONResponse(
        status_code=status_code,
        content={
            "success": False,
            "data": errors,
            "message": "Validation failed",
            "meta": None,
        },
    )
