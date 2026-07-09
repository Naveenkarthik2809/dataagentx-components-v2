"""
Config Validators — check node configuration completeness.

These validators ensure required fields are present and valid
before pipeline execution begins.
"""
from __future__ import annotations

import logging
from typing import Any

from app.pipeline.validators import (
    BaseValidator,
    ValidationContext,
    ValidationResult,
    ValidationScope,
    Severity,
    register_validator,
)

logger = logging.getLogger(__name__)


@register_validator("config_complete")
class ConfigCompleteValidator(BaseValidator):
    """
    Validates that required configuration fields are present for a node.

    Checks vary by base_type:
    - source-table: must have connectionId or authConfig
    - table-input/output: must have database + schema + table
    - mapping: must have mappingConfig with at least one mapping
    - transform: must have code or transformType
    """

    rule_id = "config_complete"
    severity = Severity.ERROR
    scope = ValidationScope.NODE
    applicable_node_types = ["*"]

    def validate(self, context: ValidationContext) -> list[ValidationResult]:
        results = []
        node = context.node
        if not node:
            return results

        node_id = node.get("id", "")
        node_cfg = node.get("config", {}) or {}
        comp_cfg = (context.component.config or {}) if context.component else {}
        cfg = {**comp_cfg, **node_cfg}

        base_type = context.base_type

        if base_type == "source-table":
            results.extend(self._validate_source(node_id, cfg))
        elif base_type in ("table-input", "multi-table-input"):
            results.extend(self._validate_table_ref(node_id, cfg, "input"))
        elif base_type in ("table-output", "rewrite-table", "table-update"):
            results.extend(self._validate_table_ref(node_id, cfg, "output"))
        elif base_type == "mapping":
            results.extend(self._validate_mapping(node_id, cfg))
        elif base_type in ("transform", "sql", "ddl", "custom"):
            results.extend(self._validate_code_node(node_id, cfg, context.component))

        return results

    def _validate_source(self, node_id: str, cfg: dict) -> list[ValidationResult]:
        results = []
        connection_id = cfg.get("connectionId") or cfg.get("connection_id")
        auth_config = cfg.get("authConfig") or cfg.get("auth_config")
        wizard_completed = cfg.get("wizardCompleted") or cfg.get("configComplete")

        if not connection_id and not auth_config:
            results.append(ValidationResult(
                passed=False,
                rule_id=self.rule_id,
                severity=Severity.ERROR,
                message="Source node has no connection configured. Open the node and complete the connection wizard.",
                node_id=node_id,
                details={"missing_field": "connectionId"},
            ))
        elif not wizard_completed:
            results.append(ValidationResult(
                passed=False,
                rule_id=self.rule_id,
                severity=Severity.WARNING,
                message="Source node configuration wizard was not completed.",
                node_id=node_id,
                details={"missing_field": "wizardCompleted"},
            ))

        return results

    def _validate_table_ref(self, node_id: str, cfg: dict, direction: str) -> list[ValidationResult]:
        results = []
        table = cfg.get("table", "")
        schema = cfg.get("schema", "")

        if not table:
            results.append(ValidationResult(
                passed=False,
                rule_id=self.rule_id,
                severity=Severity.ERROR,
                message=f"Table {direction} node has no table name configured.",
                node_id=node_id,
                details={"missing_field": "table"},
            ))
        if not schema:
            results.append(ValidationResult(
                passed=False,
                rule_id=self.rule_id,
                severity=Severity.WARNING,
                message=f"Table {direction} node has no schema specified (will default to runtime schema).",
                node_id=node_id,
                details={"missing_field": "schema"},
            ))

        return results

    def _validate_mapping(self, node_id: str, cfg: dict) -> list[ValidationResult]:
        results = []
        mapping_config = cfg.get("mappingConfig", {}) or {}
        mappings = mapping_config.get("mappings", [])

        if not mappings:
            results.append(ValidationResult(
                passed=False,
                rule_id=self.rule_id,
                severity=Severity.ERROR,
                message="Mapping node has no column mappings defined.",
                node_id=node_id,
                details={"missing_field": "mappingConfig.mappings"},
            ))

        return results

    def _validate_code_node(self, node_id: str, cfg: dict, component: Any) -> list[ValidationResult]:
        results = []
        code = ""
        if component:
            code = getattr(component, "code", "") or ""
        if not code:
            code = cfg.get("code", "") or cfg.get("sql", "") or ""

        if not code.strip():
            # Check if it has a transformType (auto-generated code)
            transform_type = cfg.get("transformType", "")
            if not transform_type:
                results.append(ValidationResult(
                    passed=False,
                    rule_id=self.rule_id,
                    severity=Severity.WARNING,
                    message="Node has no code defined. Code will be auto-generated from config if a template exists.",
                    node_id=node_id,
                    details={"missing_field": "code"},
                ))

        return results


@register_validator("node_label")
class NodeLabelValidator(BaseValidator):
    """Validates that nodes have a meaningful label/name."""

    rule_id = "node_label"
    severity = Severity.INFO
    scope = ValidationScope.NODE
    applicable_node_types = ["*"]

    def validate(self, context: ValidationContext) -> list[ValidationResult]:
        node = context.node
        if not node:
            return []

        label = (
            node.get("label", "")
            or node.get("data", {}).get("label", "")
            or node.get("name", "")
        )

        if not label or label.startswith("Node ") or label.startswith("Untitled"):
            return [ValidationResult(
                passed=True,  # info only, doesn't block
                rule_id=self.rule_id,
                severity=Severity.INFO,
                message="Node has a generic name. Consider renaming for clarity.",
                node_id=node.get("id", ""),
            )]

        return []
