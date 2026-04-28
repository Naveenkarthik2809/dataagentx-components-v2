import threading
from datetime import datetime, timedelta

import jwt
import requests

from app.core.auth.provider import UserContext


class KeycloakAuthProvider:
    """Validates JWT tokens via Keycloak's JWKS endpoint with key caching."""

    def __init__(self, server_url: str, realm: str, client_id: str, client_secret: str = ""):
        self._server_url = server_url
        self._realm = realm
        self._client_id = client_id
        self._client_secret = client_secret
        self._jwks_cache: dict = {}
        self._jwks_cache_expiry: datetime | None = None
        self._jwks_lock = threading.Lock()
        self._jwks_cache_ttl = timedelta(hours=1)

    def health_check(self) -> bool:
        try:
            url = f"{self._server_url}/realms/{self._realm}"
            resp = requests.get(url, timeout=5)
            return resp.status_code == 200
        except Exception:
            return False

    def validate_token(self, token: str) -> UserContext:
        unverified_header = jwt.get_unverified_header(token)
        kid = unverified_header.get("kid")

        signing_key = self._get_signing_key(kid)
        if signing_key is None:
            self._refresh_jwks_cache()
            signing_key = self._get_signing_key(kid)
            if signing_key is None:
                raise jwt.InvalidTokenError(f"Unknown key ID: {kid}")

        payload = jwt.decode(
            token,
            signing_key,
            algorithms=["RS256"],
            audience=self._client_id,
            issuer=f"{self._server_url}/realms/{self._realm}",
        )

        realm_access = payload.get("realm_access", {})
        resource_access = payload.get("resource_access", {})
        client_roles = resource_access.get(self._client_id, {}).get("roles", [])

        return UserContext(
            user_id=payload["sub"],
            workspace_id=payload.get("workspace_id", ""),
            roles=realm_access.get("roles", []),
            permissions=client_roles,
        )

    def refresh_token(self, refresh_token: str) -> str:
        url = f"{self._server_url}/realms/{self._realm}/protocol/openid-connect/token"
        resp = requests.post(
            url,
            data={
                "grant_type": "refresh_token",
                "refresh_token": refresh_token,
                "client_id": self._client_id,
                "client_secret": self._client_secret,
            },
            timeout=10,
        )
        resp.raise_for_status()
        return resp.json()["access_token"]

    def revoke_token(self, token: str) -> None:
        url = f"{self._server_url}/realms/{self._realm}/protocol/openid-connect/revoke"
        requests.post(
            url,
            data={
                "token": token,
                "client_id": self._client_id,
                "client_secret": self._client_secret,
            },
            timeout=10,
        )

    def _get_signing_key(self, kid: str):
        self._ensure_jwks_cache()
        return self._jwks_cache.get(kid)

    def _ensure_jwks_cache(self) -> None:
        now = datetime.utcnow()
        if self._jwks_cache and self._jwks_cache_expiry and now < self._jwks_cache_expiry:
            return
        self._refresh_jwks_cache()

    def _refresh_jwks_cache(self) -> None:
        with self._jwks_lock:
            url = (
                f"{self._server_url}/realms/{self._realm}"
                f"/protocol/openid-connect/certs"
            )
            resp = requests.get(url, timeout=10)
            resp.raise_for_status()
            jwks = resp.json()
            self._jwks_cache.clear()
            for key_data in jwks.get("keys", []):
                kid = key_data["kid"]
                public_key = jwt.algorithms.RSAAlgorithm.from_jwk(key_data)
                self._jwks_cache[kid] = public_key
            self._jwks_cache_expiry = datetime.utcnow() + self._jwks_cache_ttl
