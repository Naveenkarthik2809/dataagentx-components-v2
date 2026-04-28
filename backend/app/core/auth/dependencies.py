from functools import lru_cache
from typing import Optional

import jwt
import requests as req_lib
from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.config.settings import settings
from app.core.auth.keycloak import KeycloakAuthProvider
from app.core.auth.provider import UserContext

_bearer = HTTPBearer(auto_error=False)

EXEMPT_PATHS = {
    "/health/live",
    "/health/ready",
    "/api/docs",
    "/api/schema",
    "/api/v1/system/metadata",
    "/openapi.json",
}


@lru_cache
def _get_keycloak_provider() -> KeycloakAuthProvider:
    return KeycloakAuthProvider(
        server_url=settings.keycloak_server_url,
        realm=settings.keycloak_realm,
        client_id=settings.keycloak_client_id,
        client_secret=settings.keycloak_client_secret,
    )


def get_current_user(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
) -> UserContext:
    path = request.url.path
    if any(path.startswith(ep) for ep in EXEMPT_PATHS):
        return None  # type: ignore[return-value]

    if credentials is None or not credentials.credentials:
        raise HTTPException(status_code=401, detail="Missing or invalid Authorization header")

    token = credentials.credentials
    try:
        provider = _get_keycloak_provider()
        return provider.validate_token(token)
    except (req_lib.ConnectionError, req_lib.Timeout):
        raise HTTPException(status_code=503, detail="Authentication service unavailable")
    except (jwt.ExpiredSignatureError, jwt.InvalidTokenError) as exc:
        raise HTTPException(status_code=401, detail=f"Invalid token: {exc}")
    except Exception as exc:
        raise HTTPException(status_code=401, detail=f"Authentication failed: {exc}")


def get_optional_user(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
) -> Optional[UserContext]:
    if credentials is None or not credentials.credentials:
        return None
    try:
        provider = _get_keycloak_provider()
        return provider.validate_token(credentials.credentials)
    except Exception:
        return None
