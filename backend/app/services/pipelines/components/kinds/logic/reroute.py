# backend/app/services/pipelines/components/kinds/logic/reroute.py

from __future__ import annotations

import logging
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component

logger = logging.getLogger(__name__)


@register_component("logic:reroute")
class RerouteComponent(BasePipelineComponent):
    """
    Reroute — pass-through node that stores branch conditions and routes
    the SAME upstream artifact to multiple downstream nodes.

    The reroute node does NOT create per-branch stage files. Instead it:
    1. Passes the upstream artifact through unchanged
    2. Returns routing metadata (branch → condition mapping keyed by connection)
    3. The orchestrator attaches `pre_filter` to each downstream node's context
    4. Each downstream node applies the filter before processing
    """

    def get_component_type(self) -> str:
        return "logic:reroute"

    def get_execution_role(self) -> str:
        return "logic"

    def get_category(self) -> str:
        return "logic"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration", "transformation"]

    def get_label(self) -> str:
        return "Reroute"

    def get_description(self) -> str:
        return "Route data to multiple branches based on conditions"

    def get_icon(self) -> str:
        return "alt_route"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "conditions",
                    "type": "custom",
                    "label": "Conditions",
                    "description": "Routing conditions assigned to downstream connections",
                    "order": 1,
                    "custom_component": "reroute-conditions-modal",
                },
                {
                    "name": "routing_mode",
                    "type": "select",
                    "label": "Routing Mode",
                    "options": [{"label": "Inclusive", "value": "inclusive"}],
                    "defaultValue": "inclusive",
                    "disabled": True,
                    "order": 2,
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "branches": [],
            "default_branch_enabled": True,
            "routing_mode": "inclusive",
        }

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=False,
            can_preview=False,
            supports_dry_run=False,
            is_executable=True,
            supported_pipeline_types=["orchestration", "transformation"],
            max_inputs=1,
            max_outputs=-1,  # fan-out: single port, multiple connections
        )

    def get_templates(self) -> dict[str, str]:
        return {}

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {}

    def config_to_code(self, config: dict[str, Any], language: str) -> str:
        return ""

    def code_to_config(self, code: str, language: str) -> dict[str, Any]:
        return {}

    # ─── Component Execution (Pass-Through) ───────────────────────────────

    def get_input_contract(self) -> dict[str, Any]:
        return {"requires_parquet": True, "min_inputs": 1}

    def get_output_contract(self) -> dict[str, Any]:
        return {"produces_parquet": True}

    async def execute(self, config: dict[str, Any], context: "ComponentExecutionContext") -> "ComponentResult":
        """
        Execute the Reroute Node as a PASS-THROUGH.

        Does NOT create per-branch stage files. Instead:
        1. Validates that input exists
        2. Passes the same input artifact through as output
        3. Returns routing metadata so the orchestrator can attach pre_filter
           conditions to downstream nodes

        The routing metadata contains:
        - routing_mode: "inclusive"
        - is_reroute_passthrough: True
        - branch_conditions: mapping of connection_target_id → condition config
        """
        from app.pipeline.component_context import ComponentResult
        import time

        start_time = time.perf_counter()
        node_id = config.get("node_id", context.node_id)

        # ── 1. Validate input ─────────────────────────────────────────────
        if not context.input_artifacts:
            return ComponentResult.failed("Reroute requires at least one input artifact")

        input_artifact = context.input_artifacts[0]

        # ── 2. Build branch-to-condition mapping from config ──────────────
        branches = config.get("branches", [])

        logger.info(
            "[reroute] node=%s — config has %d branches. Branch details: %s",
            node_id[:20],
            len(branches),
            [(b.get("label"), b.get("target_node_id", ""), b.get("is_else")) for b in branches],
        )

        # Build a map of target_node_id → branch condition for the orchestrator
        branch_conditions: dict[str, dict[str, Any]] = {}
        else_target: str | None = None

        for branch in branches:
            target_node_id = branch.get("target_node_id", "")
            if not target_node_id:
                continue

            is_else = branch.get("is_else", False)
            if is_else:
                else_target = target_node_id
                continue

            conditions = branch.get("conditions", [])
            combinator = branch.get("combinator", "and")

            if conditions:
                branch_conditions[target_node_id] = {
                    "conditions": conditions,
                    "combinator": combinator,
                    "branch_label": branch.get("label", ""),
                }

        # For the else branch: compute negation of all other conditions
        if else_target:
            all_branch_conditions = []
            for bc in branch_conditions.values():
                all_branch_conditions.append({
                    "conditions": bc["conditions"],
                    "combinator": bc["combinator"],
                })

            branch_conditions[else_target] = {
                "conditions": [],
                "combinator": "and",
                "branch_label": "Else",
                "is_else": True,
                "negate_branches": all_branch_conditions,
            }

        # ── 3. Return pass-through result ─────────────────────────────────
        duration_ms = int((time.perf_counter() - start_time) * 1000)

        logger.info(
            "[reroute] node=%s — pass-through mode, %d branches configured, artifact=%s",
            node_id[:8],
            len(branches),
            input_artifact[:50],
        )

        return ComponentResult.success(
            output_artifacts=[input_artifact],  # Same artifact passed through
            metrics={
                "row_count": 0,  # No row processing in pass-through
                "duration_ms": duration_ms,
                "branch_count": len(branches),
            },
            metadata={
                "routing_mode": "inclusive",
                "is_reroute_passthrough": True,
                "branch_conditions": branch_conditions,
            },
        )

    # ─── SQL Condition Building (used by orchestrator for pre_filter) ─────

    @staticmethod
    def build_sql_where(conditions: list[dict[str, Any]], combinator: str = "and") -> str:
        """
        Build a SQL WHERE clause from a list of condition expressions.

        Used by the orchestrator to construct the pre_filter SQL for downstream nodes.
        Supports nested condition groups with AND/OR combinators.
        """
        if not conditions:
            return ""

        clause_parts = []
        for cond in conditions:
            # Check if this is a condition group (nested)
            if cond.get("type") == "group":
                children = cond.get("children", [])
                group_combinator = cond.get("combinator", "and")
                group_sql = RerouteComponent.build_sql_where(children, group_combinator)
                if group_sql:
                    clause_parts.append(f"({group_sql})")
                continue

            left = cond.get("left_operand", {})
            operator = cond.get("operator", "eq")
            right = cond.get("right_operand") or {}

            left_sql = RerouteComponent._operand_to_sql_static(left)
            if not left_sql:
                continue

            # Unary operators
            if operator == "is_null":
                clause_parts.append(f"{left_sql} IS NULL")
                continue
            if operator == "is_not_null":
                clause_parts.append(f"{left_sql} IS NOT NULL")
                continue

            right_sql = RerouteComponent._operand_to_sql_static(right)
            if not right_sql:
                continue

            # Binary operators
            op_map = {
                "eq": "=",
                "neq": "!=",
                "gt": ">",
                "lt": "<",
                "gte": ">=",
                "lte": "<=",
                "contains": "LIKE",
                "in": "IN",
            }

            if operator == "contains":
                clause_parts.append(f"{left_sql} LIKE '%' || {right_sql} || '%'")
            elif operator == "in":
                clause_parts.append(f"{left_sql} IN ({right_sql})")
            else:
                sql_op = op_map.get(operator, "=")
                clause_parts.append(f"{left_sql} {sql_op} {right_sql}")

        if not clause_parts:
            return ""

        joiner = " AND " if combinator == "and" else " OR "
        return joiner.join(clause_parts)

    @staticmethod
    def build_else_sql_where(negate_branches: list[dict[str, Any]]) -> str:
        """
        Build the Else branch WHERE clause by negating all other branch conditions.
        """
        negations = []
        for branch_cond in negate_branches:
            conditions = branch_cond.get("conditions", [])
            combinator = branch_cond.get("combinator", "and")
            branch_sql = RerouteComponent.build_sql_where(conditions, combinator)
            if branch_sql:
                negations.append(f"NOT ({branch_sql})")

        if not negations:
            return "1=1"  # No conditions to negate = everything

        return " AND ".join(negations)

    @staticmethod
    def _operand_to_sql_static(operand: dict[str, Any]) -> str:
        """Convert an Operand to a SQL expression string (static version)."""
        op_type = operand.get("type", "value")
        value = operand.get("value", "")

        if op_type == "column":
            if not value:
                return ""
            return f'"{value}"'
        elif op_type == "value":
            if not value and value != 0:
                return ""
            try:
                float(value)
                return str(value)
            except (ValueError, TypeError):
                escaped = str(value).replace("'", "''")
                return f"'{escaped}'"
        elif op_type == "function":
            return value if value else ""
        elif op_type == "custom_code":
            return value if value else ""
        elif op_type == "cast":
            cast_type = operand.get("cast_type", "")
            source = operand.get("source_operand", {})
            source_sql = RerouteComponent._operand_to_sql_static(source)
            if source_sql and cast_type:
                return f"CAST({source_sql} AS {cast_type})"
            return source_sql
        else:
            return value if value else ""

    # ─── Polars Filter Building (for parquet path) ────────────────────────

    @staticmethod
    def build_polars_filter(conditions: list[dict[str, Any]], combinator: str = "and"):
        """
        Build a Polars filter expression from condition definitions.

        Returns a Polars expression that can be used with df.filter().
        Returns None if no valid conditions.
        """
        import polars as pl

        exprs = []
        for cond in conditions:
            # Check if this is a condition group (nested)
            if cond.get("type") == "group":
                children = cond.get("children", [])
                group_combinator = cond.get("combinator", "and")
                group_expr = RerouteComponent.build_polars_filter(children, group_combinator)
                if group_expr is not None:
                    exprs.append(group_expr)
                continue

            left = cond.get("left_operand", {})
            operator = cond.get("operator", "eq")
            right = cond.get("right_operand") or {}

            left_expr = RerouteComponent._operand_to_polars(left)
            if left_expr is None:
                continue

            # Unary operators
            if operator == "is_null":
                exprs.append(left_expr.is_null())
                continue
            if operator == "is_not_null":
                exprs.append(left_expr.is_not_null())
                continue

            right_val = RerouteComponent._resolve_polars_right(right)

            # Binary operators
            if operator == "eq":
                exprs.append(left_expr == right_val)
            elif operator == "neq":
                exprs.append(left_expr != right_val)
            elif operator == "gt":
                exprs.append(left_expr > right_val)
            elif operator == "lt":
                exprs.append(left_expr < right_val)
            elif operator == "gte":
                exprs.append(left_expr >= right_val)
            elif operator == "lte":
                exprs.append(left_expr <= right_val)
            elif operator == "contains":
                if isinstance(right_val, str):
                    exprs.append(left_expr.cast(pl.Utf8).str.contains(right_val, literal=True))
            elif operator == "in":
                if isinstance(right_val, str):
                    items = [v.strip() for v in right_val.split(",")]
                    exprs.append(left_expr.is_in(items))
                elif isinstance(right_val, list):
                    exprs.append(left_expr.is_in(right_val))

        if not exprs:
            return None

        # Combine with AND/OR
        result = exprs[0]
        for expr in exprs[1:]:
            if combinator == "or":
                result = result | expr
            else:
                result = result & expr

        return result

    @staticmethod
    def build_polars_else_filter(negate_branches: list[dict[str, Any]]):
        """Build Polars filter for the Else branch (negation of all other branches)."""
        import polars as pl

        negations = []
        for branch_cond in negate_branches:
            conditions = branch_cond.get("conditions", [])
            combinator = branch_cond.get("combinator", "and")
            branch_expr = RerouteComponent.build_polars_filter(conditions, combinator)
            if branch_expr is not None:
                negations.append(~branch_expr)

        if not negations:
            return None  # No filter needed — pass all

        result = negations[0]
        for expr in negations[1:]:
            result = result & expr

        return result

    @staticmethod
    def _operand_to_polars(operand: dict[str, Any]):
        """Convert an operand to a Polars expression (left side)."""
        import polars as pl

        op_type = operand.get("type", "value")
        value = operand.get("value", "")

        if op_type == "column":
            if not value:
                return None
            return pl.col(value)
        elif op_type == "custom_code":
            # Can't easily convert custom code to Polars expr
            return None
        else:
            # For other types, try to use as column reference
            if value:
                return pl.col(value)
            return None

    @staticmethod
    def _resolve_polars_right(operand: dict[str, Any]):
        """Resolve right operand to a literal value for Polars comparison."""
        op_type = operand.get("type", "value")
        value = operand.get("value", "")

        if op_type == "value":
            # Try numeric coercion
            try:
                return int(value)
            except (ValueError, TypeError):
                pass
            try:
                return float(value)
            except (ValueError, TypeError):
                pass
            # Return as string
            return value
        elif op_type == "column":
            # Column-to-column comparison not directly supported in this simple builder
            return value
        else:
            return value
