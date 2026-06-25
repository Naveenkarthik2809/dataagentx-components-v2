"""
BaseSerializer — abstract base class for entity-type-specific serializers.

Provides:
- Sensitive field exclusion (glob-pattern matching)
- SHA-256 checksum computation over canonical file content
- Entity name → slug conversion (lowercase, alphanumeric + hyphens, 1-128 chars)
"""

import fnmatch
import hashlib
import re
from abc import ABC, abstractmethod
from typing import Any, ClassVar
from uuid import UUID

from app.services.git_sync.models import SerializationResult, SerializedFile


class BaseSerializer(ABC):
    """Base class for entity-type-specific serializers."""

    SENSITIVE_PATTERNS: ClassVar[list[str]] = [
        "*_secret",
        "*_token",
        "*_key",
        "*_password",
        "auth_config",
    ]

    @abstractmethod
    def serialize(self, entity: Any, path_prefix: str = "") -> SerializationResult:
        """Serialize a platform entity into file representations."""
        ...

    def _exclude_sensitive_fields(self, data: dict) -> dict:
        """Remove fields matching sensitive patterns (recursive)."""
        if not isinstance(data, dict):
            return data
        cleaned = {}
        for key, value in data.items():
            if self._is_sensitive(key):
                continue
            if isinstance(value, dict):
                cleaned[key] = self._exclude_sensitive_fields(value)
            elif isinstance(value, list):
                cleaned[key] = [
                    self._exclude_sensitive_fields(item) if isinstance(item, dict) else item
                    for item in value
                ]
            else:
                cleaned[key] = value
        return cleaned

    def _is_sensitive(self, field_name: str) -> bool:
        """Check if a field name matches any sensitive pattern."""
        for pattern in self.SENSITIVE_PATTERNS:
            if fnmatch.fnmatch(field_name.lower(), pattern.lower()):
                return True
        return False

    def _compute_checksum(self, files: list[SerializedFile]) -> str:
        """Compute SHA-256 checksum of canonical file content (sorted by path)."""
        hasher = hashlib.sha256()
        for f in sorted(files, key=lambda x: x.relative_path):
            hasher.update(f.relative_path.encode("utf-8"))
            hasher.update(f.content.encode("utf-8"))
        return f"sha256:{hasher.hexdigest()}"

    @staticmethod
    def _compute_checksum_static(file_tuples: list[tuple[str, str]]) -> str:
        """Compute SHA-256 checksum from (path, content) tuples — no SerializedFile needed."""
        hasher = hashlib.sha256()
        for path, content in sorted(file_tuples, key=lambda x: x[0]):
            hasher.update(path.encode("utf-8"))
            hasher.update(content.encode("utf-8"))
        return f"sha256:{hasher.hexdigest()}"

    def _slugify(self, name: str) -> str:
        """Convert entity name to lowercase alphanumeric-and-hyphen slug (1-128 chars)."""
        # Lowercase and replace non-alphanumeric with hyphens
        slug = re.sub(r"[^a-z0-9]+", "-", name.lower())
        # Strip leading/trailing hyphens
        slug = slug.strip("-")
        # Collapse multiple hyphens
        slug = re.sub(r"-+", "-", slug)
        # Ensure 1-128 characters
        if not slug:
            slug = "unnamed"
        return slug[:128]

    def _build_path(self, path_prefix: str, entity_type: str, slug: str) -> str:
        """Build the directory path for an entity's files."""
        parts = [p for p in [path_prefix, entity_type, slug] if p]
        return "/".join(parts)
