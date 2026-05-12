"""
Envelope middleware — wraps all API responses in a consistent envelope format.

Response format:
{
    "success": true/false,
    "data": <payload>,
    "message": "Success" | "<error description>",
    "meta": <pagination metadata | null>,
    "requestId": "<uuid v4>",
    "timestamp": "<ISO 8601>"
}

This middleware intercepts responses and adds requestId + timestamp.
The actual envelope wrapping is done by response helpers (success_response, error_response).
"""

import json
import uuid as uuid_mod
from datetime import datetime, timezone

from fastapi import Request
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import Response


class EnvelopeMiddleware(BaseHTTPMiddleware):
    """
    Middleware that injects `requestId` and `timestamp` into JSON responses.

    Works with the response helpers that already produce the envelope structure.
    For non-JSON responses (static files, health checks), passes through unchanged.
    """

    async def dispatch(self, request: Request, call_next) -> Response:
        request_id = str(uuid_mod.uuid4())
        timestamp = datetime.now(timezone.utc).isoformat()

        # Store on request state for access in route handlers
        request.state.request_id = request_id
        request.state.timestamp = timestamp

        try:
            response = await call_next(request)
        except Exception as exc:
            # If the route/dependency raises, return a proper 500 with details
            import traceback
            traceback.print_exc()
            error_body = json.dumps({
                "success": False,
                "data": None,
                "message": f"Internal server error: {type(exc).__name__}: {exc}",
                "meta": None,
                "requestId": request_id,
                "timestamp": timestamp,
            }).encode("utf-8")
            return Response(
                content=error_body,
                status_code=500,
                media_type="application/json",
            )

        # Only modify JSON responses
        content_type = response.headers.get("content-type", "")
        if "application/json" not in content_type:
            return response

        # Read the response body
        body_bytes = b""
        async for chunk in response.body_iterator:
            if isinstance(chunk, bytes):
                body_bytes += chunk
            else:
                body_bytes += chunk.encode("utf-8")

        # Try to inject requestId and timestamp
        try:
            body = json.loads(body_bytes)
            if isinstance(body, dict):
                body["requestId"] = request_id
                body["timestamp"] = timestamp
            modified_body = json.dumps(body).encode("utf-8")
        except (json.JSONDecodeError, UnicodeDecodeError):
            modified_body = body_bytes

        # Build new response — do NOT pass old headers to avoid stale content-length
        return Response(
            content=modified_body,
            status_code=response.status_code,
            media_type="application/json",
        )
