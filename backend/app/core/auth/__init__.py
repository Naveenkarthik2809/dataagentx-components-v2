"""Auth module — exports dependencies and types."""

from app.core.auth.dependencies import get_current_user, get_optional_user, get_auth_provider
from app.core.auth.provider import AuthProvider, UserContext

__all__ = [
    "get_current_user",
    "get_optional_user",
    "get_auth_provider",
    "AuthProvider",
    "UserContext",
]
