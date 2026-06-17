"""
PipelineSerializer — serializes Pipeline entities to YAML + SQL/Python code files.
"""

from typing import Any
from uuid import UUID

import yaml

from app.services.git_sync.models import SerializationResult, SerializedFile
from app.services.git_sync.serializers.base import BaseSerializer


class PipelineSerializer(BaseSerializer):
    """Serializer for Pipeline entities."""

    ENTITY_TYPE = "pipeline"

    def serialize(self, entity: Any, path_prefix: str = "") -> SerializationResult:
        """Serialize a Pipeline into YAML metadata + code files."""
        entity_id = entity.id if hasattr(entity, "id") else entity.get("id")
        name = entity.name if hasattr(entity, "name") else entity.get("name", "")
        slug = self._slugify(name)
        base_path = self._build_path(path_prefix, "pipelines", slug)

        # Build entity data dict
        data = self._extract_entity_data(entity)
        data = self._exclude_sensitive_fields(data)

        # Extract code files from drafts/nodes
        files: list[SerializedFile] = []
        code_file_refs = self._extract_code_files(data, base_path, files)

        # Replace inline code with file references in metadata
        if code_file_refs:
            data["_code_files"] = code_file_refs

        # Build metadata YAML
        metadata = {
            "kind": self.ENTITY_TYPE,
            "name": name,
            "description": data.get("description"),
            "status": data.get("status"),
            "environment": data.get("environment"),
            "pipeline_type": data.get("pipeline_type"),
            "schedule": data.get("schedule"),
            "drafts": data.get("drafts", []),
        }
        # Remove None values
        metadata = {k: v for k, v in metadata.items() if v is not None}

        metadata_content = yaml.dump(metadata, default_flow_style=False, sort_keys=False)
        files.insert(
            0,
            SerializedFile(
                relative_path=f"{base_path}/metadata.yaml",
                content=metadata_content,
                extension=".yaml",
            ),
        )

        checksum = self._compute_checksum(files)
        return SerializationResult(
            entity_id=entity_id,
            entity_type=self.ENTITY_TYPE,
            entity_slug=slug,
            files=files,
            checksum=checksum,
        )

    def _extract_entity_data(self, entity: Any) -> dict:
        """Extract data dict from ORM model or dict."""
        if isinstance(entity, dict):
            return dict(entity)
        # ORM model — extract relevant fields
        return {
            "name": entity.name,
            "description": entity.description,
            "status": entity.status,
            "environment": entity.environment,
            "pipeline_type": getattr(entity, "pipeline_type", "orchestration"),
            "schedule": entity.schedule,
            "drafts": getattr(entity, "drafts", []) or [],
        }

    def _extract_code_files(
        self, data: dict, base_path: str, files: list[SerializedFile]
    ) -> list[dict]:
        """Extract SQL/Python code from drafts into separate files."""
        code_refs = []
        drafts = data.get("drafts", [])
        for draft in drafts:
            if not isinstance(draft, dict):
                continue
            nodes = draft.get("nodes", [])
            for node in nodes:
                if not isinstance(node, dict):
                    continue
                code = node.get("code")
                language = node.get("language", "sql")
                node_id = node.get("id", "unknown")
                if code and isinstance(code, str) and code.strip():
                    ext = self._language_to_extension(language)
                    filename = f"{node_id}{ext}"
                    files.append(
                        SerializedFile(
                            relative_path=f"{base_path}/{filename}",
                            content=code,
                            extension=ext,
                        )
                    )
                    code_refs.append({"node_id": node_id, "code_file": filename})
                    # Remove inline code from the node data
                    node.pop("code", None)
        return code_refs

    def _language_to_extension(self, language: str) -> str:
        """Map language to file extension."""
        mapping = {
            "sql": ".sql",
            "python": ".py",
            "py": ".py",
            "markdown": ".md",
            "md": ".md",
        }
        return mapping.get(language.lower(), ".sql")
