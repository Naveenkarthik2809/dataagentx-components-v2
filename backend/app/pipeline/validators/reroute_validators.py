"""
Reroute Validators — validate reroute node configuration completeness.

These validators ensure the reroute node is properly configured:
- Branches have at least one condition expression
- At least one user-defined branch exists
- Output ports have downstream connections
"""
from __future__ import annotations

import logging

from app.pipeline.validators import (
    BaseValidator,
    ValidationContext,
    ValidationResult,
    ValidationScope,
    Severity,
    register_validator,
)

logger = logging.getLogger(__name__)


@register_validator("reroute_empty_condition")
class RerouteEmptyConditionValidator(BaseValidator):
    """Error if a user-defined branch has zero conditions."""

    rule_id = "reroute_empty_condition"
    severity = Severity.ERROR
    scope = ValidationScope.NODE
    applicable_node_types = ["reroute"]

    def validate(self, context: ValidationContext) -> list[ValidationResult]:
        results = []
        node = context.node
        if not node:
            return results

        node_id = node.get("id", "")
        node_cfg = node.get("config", {}) or {}
        comp_cfg = (context.component.config or {}) if context.component else {}
        cfg = {**comp_cfg, **node_cfg}

        branches = cfg.get("branches", [])

        for branch in branches:
            conditions = branch.get("conditions", [])
            if len(conditions) == 0:
                branch_label = branch.get("label", branch.get("id", "?"))
                results.append(ValidationResult(
                    passed=False,
                    rule_id=self.rule_id,
                    severity=Severity.ERROR,
                    message=f"Branch '{branch_label}' has no conditions defined.",
                    node_id=node_id,
                ))

        return results


@register_validator("reroute_no_branches")
class RerouteNoBranchesValidator(BaseValidator):
    """Error if reroute node has zero user-defined branches."""

    rule_id = "reroute_no_branches"
    severity = Severity.ERROR
    scope = ValidationScope.NODE
    applicable_node_types = ["reroute"]

    def validate(self, context: ValidationContext) -> list[ValidationResult]:
        node = context.node
        if not node:
            return []

        node_id = node.get("id", "")
        node_cfg = node.get("config", {}) or {}
        comp_cfg = (context.component.config or {}) if context.component else {}
        cfg = {**comp_cfg, **node_cfg}

        branches = cfg.get("branches", [])

        if len(branches) == 0:
            return [ValidationResult(
                passed=False,
                rule_id=self.rule_id,
                severity=Severity.ERROR,
                message="Reroute node has no user-defined branches. It serves no routing purpose.",
                node_id=node_id,
            )]

        return []


@register_validator("reroute_unconnected_port")
class RerouteUnconnectedPortValidator(BaseValidator):
    """Warning if any output port on the reroute node has no downstream connection."""

    rule_id = "reroute_unconnected_port"
    severity = Severity.WARNING
    scope = ValidationScope.NODE
    applicable_node_types = ["reroute"]

    def validate(self, context: ValidationContext) -> list[ValidationResult]:
        results = []
        node = context.node
        if not node:
            return results

        node_id = node.get("id", "")
        node_cfg = node.get("config", {}) or {}
        comp_cfg = (context.component.config or {}) if context.component else {}
        cfg = {**comp_cfg, **node_cfg}

        branches = cfg.get("branches", [])

        # All expected output handles: user branches + "else"
        expected_handles = {b.get("id", "") for b in branches}
        expected_handles.add("else")
        # Remove empty string if any branch had no id
        expected_handles.discard("")

        # Connected handles from connections where this node is source
        connected_handles: set[str] = set()
        for conn in context.connections:
            source = (
                conn.get("source")
                or conn.get("source_node")
                or conn.get("sourceNodeId", "")
            )
            if source == node_id:
                handle = conn.get("sourceHandle", "right")
                connected_handles.add(handle)

        unconnected = expected_handles - connected_handles
        for handle_id in sorted(unconnected):
            if handle_id == "else":
                label = "Else"
            else:
                label = next(
                    (b.get("label", handle_id) for b in branches if b.get("id") == handle_id),
                    handle_id,
                )
            results.append(ValidationResult(
                passed=True,  # warning only, does not block execution
                rule_id=self.rule_id,
                severity=Severity.WARNING,
                message=f"Output port '{label}' has no downstream connection.",
                node_id=node_id,
            ))

        return results
