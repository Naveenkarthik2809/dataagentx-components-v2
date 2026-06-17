"""
Generic deserializers for agent, semantic_model, domain_model, connection, policy, contract.
"""

from typing import Optional, Type

from pydantic import BaseModel

from app.services.git_sync.deserializers.base import BaseDeserializer
from app.services.git_sync.models import DeserializationError


class AgentDeserializer(BaseDeserializer):
    """Deserializer for Agent entities."""

    def get_entity_type(self) -> str:
        return "agent"

    def get_schema(self) -> Optional[Type[BaseModel]]:
        return None

    def _build_entity_data(
        self, metadata: dict, code_files: dict[str, str], source_path: str
    ) -> tuple[Optional[dict], list[DeserializationError]]:
        errors: list[DeserializationError] = []

        if "name" not in metadata:
            errors.append(
                DeserializationError(
                    file_path=source_path,
                    field_name="name",
                    error_type="missing_field",
                    message="Required field 'name' is missing",
                )
            )
            return None, errors

        # Re-inline prompt files
        prompts = []
        prompt_files = metadata.pop("prompt_files", [])
        for ref in prompt_files:
            filename = ref.get("file", "")
            prompt_name = ref.get("name", "")
            content = self._find_code_file(filename, code_files)
            if content is not None:
                prompts.append({"name": prompt_name, "content": content})
            else:
                errors.append(
                    DeserializationError(
                        file_path=f"{source_path}/{filename}",
                        field_name=None,
                        error_type="missing_file",
                        message=f"Referenced prompt file '{filename}' not found",
                    )
                )

        # Use existing prompts from metadata if no file refs
        if not prompts and "prompts" in metadata:
            prompts = metadata.get("prompts", [])

        entity_data = {
            "name": metadata["name"],
            "description": metadata.get("description"),
            "model_name": metadata.get("model_name"),
            "model_provider": metadata.get("model_provider"),
            "status": metadata.get("status", "active"),
            "config": metadata.get("config", {}),
            "prompts": prompts,
            "tools": metadata.get("tools", []),
            "rag_contexts": metadata.get("rag_contexts", []),
            "tool_ids": metadata.get("tool_ids", []),
            "prompt_ids": metadata.get("prompt_ids", []),
        }

        return entity_data, errors

    def _find_code_file(self, filename: str, code_files: dict[str, str]) -> Optional[str]:
        for path, content in code_files.items():
            if path.endswith(f"/{filename}") or path == filename:
                return content
        return None


class SemanticModelDeserializer(BaseDeserializer):
    """Deserializer for SemanticModel entities."""

    def get_entity_type(self) -> str:
        return "semantic_model"

    def get_schema(self) -> Optional[Type[BaseModel]]:
        return None

    def _build_entity_data(
        self, metadata: dict, code_files: dict[str, str], source_path: str
    ) -> tuple[Optional[dict], list[DeserializationError]]:
        errors: list[DeserializationError] = []

        if "name" not in metadata:
            errors.append(
                DeserializationError(
                    file_path=source_path,
                    field_name="name",
                    error_type="missing_field",
                    message="Required field 'name' is missing",
                )
            )
            return None, errors

        # Re-inline SQL from files
        sql_refs = metadata.pop("_sql_files", [])
        metrics = metadata.get("metrics", [])
        for ref in sql_refs:
            filename = ref.get("file", "")
            metric_name = ref.get("metric", "")
            content = self._find_file(filename, code_files)
            if content is not None:
                # Find matching metric and inject SQL back
                for metric in metrics:
                    if isinstance(metric, dict) and metric.get("name") == metric_name:
                        metric["sql"] = content
                        break
            else:
                errors.append(
                    DeserializationError(
                        file_path=f"{source_path}/{filename}",
                        field_name=None,
                        error_type="missing_file",
                        message=f"Referenced SQL file '{filename}' not found",
                    )
                )

        entity_data = {
            "name": metadata["name"],
            "version": metadata.get("version", "1.0.0"),
            "status": metadata.get("status", "draft"),
            "team": metadata.get("team"),
            "description": metadata.get("description"),
            "tables": metadata.get("tables", []),
            "mappings": metadata.get("mappings", []),
            "relations": metadata.get("relations", []),
            "validation_rules": metadata.get("validation_rules", []),
            "metrics": metrics,
            "security": metadata.get("security", {}),
        }

        return entity_data, errors

    def _find_file(self, filename: str, code_files: dict[str, str]) -> Optional[str]:
        for path, content in code_files.items():
            if path.endswith(f"/{filename}") or path == filename:
                return content
        return None


