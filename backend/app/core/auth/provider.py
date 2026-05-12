"""
Auth provider types and Protocol definitions.

The Protocol pattern allows swapping auth implementations (Keycloak, mock, etc.)
without changing dependent code — plug in / plug out.
"""

import uuid as uuid_mod
from dataclasses import dataclass, field
from typing import Optional, Protocol, runtime_checkable


@dataclass
class UserContext:
    """Authenticated user context extracted from JWT."""
    user_id: str  # external_id from Keycloak (sub claim)
    workspace_id: str  # from JWT or X-Workspace-Id header
    roles: list[str] = field(default_factory=list)
    permissions: list[str] = field(default_factory=list)
    name: str = ""  # from JWT name claim
    email: str = ""  # from JWT email claim
    db_user_id: Optional[uuid_mod.UUID] = None  # resolved from users table


@runtime_checkable
class AuthProvider(Protocol):
    """Protocol for auth providers — swappable implementations."""

    def validate_token(self, token: str) -> UserContext:
        """Validate a JWT token and return user context."""
        ...

    def health_check(self) -> bool:
        """Check if the auth service is reachable."""
        ...
