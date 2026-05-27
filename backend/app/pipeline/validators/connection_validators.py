"""
Connection Validators — validate that source connections are resolvable.

Checks that connection_id references exist in the database and
the credentials are accessible for the current workspace.
"""
from __future__ import annotations

import logging
from typing import Any
from uuid import UUID

from app.pipeline.validators import (
    BaseValidator,
    ValidationContext,
    ValidationResult,
    ValidationScope,
    Severity,
    register_validator,
)

logger = logging.getLogger(__name__)


@register_validator("connection_exists")
class ConnectionExistsValidator(BaseValidator):
    """
    Validates that a source node's connection_id resolves to an existing
    data source in the database.
    """

    rule_id = "connection_exists"
    severity = Severity.ERROR
    scope = ValidationScope.NODE
    applicable_node_types = ["source-table"]

    def validate(self, context: ValidationContext) -> list[ValidationResult]:
        results = []
        node = context.node
        if not node:
            return results

        node_id = node.get("id", "")
        node_cfg = node.get("config", {}) or {}
        comp_cfg = (context.component.config or {}) if context.component else {}
        cfg = {**comp_cfg, **node_cfg}

        connection_id = cfg.get("connectionId") or cfg.get("connection_id")
        if not connection_id:
            return results  # Handled by config_complete validator

        # If no DB session available, skip this check
        if not context.db or not context.workspace_id:
            return results

        try:
            from app.models.data import DataSource  # noqa: PLC0415

            data_source = (
                context.db.query(DataSource)
                .filter(
                    DataSource.id == UUID(connection_id),
                    DataSource.workspace_id == UUID(str(context.workspace_id)),
                    DataSource.deleted_at.is_(None),
                )
                .first()
            )

            if not data_source:
                results.append(ValidationResult(
                    passed=False,
                    rule_id=self.rule_id,
                    severity=Severity.ERROR,
                    message=f"Connection '{connection_id[:8]}...' not found or was deleted.",
                    node_id=node_id,
                    details={"connection_id": connection_id},
                ))
        except Exception as e:
            logger.warning("ConnectionExistsValidator: lookup failed: %s", e)
            results.append(ValidationResult(
                passed=False,
                rule_id=self.rule_id,
                severity=Severity.WARNING,
                message=f"Could not verify connection: {e}",
                node_id=node_id,
                details={"connection_id": connection_id, "error": str(e)},
            ))

        return results
