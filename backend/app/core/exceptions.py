"""
Exception handlers for FastAPI — converts exceptions into envelope responses.

Register these in main.py:
    from app.core.exceptions import register_exception_handlers
    register_exception_handlers(app)
"""

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError
from starlette.exceptions import HTTPException as StarletteHTTPException


def register_exception_handlers(app: FastAPI) -> None:
    """Register all custom exception handlers on the FastAPI app."""

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        """Handle Pydantic/FastAPI validation errors → 422 envelope."""
        errors = {}
        for error in exc.errors():
            # Build field path from loc (e.g., ["body", "name"] → "name")
            loc = error.get("loc", [])
            field_path = ".".join(str(part) for part in loc if part != "body")
            errors[field_path] = error.get("msg", "Invalid value")

        return JSONResponse(
            status_code=422,
            content={
                "success": False,
                "data": errors,
                "message": "Validation failed",
                "meta": None,
            },
        )

    @app.exception_handler(StarletteHTTPException)
    async def http_exception_handler(
        request: Request, exc: StarletteHTTPException
    ) -> JSONResponse:
        """Handle HTTPException → envelope format."""
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "success": False,
                "data": None,
                "message": str(exc.detail),
                "meta": None,
            },
        )

    @app.exception_handler(IntegrityError)
    async def integrity_error_handler(
        request: Request, exc: IntegrityError
    ) -> JSONResponse:
        """Handle SQLAlchemy IntegrityError (unique violations, FK violations) → 409."""
        detail = str(exc.orig) if exc.orig else str(exc)
        return JSONResponse(
            status_code=409,
            content={
                "success": False,
                "data": None,
                "message": f"Conflict: {detail}",
                "meta": None,
            },
        )

    @app.exception_handler(Exception)
    async def global_exception_handler(
        request: Request, exc: Exception
    ) -> JSONResponse:
        """Catch-all for unhandled exceptions → 500 envelope."""
        import traceback
        traceback.print_exc()
        return JSONResponse(
            status_code=500,
            content={
                "success": False,
                "data": None,
                "message": f"Internal server error: {type(exc).__name__}: {exc}",
                "meta": None,
            },
        )
