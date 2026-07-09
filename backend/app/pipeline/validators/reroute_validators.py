"""
Reroute Validators — validate reroute node configuration completeness.

These validators ensure the reroute node is properly configured:
- Non-else branches have at least one condition expression
- At least one user-defined branch exists (with target assignment)
- Branches have target_node_id assigned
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
    """Error if a non-else branch has zero conditions."""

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
            # Skip Else branches — they have no editable conditions
            if branch.get("is_else", False):
                continue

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
    """Error if reroute node has zero user-defined branches (no routing purpose)."""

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
        # Count non-else branches with conditions
        user_branches = [b for b in branches if not b.get("is_else", False)]

        if len(user_branches) == 0:
            return [ValidationResult(
                passed=False,
                rule_id=self.rule_id,
                severity=Severity.ERROR,
                message="Reroute node has no user-defined branches. It serves no routing purpose.",
                node_id=node_id,
            )]

        return []


@register_validator("reroute_unassigned_branch")
class RerouteUnassignedBranchValidator(BaseValidator):
    """Warning if a branch has no target_node_id assigned to a downstream connection."""

    rule_id = "reroute_unassigned_branch"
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

        for branch in branches:
            target = branch.get("target_node_id", "")
            if not target:
                branch_label = branch.get("label", branch.get("id", "?"))
                results.append(ValidationResult(
                    passed=True,  # warning only
                    rule_id=self.rule_id,
                    severity=Severity.WARNING,
                    message=f"Branch '{branch_label}' is not assigned to any downstream node.",
                    node_id=node_id,
                ))

        return results


@register_validator("reroute_no_downstream")
class RerouteNoDownstreamValidator(BaseValidator):
    """Warning if reroute node has no downstream connections at all."""

    rule_id = "reroute_no_downstream"
    severity = Severity.WARNING
    scope = ValidationScope.NODE
    applicable_node_types = ["reroute"]

    def validate(self, context: ValidationContext) -> list[ValidationResult]:
        node = context.node
        if not node:
            return []

        node_id = node.get("id", "")

        # Check if any connection has this node as source
        has_downstream = any(
            (conn.get("source") or conn.get("sourceNodeId", "")) == node_id
            for conn in context.connections
        )

        if not has_downstream:
            return [ValidationResult(
                passed=True,  # warning only
                rule_id=self.rule_id,
                severity=Severity.WARNING,
                message="Reroute node has no downstream connections.",
                node_id=node_id,
            )]

        return []
