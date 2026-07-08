"""
LockFileManager — manages the .dataagentx/lock.yaml identity mapping file.

The lock file tracks:
- Entity UUID → file path mapping
- Entity type and name
- SHA-256 checksum for conflict detection
"""

from typing import ClassVar
from uuid import UUID

import yaml

from app.services.git_sync.models import LockEntry


class LockFileCorruptedError(Exception):
    """Raised when the lock file cannot be parsed as valid YAML."""

    pass


class LockFileManager:
    """Manages the .dataagentx/lock.yaml file."""

    LOCK_FILE_PATH: ClassVar[str] = ".dataagentx/lock.yaml"

    def generate(self, entries: list[LockEntry]) -> str:
        """Generate lock file YAML content from entries."""
        data = {
            "version": 1,
            "entities": {},
        }
        for entry in entries:
            data["entities"][str(entry.entity_id)] = {
                "file_path": entry.file_path,
                "entity_type": entry.entity_type,
                "entity_name": entry.entity_name,
                "checksum": entry.checksum,
            }
        return yaml.dump(data, default_flow_style=False, sort_keys=False)

    def parse(self, content: str) -> list[LockEntry]:
        """Parse lock file YAML content into entries.

        Raises LockFileCorruptedError if YAML is invalid.
        """
        try:
            data = yaml.safe_load(content)
        except yaml.YAMLError as e:
            raise LockFileCorruptedError(f"Lock file is not valid YAML: {e}")

        if not isinstance(data, dict):
            raise LockFileCorruptedError("Lock file must be a YAML mapping")

        entities = data.get("entities", {})
        if not isinstance(entities, dict):
            raise LockFileCorruptedError("Lock file 'entities' must be a mapping")

        entries = []
        for entity_id_str, entry_data in entities.items():
            if not isinstance(entry_data, dict):
                continue
            try:
                entity_id = UUID(entity_id_str)
            except (ValueError, TypeError):
                raise LockFileCorruptedError(
                    f"Invalid UUID in lock file: {entity_id_str}"
                )
            entries.append(
                LockEntry(
                    entity_id=entity_id,
                    file_path=entry_data.get("file_path", ""),
                    entity_type=entry_data.get("entity_type", ""),
                    entity_name=entry_data.get("entity_name", ""),
                    checksum=entry_data.get("checksum", ""),
                )
            )
        return entries

    def update_entry(
        self,
        entries: list[LockEntry],
        entity_id: UUID,
        new_path: str,
        new_name: str,
        new_checksum: str,
        entity_type: str = "",
    ) -> list[LockEntry]:
        """Update or insert an entry by entity_id (no duplicates)."""
        for i, entry in enumerate(entries):
            if entry.entity_id == entity_id:
                entries[i] = LockEntry(
                    entity_id=entity_id,
                    file_path=new_path,
                    entity_type=entity_type or entry.entity_type,
                    entity_name=new_name,
                    checksum=new_checksum,
                )
                return entries

        # Not found — insert new entry
        entries.append(
            LockEntry(
                entity_id=entity_id,
                file_path=new_path,
                entity_type=entity_type,
                entity_name=new_name,
                checksum=new_checksum,
            )
        )
        return entries

    def remove_entry(self, entries: list[LockEntry], entity_id: UUID) -> list[LockEntry]:
        """Remove an entry by entity_id."""
        return [e for e in entries if e.entity_id != entity_id]

    def find_by_id(self, entries: list[LockEntry], entity_id: UUID) -> LockEntry | None:
        """Find an entry by entity_id."""
        for entry in entries:
            if entry.entity_id == entity_id:
                return entry
        return None

    def find_by_type_and_name(
        self, entries: list[LockEntry], entity_type: str, entity_name: str
    ) -> LockEntry | None:
        """Find an entry by entity_type + entity_name."""
        for entry in entries:
            if entry.entity_type == entity_type and entry.entity_name == entity_name:
                return entry
        return None
