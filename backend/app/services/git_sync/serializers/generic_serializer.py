"""
GenericSerializer — handles domain_model, connection, policy, and contract entity types.

These entities share a common serialization pattern: YAML metadata only,
no separate code files (unless specific fields contain SQL/Python/Markdown).
"""

from typing import Any

import yaml

from app.services.git_sync.models import SerializationResult, SerializedFile
from app.services.git_sync.serializers.base import BaseSerializer


class DomainModelSerializer(BaseSerializer):
    """Serializer for DomainModel entities."""

    ENTITY_TYPE = "domain_model"

    def serialize(self, entity: Any, path_prefix: str = "") -> SerializationResult:
        entity_id = entity.id if hasattr(entity, "id") else entity.get("id")
        name = entity.name if hasattr(entity, "name") else entity.get("name", "")
        slug = self._slugify(name)
        base_path = self._build_path(path_prefix, "domain_models", slug)

        data = self._extract_data(entity)
        data = self._exclude_sensitive_fields(data)

        metadata = {
            "kind": self.ENTITY_TYPE,
            "name": name,
            "description": data.get("description"),
            "industry": data.get("industry"),
            "version": data.get("version"),
            "status": data.get("status"),
            "icon": data.get("icon"),
            "tags": data.get("tags", []),
            "entities": data.get("entities", []),
            "events": data.get("events", []),
            "rules": data.get("rules", []),
        }
        metadata = {k: v for k, v in metadata.items() if v is not None}

        files = [
            SerializedFile(
                relative_path=f"{base_path}/metadata.yaml",
                content=yaml.dump(metadata, default_flow_style=False, sort_keys=False),
                extension=".yaml",
            )
        ]

        checksum = self._compute_checksum(files)
        return SerializationResult(
            entity_id=entity_id,
            entity_type=self.ENTITY_TYPE,
            entity_slug=slug,
            files=files,
            checksum=checksum,
        )

    def _extract_data(self, entity: Any) -> dict:
        if isinstance(entity, dict):
            return dict(entity)
        return {
            "name": entity.name,
            "description": getattr(entity, "description", None),
            "industry": getattr(entity, "industry", None),
            "version": getattr(entity, "version", None),
            "status": getattr(entity, "status", None),
            "icon": getattr(entity, "icon", None),
            "tags": getattr(entity, "tags", []) or [],
            "entities": getattr(entity, "entities", []) or [],
            "events": getattr(entity, "events", []) or [],
            "rules": getattr(entity, "rules", []) or [],
        }


class ConnectionSerializer(BaseSerializer):
    """Serializer for Connection (WorkspaceServiceConfig) entities.

    NOTE: All credentials and auth_config fields are excluded.
    """

    ENTITY_TYPE = "connection"

    def serialize(self, entity: Any, path_prefix: str = "") -> SerializationResult:
        entity_id = entity.id if hasattr(entity, "id") else entity.get("id")
        name = entity.name if hasattr(entity, "name") else entity.get("name", "")
        slug = self._slugify(name)
        base_path = self._build_path(path_prefix, "connections", slug)

        data = self._extract_data(entity)
        data = self._exclude_sensitive_fields(data)

        metadata = {
            "kind": self.ENTITY_TYPE,
            "name": name,
            "service_type": data.get("service_type"),
            "auth_method": data.get("auth_method"),
            "config": data.get("config", {}),
            "status": data.get("status"),
        }
        metadata = {k: v for k, v in metadata.items() if v is not None}

        files = [
            SerializedFile(
                relative_path=f"{base_path}/metadata.yaml",
                content=yaml.dump(metadata, default_flow_style=False, sort_keys=False),
                extension=".yaml",
            )
        ]

        checksum = self._compute_checksum(files)
        return SerializationResult(
            entity_id=entity_id,
            entity_type=self.ENTITY_TYPE,
            entity_slug=slug,
            files=files,
            checksum=checksum,
        )

    def _extract_data(self, entity: Any) -> dict:
        if isinstance(entity, dict):
            return dict(entity)
        return {
            "name": entity.name,
            "service_type": getattr(entity, "service_type", None),
            "auth_method": getattr(entity, "auth_method", None),
            "config": getattr(entity, "config", {}) or {},
            "status": getattr(entity, "status", None),
            # credentials intentionally excluded
        }


class PolicySerializer(BaseSerializer):
    """Serializer for Policy entities."""

    ENTITY_TYPE = "policy"

    def serialize(self, entity: Any, path_prefix: str = "") -> SerializationResult:
        entity_id = entity.id if hasattr(entity, "id") else entity.get("id")
        name = entity.name if hasattr(entity, "name") else entity.get("name", "")
        slug = self._slugify(name)
        base_path = self._build_path(path_prefix, "policies", slug)

        data = self._extract_data(entity)
        data = self._exclude_sensitive_fields(data)

        metadata = {
            "kind": self.ENTITY_TYPE,
            "name": name,
            "description": data.get("description"),
            "scope": data.get("scope"),
            "status": data.get("status"),
            "rules": data.get("rules", []),
        }
        metadata = {k: v for k, v in metadata.items() if v is not None}

        files = [
            SerializedFile(
                relative_path=f"{base_path}/metadata.yaml",
                content=yaml.dump(metadata, default_flow_style=False, sort_keys=False),
                extension=".yaml",
            )
        ]

        checksum = self._compute_checksum(files)
        return SerializationResult(
            entity_id=entity_id,
            entity_type=self.ENTITY_TYPE,
            entity_slug=slug,
            files=files,
            checksum=checksum,
        )

    def _extract_data(self, entity: Any) -> dict:
        if isinstance(entity, dict):
            return dict(entity)
        return {
            "name": entity.name,
            "description": getattr(entity, "description", None),
            "scope": getattr(entity, "scope", None),
            "status": getattr(entity, "status", None),
            "rules": getattr(entity, "rules", []) or [],
        }


class ContractSerializer(BaseSerializer):
    """Serializer for Contract entities."""

    ENTITY_TYPE = "contract"

    def serialize(self, entity: Any, path_prefix: str = "") -> SerializationResult:
        entity_id = entity.id if hasattr(entity, "id") else entity.get("id")
        name = entity.name if hasattr(entity, "name") else entity.get("name", "")
        slug = self._slugify(name)
        base_path = self._build_path(path_prefix, "contracts", slug)

        data = self._extract_data(entity)
        data = self._exclude_sensitive_fields(data)

        metadata = {
            "kind": self.ENTITY_TYPE,
            "name": name,
            "status": data.get("status"),
            "sla_target": data.get("sla_target"),
            "checks": data.get("checks", []),
        }
        metadata = {k: v for k, v in metadata.items() if v is not None}

        files = [
            SerializedFile(
                relative_path=f"{base_path}/metadata.yaml",
                content=yaml.dump(metadata, default_flow_style=False, sort_keys=False),
                extension=".yaml",
            )
        ]

        checksum = self._compute_checksum(files)
        return SerializationResult(
            entity_id=entity_id,
            entity_type=self.ENTITY_TYPE,
            entity_slug=slug,
            files=files,
            checksum=checksum,
        )

    def _extract_data(self, entity: Any) -> dict:
        if isinstance(entity, dict):
            return dict(entity)
        return {
            "name": entity.name,
            "status": getattr(entity, "status", None),
            "sla_target": float(getattr(entity, "sla_target", 0)),
            "checks": getattr(entity, "checks", []) or [],
        }
