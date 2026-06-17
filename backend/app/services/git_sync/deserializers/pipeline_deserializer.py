"""
PipelineDeserializer — parses pipeline YAML + code files back into entity data.
"""

from typing import Any, Optional, Type

from pydantic import BaseModel

from app.services.git_sync.deserializers.base import BaseDeserializer
from app.services.git_sync.models import DeserializationError


class PipelineDeserializer(BaseDeserializer):
    """Deserializer for Pipeline entities."""

    def get_entity_type(self) -> str:
        return "pipeline"

    def get_schema(self) -> Optional[Type[BaseModel]]:
        # No strict Pydantic schema enforcement for now — validate required fields manually
        return None

    def _build_entity_data(
        self, metadata: dict, code_files: dict[str, str], source_path: str
    ) -> tuple[Optional[dict], list[DeserializationError]]:
        errors: list[DeserializationError] = []

        # Check required fields
        required = ["name"]
        missing = [f for f in required if f not in metadata]
        if missing:
            for field in missing:
                errors.append(
                    DeserializationError(
                        file_path=source_path,
                        field_name=field,
                        error_type="missing_field",
                        message=f"Required field '{field}' is missing",
                    )
                )
            return None, errors

        # Re-inline code from referenced files
        drafts = metadata.get("drafts", [])
        code_file_refs = metadata.pop("_code_files", [])
        if code_file_refs:
            self._reinline_code(drafts, code_file_refs, code_files, source_path, errors)

        entity_data = {
            "name": metadata["name"],
            "description": metadata.get("description"),
            "status": metadata.get("status", "draft"),
            "environment": metadata.get("environment", "DEV"),
            "pipeline_type": metadata.get("pipeline_type", "orchestration"),
            "schedule": metadata.get("schedule"),
            "drafts": drafts,
        }

        return entity_data, errors

    def _reinline_code(
        self,
        drafts: list,
        code_refs: list[dict],
        code_files: dict[str, str],
        source_path: str,
        errors: list[DeserializationError],
    ) -> None:
        """Re-inline code from separate files back into draft nodes."""
        # Build lookup: node_id -> filename
        ref_map = {ref["node_id"]: ref["code_file"] for ref in code_refs if "node_id" in ref}

        for draft in drafts:
            if not isinstance(draft, dict):
                continue
            nodes = draft.get("nodes", [])
            for node in nodes:
                if not isinstance(node, dict):
                    continue
                node_id = node.get("id")
                if node_id and node_id in ref_map:
                    filename = ref_map[node_id]
                    # Find the code file content
                    content = self._find_code_file(filename, code_files)
                    if content is not None:
                        node["code"] = content
                    else:
                        errors.append(
                            DeserializationError(
                                file_path=f"{source_path}/{filename}",
                                field_name=None,
                                error_type="missing_file",
                                message=f"Referenced code file '{filename}' not found",
                            )
                        )

    def _find_code_file(self, filename: str, code_files: dict[str, str]) -> Optional[str]:
        """Find a code file by its filename suffix in the code_files dict."""
        for path, content in code_files.items():
            if path.endswith(f"/{filename}") or path == filename:
                return content
        return None
