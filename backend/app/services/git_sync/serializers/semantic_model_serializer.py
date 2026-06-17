"""
SemanticModelSerializer — serializes SemanticModel entities to YAML + SQL files.
"""

from typing import Any

import yaml

from app.services.git_sync.models import SerializationResult, SerializedFile
from app.services.git_sync.serializers.base import BaseSerializer


class SemanticModelSerializer(BaseSerializer):
    """Serializer for SemanticModel entities."""

    ENTITY_TYPE = "semantic_model"

    def serialize(self, entity: Any, path_prefix: str = "") -> SerializationResult:
        entity_id = entity.id if hasattr(entity, "id") else entity.get("id")
        name = entity.name if hasattr(entity, "name") else entity.get("name", "")
        slug = self._slugify(name)
        base_path = self._build_path(path_prefix, "semantic_models", slug)

        data = self._extract_entity_data(entity)
        data = self._exclude_sensitive_fields(data)

        files: list[SerializedFile] = []

        # Extract SQL from metrics/tables if present
        sql_refs = self._extract_sql_files(data, base_path, files)

        metadata = {
            "kind": self.ENTITY_TYPE,
            "name": name,
            "version": data.get("version"),
            "status": data.get("status"),
            "team": data.get("team"),
            "description": data.get("description"),
            "tables": data.get("tables", []),
            "mappings": data.get("mappings", []),
            "relations": data.get("relations", []),
            "validation_rules": data.get("validation_rules", []),
            "metrics": data.get("metrics", []),
            "security": data.get("security", {}),
        }
        if sql_refs:
            metadata["_sql_files"] = sql_refs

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
        if isinstance(entity, dict):
            return dict(entity)
        return {
            "name": entity.name,
            "version": entity.version,
            "status": entity.status,
            "team": getattr(entity, "team", None),
            "description": entity.description,
            "tables": getattr(entity, "tables", []) or [],
            "mappings": getattr(entity, "mappings", []) or [],
            "relations": getattr(entity, "relations", []) or [],
            "validation_rules": getattr(entity, "validation_rules", []) or [],
            "metrics": getattr(entity, "metrics", []) or [],
            "security": getattr(entity, "security", {}) or {},
        }

    def _extract_sql_files(
        self, data: dict, base_path: str, files: list[SerializedFile]
    ) -> list[dict]:
        """Extract SQL definitions from metrics into separate files."""
        sql_refs = []
        for metric in data.get("metrics", []):
            if isinstance(metric, dict):
                sql = metric.get("sql") or metric.get("query")
                metric_name = metric.get("name", "metric")
                if sql and isinstance(sql, str) and sql.strip():
                    filename = f"{self._slugify(metric_name)}.sql"
                    files.append(
                        SerializedFile(
                            relative_path=f"{base_path}/{filename}",
                            content=sql,
                            extension=".sql",
                        )
                    )
                    sql_refs.append({"metric": metric_name, "file": filename})
                    metric.pop("sql", None)
                    metric.pop("query", None)
        return sql_refs