class DomainModelDeserializer(BaseDeserializer):
    """Deserializer for DomainModel entities."""

    def get_entity_type(self) -> str:
        return "domain_model"

    def get_schema(self) -> Optional[Type[BaseModel]]:
        return None

    def _build_entity_data(
        self, metadata: dict, code_files: dict[str, str], source_path: str
    ) -> tuple[Optional[dict], list[DeserializationError]]:
        errors: list[DeserializationError] = []

        if "name" not in metadata:
            errors.append(
                DeserializationError(
                    file_path=source_path, field_name="name",
                    error_type="missing_field", message="Required field 'name' is missing",
                )
            )
            return None, errors

        entity_data = {
            "name": metadata["name"],
            "description": metadata.get("description"),
            "industry": metadata.get("industry"),
            "version": metadata.get("version"),
            "status": metadata.get("status", "draft"),
            "icon": metadata.get("icon"),
            "tags": metadata.get("tags", []),
            "entities": metadata.get("entities", []),
            "events": metadata.get("events", []),
            "rules": metadata.get("rules", []),
        }
        return entity_data, errors


class ConnectionDeserializer(BaseDeserializer):
    """Deserializer for Connection entities."""

    def get_entity_type(self) -> str:
        return "connection"

    def get_schema(self) -> Optional[Type[BaseModel]]:
        return None

    def _build_entity_data(
        self, metadata: dict, code_files: dict[str, str], source_path: str
    ) -> tuple[Optional[dict], list[DeserializationError]]:
        errors: list[DeserializationError] = []

        if "name" not in metadata:
            errors.append(
                DeserializationError(
                    file_path=source_path, field_name="name",
                    error_type="missing_field", message="Required field 'name' is missing",
                )
            )
            return None, errors

        entity_data = {
            "name": metadata["name"],
            "service_type": metadata.get("service_type"),
            "auth_method": metadata.get("auth_method"),
            "config": metadata.get("config", {}),
            "status": metadata.get("status", "active"),
        }
        return entity_data, errors


class PolicyDeserializer(BaseDeserializer):
    """Deserializer for Policy entities."""

    def get_entity_type(self) -> str:
        return "policy"

    def get_schema(self) -> Optional[Type[BaseModel]]:
        return None

    def _build_entity_data(
        self, metadata: dict, code_files: dict[str, str], source_path: str
    ) -> tuple[Optional[dict], list[DeserializationError]]:
        errors: list[DeserializationError] = []

        if "name" not in metadata:
            errors.append(
                DeserializationError(
                    file_path=source_path, field_name="name",
                    error_type="missing_field", message="Required field 'name' is missing",
                )
            )
            return None, errors

        entity_data = {
            "name": metadata["name"],
            "description": metadata.get("description"),
            "scope": metadata.get("scope", "workspace"),
            "status": metadata.get("status", "audit"),
            "rules": metadata.get("rules", []),
        }
        return entity_data, errors


class ContractDeserializer(BaseDeserializer):
    """Deserializer for Contract entities."""

    def get_entity_type(self) -> str:
        return "contract"

    def get_schema(self) -> Optional[Type[BaseModel]]:
        return None

    def _build_entity_data(
        self, metadata: dict, code_files: dict[str, str], source_path: str
    ) -> tuple[Optional[dict], list[DeserializationError]]:
        errors: list[DeserializationError] = []

        if "name" not in metadata:
            errors.append(
                DeserializationError(
                    file_path=source_path, field_name="name",
                    error_type="missing_field", message="Required field 'name' is missing",
                )
            )
            return None, errors

        entity_data = {
            "name": metadata["name"],
            "status": metadata.get("status", "compliant"),
            "sla_target": metadata.get("sla_target", 99.0),
            "checks": metadata.get("checks", []),
        }
        return entity_data, errors
