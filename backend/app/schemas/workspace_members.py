"""
Workspace members schemas — request/response models for member CRUD.
"""

from enum import Enum
from typing import Optional

from pydantic import EmailStr

from app.schemas.base import SchemaBase


# ─── Enums ────────────────────────────────────────────────────────────────────


class MemberRole(str, Enum):
    """Valid roles for workspace members."""

    admin = "admin"
    editor = "editor"
    viewer = "viewer"


# ─── Request Schemas ──────────────────────────────────────────────────────────


class AddMemberRequest(SchemaBase):
    """Schema for adding a member to a workspace by email."""

    email: EmailStr
    role: MemberRole = MemberRole.admin


# ─── Response Schemas ─────────────────────────────────────────────────────────


class MemberResponse(SchemaBase):
    """Workspace member representation returned from API."""

    id: str
    user_id: str
    email: str
    name: str
    role: str
    created_at: str
