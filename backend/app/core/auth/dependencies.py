"""
Auth dependencies for FastAPI — injectable via Depends().

Provides:
    - get_current_user: Validates JWT, returns UserContext
    - get_optional_user: Returns UserContext or None (for optional auth)

The auth provider is resolved via a factory function, making it swappable
for testing or alternative auth backends (plug in / plug out).
"""

from functools import lru_cache
from typing import Optional

import jwt
import requests as req_lib
from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.config.settings import settings
from app.core.auth.keycloak import KeycloakAuthProvider
from app.core.auth.provider import AuthProvider, UserContext

_bearer = HTTPBearer(auto_error=False)

EXEMPT_PATHS = {
    "/health/live",
    "/health/ready",
    "/api/docs",
    "/api/redoc",
    "/api/schema",
    "/api/v1/system/metadata",
    "/openapi.json",
}


@lru_cache
def _get_auth_provider() -> AuthProvider:
    """
    Factory for the auth provider — swap implementation here.
    Currently returns Keycloak; can be replaced with a mock for testing.
    """
    return KeycloakAuthProvider(
        server_url=settings.keycloak_server_url,
        realm=settings.keycloak_realm,
        client_id=settings.keycloak_client_id,
        client_secret=settings.keycloak_client_secret,
        frontend_client_id=settings.keycloak_frontend_client_id,
    )


def get_auth_provider() -> AuthProvider:
    """Dependency that returns the current auth provider (overridable in tests)."""
    return _get_auth_provider()


def get_current_user(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
    auth_provider: AuthProvider = Depends(get_auth_provider),
) -> UserContext:
    """
    Validate JWT and return authenticated UserContext.
    Raises 401 if token is missing, invalid, or expired.
    Exempt paths (health, docs) return None.

    Supports token from:
    1. Authorization: Bearer <token> header (standard)
    2. ?token=<token> query parameter (for SSE/EventSource which can't set headers)
    """
    import sys
    path = request.url.path
    if any(path.startswith(ep) for ep in EXEMPT_PATHS):
        return None  # type: ignore[return-value]

    # Try Authorization header first
    token = None
    if credentials and credentials.credentials:
        token = credentials.credentials

    # Fallback: read token from query parameter (for SSE streams)
    if not token:
        token = request.query_params.get("token")

    if not token:
        raise HTTPException(status_code=401, detail="Missing or invalid Authorization header")

    try:
        result = auth_provider.validate_token(token)
        return result
    except (req_lib.ConnectionError, req_lib.Timeout) as exc:
        raise HTTPException(status_code=503, detail="Authentication service unavailable")
    except (jwt.ExpiredSignatureError, jwt.InvalidTokenError) as exc:
        raise HTTPException(status_code=401, detail=f"Invalid token: {exc}")
    except Exception as exc:
        raise HTTPException(status_code=401, detail=f"Authentication failed: {exc}")


def get_optional_user(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
    auth_provider: AuthProvider = Depends(get_auth_provider),
) -> Optional[UserContext]:
    """Return UserContext if valid token present, None otherwise (no error)."""
    if credentials is None or not credentials.credentials:
        return None
    try:
        return auth_provider.validate_token(credentials.credentials)
    except Exception:
        return None
