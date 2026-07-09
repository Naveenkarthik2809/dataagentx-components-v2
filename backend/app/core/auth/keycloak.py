import threading
from datetime import datetime, timedelta

import jwt
import requests

from app.config.settings import settings
from app.core.auth.provider import UserContext


class KeycloakAuthProvider:
    """Validates JWT tokens via Keycloak's JWKS endpoint with key caching."""

    def __init__(self, server_url: str, realm: str, client_id: str, client_secret: str = "", frontend_client_id: str = ""):
        self._server_url = server_url
        self._realm = realm
        self._client_id = client_id
        self._client_secret = client_secret
        self._frontend_client_id = frontend_client_id
        self._accepted_audiences = [client_id]
        if frontend_client_id:
            self._accepted_audiences.append(frontend_client_id)
        # Also accept "account" which Keycloak includes by default
        self._accepted_audiences.append("account")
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
            audience=self._accepted_audiences,
            options={"verify_iss": False},
        )

        expected_issuer = f"{self._server_url}/realms/{self._realm}"
        accepted_issuers = {expected_issuer}

        if settings.debug:
            accepted_issuers.update(
                {
                    f"http://localhost:8080/realms/{self._realm}",
                    f"http://127.0.0.1:8080/realms/{self._realm}",
                }
            )

        # Also accept the external Keycloak URL as issuer (tokens are issued
        # with the public-facing hostname, but backend connects via internal URL)
        import os
        external_keycloak_url = os.environ.get("KEYCLOAK_EXTERNAL_URL", "")
        if external_keycloak_url:
            accepted_issuers.add(f"{external_keycloak_url.rstrip('/')}/realms/{self._realm}")
        # Also accept common external patterns based on KC_HOSTNAME
        kc_hostname = os.environ.get("KC_HOSTNAME", "")
        if kc_hostname:
            accepted_issuers.add(f"https://{kc_hostname}/realms/{self._realm}")

        token_issuer = payload.get("iss")
        if token_issuer not in accepted_issuers:
            raise jwt.InvalidIssuerError(f"Invalid issuer: {token_issuer}")

        realm_access = payload.get("realm_access", {})
        resource_access = payload.get("resource_access", {})
        # Accept permissions from both backend and frontend client roles
        client_roles = resource_access.get(self._client_id, {}).get("roles", [])
        if self._frontend_client_id:
            frontend_roles = resource_access.get(self._frontend_client_id, {}).get("roles", [])
            client_roles = list(set(client_roles + frontend_roles))

        return UserContext(
            user_id=payload["sub"],
            workspace_id=payload.get("workspace_id", ""),
            roles=realm_access.get("roles", []),
            permissions=client_roles,
            name=payload.get("name", ""),
            email=payload.get("email", ""),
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
