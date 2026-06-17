"""
BaseDeserializer — abstract base class for entity-type-specific deserializers.

Provides:
- YAML parsing with line-number error reporting
- Pydantic schema validation with structured error collection
- Missing file detection
"""

from abc import ABC, abstractmethod
from typing import Any, Optional, Type

import yaml
from pydantic import BaseModel, ValidationError

from app.services.git_sync.models import DeserializationError, DeserializationResult


class BaseDeserializer(ABC):
    """Base class for entity-type-specific deserializers."""

    @abstractmethod
    def get_entity_type(self) -> str:
        """Return the entity type string (e.g. 'pipeline')."""
        ...

    @abstractmethod
    def get_schema(self) -> Optional[Type[BaseModel]]:
        """Return the Pydantic schema for validation, or None to skip schema validation."""
        ...

    @abstractmethod
    def _build_entity_data(
        self, metadata: dict, code_files: dict[str, str], source_path: str
    ) -> tuple[Optional[dict], list[DeserializationError]]:
        """Build entity data from parsed metadata and code file contents.

        Returns (entity_data, errors).
        """
        ...

    def deserialize(self, files: dict[str, str], source_path: str = "") -> DeserializationResult:
        """Parse file contents into entity data structure.

        Args:
            files: Mapping of relative_path -> content for all files in the entity directory
            source_path: The entity directory path (for error reporting)

        Returns:
            DeserializationResult with entity_data or errors.
        """
        errors: list[DeserializationError] = []

        # Find and parse metadata.yaml
        metadata_path = None
        metadata_content = None
        for path, content in files.items():
            if path.endswith("metadata.yaml") or path.endswith("metadata.yml"):
                metadata_path = path
                metadata_content = content
                break

        if metadata_content is None:
            errors.append(
                DeserializationError(
                    file_path=source_path or "unknown",
                    field_name=None,
                    error_type="missing_file",
                    message="metadata.yaml not found in entity directory",
                )
            )
            return DeserializationResult(
                entity_type=self.get_entity_type(),
                entity_data=None,
                errors=errors,
                source_path=source_path,
            )

        # Parse YAML
        try:
            metadata = yaml.safe_load(metadata_content)
        except yaml.YAMLError as e:
            line_number = None
            if hasattr(e, "problem_mark") and e.problem_mark:
                line_number = e.problem_mark.line + 1
            errors.append(
                DeserializationError(
                    file_path=metadata_path or source_path,
                    field_name=None,
                    error_type="syntax_error",
                    message=f"YAML syntax error: {e}",
                    line_number=line_number,
                )
            )
            return DeserializationResult(
                entity_type=self.get_entity_type(),
                entity_data=None,
                errors=errors,
                source_path=source_path,
            )

        if not isinstance(metadata, dict):
            errors.append(
                DeserializationError(
                    file_path=metadata_path or source_path,
                    field_name=None,
                    error_type="invalid_value",
                    message="metadata.yaml must contain a YAML mapping (dict)",
                )
            )
            return DeserializationResult(
                entity_type=self.get_entity_type(),
                entity_data=None,
                errors=errors,
                source_path=source_path,
            )

        # Validate required 'kind' field
        kind = metadata.get("kind")
        if not kind:
            errors.append(
                DeserializationError(
                    file_path=metadata_path or source_path,
                    field_name="kind",
                    error_type="missing_field",
                    message="Required field 'kind' is missing from metadata",
                )
            )

        # Separate code files from metadata file
        code_files = {
            path: content
            for path, content in files.items()
            if path != metadata_path
        }

        # Delegate to subclass for entity-specific building
        entity_data, build_errors = self._build_entity_data(metadata, code_files, source_path)
        errors.extend(build_errors)

        # Optionally validate against Pydantic schema
        schema = self.get_schema()
        if schema and entity_data:
            schema_errors = self._validate_schema(entity_data, metadata_path or source_path)
            if schema_errors:
                errors.extend(schema_errors)
                entity_data = None

        # If there are critical errors, null out entity_data
        if errors and entity_data is None:
            pass  # already None

        return DeserializationResult(
            entity_type=self.get_entity_type(),
            entity_data=entity_data,
            errors=errors,
            source_path=source_path,
        )

    def _validate_schema(
        self, data: dict, file_path: str
    ) -> list[DeserializationError]:
        """Validate entity data against the Pydantic schema."""
        schema = self.get_schema()
        if not schema:
            return []

        try:
            schema.model_validate(data)
            return []
        except ValidationError as e:
            errors = []
            for err in e.errors():
                field = ".".join(str(loc) for loc in err["loc"]) if err["loc"] else None
                error_type = "missing_field" if err["type"] == "missing" else "invalid_value"
                errors.append(
                    DeserializationError(
                        file_path=file_path,
                        field_name=field,
                        error_type=error_type,
                        message=err["msg"],
                    )
                )
            return errors
