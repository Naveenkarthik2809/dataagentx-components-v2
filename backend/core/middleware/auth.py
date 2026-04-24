# core/middleware/auth.py
import json
from django.http import JsonResponse
from core.auth.manager import AuthManager


class AuthenticationMiddleware:
    """
    Intercepts all requests and validates Bearer token via AuthManager.
    Attaches UserContext to request on success.
    """

    EXEMPT_PATHS = [
        "/health/live",
        "/health/ready",
        "/api/docs/",
        "/api/schema/",
        "/api/v1/system/metadata",
    ]

    def __init__(self, get_response):
        self.get_response = get_response
        self._auth_manager: AuthManager | None = None

    def _get_auth_manager(self) -> AuthManager:
        """Lazy-load AuthManager from provider config."""
        if self._auth_manager is None:
            from django.conf import settings
            self._auth_manager = AuthManager.from_config(
                settings.PROVIDER_CONFIG["auth"]
            )
        return self._auth_manager

    def __call__(self, request):
        """
        Process incoming request.

        Preconditions:
          - request is a valid Django HttpRequest

        Postconditions:
          - If path is exempt: request proceeds without auth check
          - If valid Bearer token: request.user_context is set, request proceeds
          - If missing/invalid token: returns 401 JSON response
          - If auth service unreachable: returns 503 JSON response
        """
        # Check exempt paths
        if self._is_exempt(request.path):
            return self.get_response(request)

        # Extract Bearer token
        auth_header = request.META.get("HTTP_AUTHORIZATION", "")
        if not auth_header.startswith("Bearer "):
            return self._error_response(401, "Missing or invalid Authorization header")

        token = auth_header[7:]  # Strip "Bearer "

        try:
            auth_manager = self._get_auth_manager()
            user_context = auth_manager.validate_token(token)
            request.user_context = user_context
        except Exception as e:
            if self._is_service_unavailable(e):
                return self._error_response(503, "Authentication service unavailable")
            return self._error_response(401, f"Invalid token: {e}")

        return self.get_response(request)

    def _is_exempt(self, path: str) -> bool:
        """Check if path is exempt from authentication."""
        return any(path.startswith(exempt) for exempt in self.EXEMPT_PATHS)

    def _is_service_unavailable(self, error: Exception) -> bool:
        """Determine if error indicates auth service is unreachable."""
        import requests as req_lib
        return isinstance(error, (req_lib.ConnectionError, req_lib.Timeout))

    def _error_response(self, status_code: int, message: str) -> JsonResponse:
        """Return standardized error response."""
        return JsonResponse(
            {
                "success": False,
                "data": None,
                "message": message,
                "metadata": None,
            },
            status=status_code,
        )
