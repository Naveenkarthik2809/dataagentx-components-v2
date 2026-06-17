"""
AgentSerializer — serializes Agent entities to YAML metadata + Markdown prompt files.
"""

from typing import Any
from uuid import UUID

import yaml

from app.services.git_sync.models import SerializationResult, SerializedFile
from app.services.git_sync.serializers.base import BaseSerializer


class AgentSerializer(BaseSerializer):
    """Serializer for Agent entities."""

    ENTITY_TYPE = "agent"

    def serialize(self, entity: Any, path_prefix: str = "") -> SerializationResult:
        """Serialize an Agent into YAML metadata + prompt .md files."""
        entity_id = entity.id if hasattr(entity, "id") else entity.get("id")
        name = entity.name if hasattr(entity, "name") else entity.get("name", "")
        slug = self._slugify(name)
        base_path = self._build_path(path_prefix, "agents", slug)

        data = self._extract_entity_data(entity)
        data = self._exclude_sensitive_fields(data)

        files: list[SerializedFile] = []

        # Extract prompts into .md files
        prompts = data.get("prompts", [])
        prompt_refs = []
        for i, prompt in enumerate(prompts):
            if isinstance(prompt, dict):
                content = prompt.get("content", prompt.get("text", ""))
                prompt_name = prompt.get("name", f"prompt-{i}")
                if content and isinstance(content, str):
                    filename = f"{self._slugify(prompt_name)}.md"
                    files.append(
                        SerializedFile(
                            relative_path=f"{base_path}/{filename}",
                            content=content,
                            extension=".md",
                        )
                    )
                    prompt_refs.append({"name": prompt_name, "file": filename})

        # Build metadata
        metadata = {
            "kind": self.ENTITY_TYPE,
            "name": name,
            "description": data.get("description"),
            "model_name": data.get("model_name"),
            "model_provider": data.get("model_provider"),
            "status": data.get("status"),
            "config": data.get("config"),
            "tools": data.get("tools", []),
            "rag_contexts": data.get("rag_contexts", []),
            "tool_ids": data.get("tool_ids", []),
            "prompt_ids": data.get("prompt_ids", []),
        }
        if prompt_refs:
            metadata["prompt_files"] = prompt_refs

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
        return {
            "name": entity.name,
            "description": entity.description,
            "model_name": entity.model_name,
            "model_provider": entity.model_provider,
            "status": entity.status,
            "config": getattr(entity, "config", {}),
            "prompts": getattr(entity, "prompts", []) or [],
            "tools": getattr(entity, "tools", []) or [],
            "rag_contexts": getattr(entity, "rag_contexts", []) or [],
            "tool_ids": getattr(entity, "tool_ids", []) or [],
            "prompt_ids": getattr(entity, "prompt_ids", []) or [],
        }
