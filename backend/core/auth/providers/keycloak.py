# core/auth/providers/keycloak.py
import jwt
import requests
import threading
from datetime import datetime, timedelta
from core.auth.provider import AuthProvider, UserContext


class KeycloakAuthProvider(AuthProvider):
    """
    Concrete AuthProvider that validates JWT tokens via Keycloak's JWKS endpoint.
    Implements JWKS key caching with automatic refresh on unknown key ID.
    """

    def __init__(self):
        self._server_url: str = ""
        self._realm: str = ""
        self._client_id: str = ""
        self._client_secret: str = ""
        self._jwks_cache: dict = {}
        self._jwks_cache_expiry: datetime | None = None
        self._jwks_lock = threading.Lock()
        self._jwks_cache_ttl = timedelta(hours=1)

    def initialize(self, config: dict) -> None:
        """
        Initialize with Keycloak connection config.
        Config keys: server_url, realm, client_id, client_secret
        """
        self._server_url = config["server_url"]
        self._realm = config["realm"]
        self._client_id = config["client_id"]
        self._client_secret = config.get("client_secret", "")

    def health_check(self) -> bool:
        """Verify connectivity to Keycloak server."""
        try:
            url = f"{self._server_url}/realms/{self._realm}"
            resp = requests.get(url, timeout=5)
            return resp.status_code == 200
        except Exception:
            return False

    def shutdown(self) -> None:
        """Clear cached JWKS keys."""
        self._jwks_cache.clear()
        self._jwks_cache_expiry = None

    def validate_token(self, token: str) -> UserContext:
        """
        Validate JWT token against Keycloak's JWKS endpoint.

        Preconditions:
          - token is a non-empty string (JWT format)
          - Keycloak server is reachable

        Postconditions:
          - Returns UserContext with user_id, workspace_id, roles, permissions
          - Raises jwt.ExpiredSignatureError if token is expired
          - Raises jwt.InvalidTokenError if token signature is invalid
          - Refreshes JWKS cache if key ID not found (one retry)
        """
        # Decode header to get key ID
        unverified_header = jwt.get_unverified_header(token)
        kid = unverified_header.get("kid")

        # Get signing key from JWKS cache
        signing_key = self._get_signing_key(kid)
        if signing_key is None:
            # Key not in cache — refresh and retry once
            self._refresh_jwks_cache()
            signing_key = self._get_signing_key(kid)
            if signing_key is None:
                raise jwt.InvalidTokenError(f"Unknown key ID: {kid}")

        # Decode and validate token
        payload = jwt.decode(
            token,
            signing_key,
            algorithms=["RS256"],
            audience=self._client_id,
            issuer=f"{self._server_url}/realms/{self._realm}",
        )

        # Extract user context from Keycloak token claims
        realm_access = payload.get("realm_access", {})
        resource_access = payload.get("resource_access", {})
        client_roles = resource_access.get(self._client_id, {}).get("roles", [])

        return UserContext(
            user_id=payload["sub"],
            workspace_id=payload.get("workspace_id", ""),
            roles=realm_access.get("roles", []),
            permissions=client_roles,
        )

    def check_permission(self, user_ctx: UserContext, resource: str, action: str) -> bool:
        """Check RBAC permission based on roles/permissions in UserContext."""
        permission_string = f"{resource}:{action}"
        # Admin role has all permissions
        if "admin" in user_ctx.roles:
            return True
        return permission_string in user_ctx.permissions

    def get_workspace_roles(self, user_id: str, workspace_id: str) -> list[str]:
        """Query WorkspaceMember model for user's roles in workspace."""
        from workspaces.models import WorkspaceMember
        members = WorkspaceMember.objects.filter(
            user_id=user_id, workspace_id=workspace_id
        )
        return [m.role for m in members]

    def refresh_token(self, refresh_token: str) -> str:
        """Exchange refresh token for new access token via Keycloak token endpoint."""
        url = f"{self._server_url}/realms/{self._realm}/protocol/openid-connect/token"
        resp = requests.post(url, data={
            "grant_type": "refresh_token",
            "refresh_token": refresh_token,
            "client_id": self._client_id,
            "client_secret": self._client_secret,
        }, timeout=10)
        resp.raise_for_status()
        return resp.json()["access_token"]

    def revoke_token(self, token: str) -> None:
        """Revoke token via Keycloak's revocation endpoint."""
        url = f"{self._server_url}/realms/{self._realm}/protocol/openid-connect/revoke"
        requests.post(url, data={
            "token": token,
            "client_id": self._client_id,
            "client_secret": self._client_secret,
        }, timeout=10)

    def _get_signing_key(self, kid: str) -> bytes | None:
        """Get signing key from JWKS cache by key ID."""
        self._ensure_jwks_cache()
        return self._jwks_cache.get(kid)

    def _ensure_jwks_cache(self) -> None:
        """Populate JWKS cache if empty or expired."""
        now = datetime.utcnow()
        if self._jwks_cache and self._jwks_cache_expiry and now < self._jwks_cache_expiry:
            return
        self._refresh_jwks_cache()

    def _refresh_jwks_cache(self) -> None:
        """Fetch JWKS from Keycloak and rebuild cache."""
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
