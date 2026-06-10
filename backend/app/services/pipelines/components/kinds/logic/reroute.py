# backend/app/services/pipelines/components/kinds/logic/reroute.py

from __future__ import annotations

import logging
from typing import Any, Callable

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component

logger = logging.getLogger(__name__)


@register_component("logic:reroute")
class RerouteComponent(BasePipelineComponent):
    """Reroute — evaluates multiple branch conditions and routes records to matching outputs."""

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
                    "name": "branches",
                    "type": "custom",
                    "label": "Branches",
                    "description": "Routing branches with conditions",
                    "order": 1,
                    "custom_component": "reroute-branch-panel",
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
            max_outputs=-1,  # dynamic: variable based on branches
        )

    def get_templates(self) -> dict[str, str]:
        return {}

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {}

    def config_to_code(self, config: dict[str, Any], language: str) -> str:
        return ""

    def code_to_config(self, code: str, language: str) -> dict[str, Any]:
        return {}

    # ─── Runtime (SQL) Execution Path ─────────────────────────────────────

    async def _execute_runtime(
        self, config: dict[str, Any], context: "ComponentExecutionContext", input_artifact: str, node_id: str, start_time: float
    ) -> "ComponentResult":
        """
        Execute reroute via SQL on the runtime (Snowflake/Databricks).

        Creates a staging table per branch using WHERE clauses derived from
        branch conditions. Records matching no user branch go to the Else staging table.
        """
        from app.pipeline.component_context import ComponentResult
        from app.services.runtimes.factory import get_runtime_provider
        from app.temporal.activities._session import create_provider_session
        import time

        source_ref = input_artifact.replace("table_ref::", "")
        branches = config.get("branches", [])

        try:
            provider = get_runtime_provider(context.runtime_type, context.runtime_config)
            create_provider_session(provider, context.runtime_config)
        except Exception as e:
            return ComponentResult.failed(f"Failed to connect to runtime: {str(e)[:500]}")

        if not source_ref.startswith("(") and not source_ref.startswith('"'):
            source_ref = provider.quote_identifier(source_ref)

        safe_node = node_id.replace("-", "_").replace("::", "_")[:20]
        run_prefix = context.run_id.replace("-", "")[:8] if hasattr(context, "run_id") and context.run_id else "run"

        output_artifacts: list[str] = []
        branch_artifacts: dict[str, str] = {}
        branch_counts: dict[str, int] = {}

        # Build WHERE clause per branch from conditions
        all_branch_wheres: list[str] = []

        for branch in branches:
            branch_id = branch.get("id", "")
            branch_label = branch.get("label", branch_id)
            conditions = branch.get("conditions", [])
            combinator = branch.get("combinator", "and")

            if not conditions:
                # No conditions = match nothing (branch will be empty)
                where_clause = "1=0"
            else:
                clause_parts = []
                for cond in conditions:
                    sql_part = self._condition_to_sql(cond, provider)
                    if sql_part:
                        clause_parts.append(sql_part)

                if not clause_parts:
                    where_clause = "1=0"
                else:
                    joiner = " AND " if combinator == "and" else " OR "
                    where_clause = joiner.join(clause_parts)

            all_branch_wheres.append(where_clause)

            # Create staging table for this branch
            staging_name = f"__stage_{run_prefix}_{safe_node}_{branch_id.replace('-', '_')[:12]}"
            sql = f"SELECT * FROM {source_ref} WHERE {where_clause}"

            try:
                result = provider.create_staging_table(staging_name, sql)
                row_count = result.get("row_count", 0)
                qualified_staging = result.get("table_name", staging_name)
            except Exception as e:
                return ComponentResult.failed(
                    f"Reroute branch '{branch_label}' failed: {str(e)[:500]}"
                )

            artifact_ref = f"table_ref::{qualified_staging}"
            output_artifacts.append(artifact_ref)
            branch_artifacts[branch_id] = artifact_ref
            branch_counts[branch_id] = row_count

        # Create Else branch — records not matching any user branch
        if all_branch_wheres:
            negated = " AND ".join(f"NOT ({w})" for w in all_branch_wheres if w != "1=0")
            if not negated:
                else_where = "1=1"
            else:
                else_where = negated
        else:
            else_where = "1=1"

        else_staging_name = f"__stage_{run_prefix}_{safe_node}_else"
        else_sql = f"SELECT * FROM {source_ref} WHERE {else_where}"

        try:
            result = provider.create_staging_table(else_staging_name, else_sql)
            else_row_count = result.get("row_count", 0)
            else_qualified = result.get("table_name", else_staging_name)
        except Exception as e:
            return ComponentResult.failed(f"Reroute 'Else' branch failed: {str(e)[:500]}")

        else_artifact_ref = f"table_ref::{else_qualified}"
        output_artifacts.append(else_artifact_ref)
        branch_artifacts["else"] = else_artifact_ref
        branch_counts["else"] = else_row_count

        # ── Return result ─────────────────────────────────────────────────
        duration_ms = int((time.perf_counter() - start_time) * 1000)
        total_routed = sum(branch_counts.values())

        logger.info(
            "[reroute] node=%s runtime mode — routed to %d branches in %dms. Counts: %s",
            node_id[:8], len(branches) + 1, duration_ms, branch_counts,
        )

        return ComponentResult.success(
            output_artifacts=output_artifacts,
            metrics={
                "row_count": total_routed,
                "input_row_count": total_routed,
                "total_routed_records": total_routed,
                "branch_count": len(branches) + 1,
                "duration_ms": duration_ms,
                "mode": "runtime_staging",
            },
            metadata={
                "routing_mode": "inclusive",
                "branch_artifacts": branch_artifacts,
                "branch_counts": branch_counts,
            },
        )

    def _condition_to_sql(self, condition: dict[str, Any], provider: "Any") -> str:
        """Convert a single ConditionExpression to a SQL WHERE clause fragment."""
        left = condition.get("left_operand", {})
        operator = condition.get("operator", "eq")
        right = condition.get("right_operand") or {}

        left_sql = self._operand_to_sql(left, provider)
        if not left_sql:
            return ""

        # Unary operators
        if operator == "is_null":
            return f"{left_sql} IS NULL"
        if operator == "is_not_null":
            return f"{left_sql} IS NOT NULL"

        right_sql = self._operand_to_sql(right, provider)
        if not right_sql:
            return ""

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
        sql_op = op_map.get(operator, "=")

        if operator == "contains":
            return f"{left_sql} LIKE '%' || {right_sql} || '%'"
        if operator == "in":
            return f"{left_sql} IN ({right_sql})"

        return f"{left_sql} {sql_op} {right_sql}"

    def _operand_to_sql(self, operand: dict[str, Any], provider: "Any") -> str:
        """Convert an Operand to a SQL expression string."""
        op_type = operand.get("type", "value")
        value = operand.get("value", "")

        if op_type == "column":
            if not value:
                return ""
            # Use quoted identifier — upstream staging tables in Snowflake use
            # quoted column names, so we must match with double-quoted identifiers
            return provider.quote_identifier(value) if hasattr(provider, "quote_identifier") else f'"{value}"'
        elif op_type == "value":
            if not value and value != 0:
                return ""
            # Try numeric, otherwise quote as string
            try:
                float(value)
                return str(value)
            except (ValueError, TypeError):
                escaped = str(value).replace("'", "''")
                return f"'{escaped}'"
        elif op_type == "function":
            # Use the composed value directly (e.g. "UPPER(col)")
            return value if value else ""
        elif op_type == "custom_code":
            return value if value else ""
        elif op_type == "cast":
            cast_type = operand.get("cast_type", "")
            source = operand.get("source_operand", {})
            source_sql = self._operand_to_sql(source, provider)
            if source_sql and cast_type:
                return f"CAST({source_sql} AS {cast_type})"
            return source_sql
        else:
            # Fallback — use raw value
            return value if value else ""

    # ─── Condition Compilation & Evaluation ───────────────────────────────

    def _compile_conditions(
        self, branches: list[dict[str, Any]]
    ) -> dict[str, dict[str, Any]]:
        """
        Pre-compile branch conditions into evaluable expressions.

        Returns a dict mapping branch_id -> {"evaluator": callable, "branch": branch_dict}.
        Raises ValueError on syntax issues, including the branch label/id for identification.
        """
        compiled: dict[str, dict[str, Any]] = {}
        for branch in branches:
            branch_id = branch.get("id", "")
            branch_label = branch.get("label", branch_id)
            conditions = branch.get("conditions", [])
            combinator = branch.get("combinator", "and")

            try:
                evaluator = self._build_evaluator(conditions, combinator)
                compiled[branch_id] = {
                    "evaluator": evaluator,
                    "branch": branch,
                }
            except Exception as e:
                raise ValueError(
                    f"Syntax error in branch '{branch_label}' (id={branch_id}): {e}"
                ) from e

        return compiled

    def _build_evaluator(
        self, conditions: list[dict[str, Any]], combinator: str
    ) -> Callable[[dict[str, Any]], bool]:
        """
        Construct a callable from condition expressions supporting all comparison operators.

        Supports operators: eq, neq, gt, lt, gte, lte, contains, in, is_null, is_not_null.
        Supports AND/OR combinators for combining multiple conditions within a branch.

        Returns a function (record: dict) -> bool.
        Raises ValueError if a condition expression is malformed.
        """
        if not conditions:
            raise ValueError("Branch has no conditions defined")

        # Pre-validate each condition expression structure
        condition_evaluators: list[Callable[[dict[str, Any]], bool]] = []
        for condition in conditions:
            left_operand = condition.get("left_operand")
            operator = condition.get("operator")

            if not left_operand:
                raise ValueError(
                    f"Condition '{condition.get('id', '?')}' is missing a left operand"
                )
            if not operator:
                raise ValueError(
                    f"Condition '{condition.get('id', '?')}' is missing an operator"
                )

            valid_operators = {
                "eq", "neq", "gt", "lt", "gte", "lte",
                "contains", "in", "is_null", "is_not_null",
            }
            if operator not in valid_operators:
                raise ValueError(
                    f"Condition '{condition.get('id', '?')}' has invalid operator '{operator}'"
                )

            right_operand = condition.get("right_operand")
            # Unary operators don't need a right operand
            if operator not in ("is_null", "is_not_null") and not right_operand:
                raise ValueError(
                    f"Condition '{condition.get('id', '?')}' operator '{operator}' "
                    f"requires a right operand"
                )

            # Build a single-condition evaluator closure
            condition_evaluators.append(
                self._build_single_condition_evaluator(left_operand, operator, right_operand)
            )

        # Combine using AND/OR combinator
        if combinator.lower() == "or":

            def or_evaluator(record: dict[str, Any]) -> bool:
                return any(eval_fn(record) for eval_fn in condition_evaluators)

            return or_evaluator
        else:
            # Default to AND

            def and_evaluator(record: dict[str, Any]) -> bool:
                return all(eval_fn(record) for eval_fn in condition_evaluators)

            return and_evaluator

    def _build_single_condition_evaluator(
        self,
        left_operand: dict[str, Any],
        operator: str,
        right_operand: dict[str, Any] | None,
    ) -> Callable[[dict[str, Any]], bool]:
        """
        Build an evaluator for a single condition expression.

        Resolves operand values from the record at evaluation time.
        """

        def evaluator(record: dict[str, Any]) -> bool:
            left_val = self._resolve_operand(left_operand, record)
            right_val = (
                self._resolve_operand(right_operand, record)
                if right_operand
                else None
            )
            return self._apply_operator(left_val, operator, right_val)

        return evaluator

    def _resolve_operand(
        self, operand: dict[str, Any], record: dict[str, Any]
    ) -> Any:
        """
        Resolve an operand to its actual value given a record.

        For 'column' type: looks up the column value in the record.
        For 'value' type: returns the literal value (with type coercion attempt).
        For other types: returns the raw value string.

        Raises KeyError if a column reference is not found in the record.
        """
        operand_type = operand.get("type", "value")
        value = operand.get("value", "")

        if operand_type == "column":
            if value not in record:
                raise KeyError(value)
            return record[value]
        elif operand_type == "value":
            return self._coerce_value(value)
        else:
            # For function, cast, custom_code, config_param, etc.
            # Return raw value — advanced evaluation can be extended later
            return self._coerce_value(value)

    def _coerce_value(self, value: Any) -> Any:
        """
        Attempt to coerce a string value to a numeric type if possible.
        Returns the original value if coercion fails.
        """
        if value is None:
            return None
        if isinstance(value, (int, float, bool)):
            return value
        if isinstance(value, str):
            # Try integer first
            try:
                return int(value)
            except (ValueError, TypeError):
                pass
            # Try float
            try:
                return float(value)
            except (ValueError, TypeError):
                pass
            # Check for boolean-like strings
            if value.lower() in ("true",):
                return True
            if value.lower() in ("false",):
                return False
            # Check for null-like strings
            if value.lower() in ("null", "none", ""):
                return None
        return value

    def _apply_operator(self, left: Any, operator: str, right: Any) -> bool:
        """
        Apply a comparison operator to left and right values.

        Supports: eq, neq, gt, lt, gte, lte, contains, in, is_null, is_not_null.
        """
        if operator == "is_null":
            return left is None
        elif operator == "is_not_null":
            return left is not None
        elif operator == "eq":
            return left == right
        elif operator == "neq":
            return left != right
        elif operator == "gt":
            return self._safe_compare(left, right, lambda a, b: a > b)
        elif operator == "lt":
            return self._safe_compare(left, right, lambda a, b: a < b)
        elif operator == "gte":
            return self._safe_compare(left, right, lambda a, b: a >= b)
        elif operator == "lte":
            return self._safe_compare(left, right, lambda a, b: a <= b)
        elif operator == "contains":
            if left is None:
                return False
            return str(right) in str(left)
        elif operator == "in":
            if right is None:
                return False
            # 'in' operator: right operand should be a list or comma-separated string
            if isinstance(right, str):
                items = [self._coerce_value(v.strip()) for v in right.split(",")]
            elif isinstance(right, (list, tuple)):
                items = list(right)
            else:
                items = [right]
            return left in items
        else:
            return False

    def _safe_compare(
        self, left: Any, right: Any, op: Callable[[Any, Any], bool]
    ) -> bool:
        """
        Safely apply a comparison operator, returning False if types are incompatible
        or values are None.
        """
        if left is None or right is None:
            return False
        try:
            return op(left, right)
        except TypeError:
            return False

    def _evaluate_record(
        self, record: dict[str, Any], evaluator: Callable[[dict[str, Any]], bool]
    ) -> bool:
        """
        Evaluate a single record against a compiled evaluator.

        Returns True if the record satisfies the branch conditions, False otherwise.
        Raises KeyError if a referenced column is not found in the record.
        """
        return evaluator(record)

    # ─── Component Execution ──────────────────────────────────────────────

    def get_input_contract(self) -> dict[str, Any]:
        return {"requires_parquet": True, "min_inputs": 1}

    def get_output_contract(self) -> dict[str, Any]:
        return {"produces_parquet": True}

    async def execute(self, config: dict[str, Any], context: "ComponentExecutionContext") -> "ComponentResult":
        """
        Execute the Reroute Node: evaluate all records against branch conditions
        using inclusive routing logic and write per-branch output parquet files.

        Inclusive routing means each record is evaluated against ALL branch conditions
        independently. A record matching multiple branches is routed to all of them.
        Records matching no user-defined branch are routed to the "else" default branch.

        Returns ComponentResult.success() with routing metadata on success.
        Returns ComponentResult.failed() on syntax errors with branch identification.
        """
        from app.pipeline.component_context import ComponentResult
        import polars as pl
        import os
        import time

        start_time = time.perf_counter()
        node_id = config.get("node_id", context.node_id)

        # ── 1. Validate input ─────────────────────────────────────────────
        if not context.input_artifacts:
            return ComponentResult.failed("Reroute requires at least one input artifact")

        input_path = context.input_artifacts[0]
        is_table_ref = input_path.startswith("table_ref::")

        if is_table_ref:
            # Runtime path — use SQL-based routing via staging tables
            return await self._execute_runtime(config, context, input_path, node_id, start_time)

        if not os.path.exists(input_path):
            return ComponentResult.failed(f"Input artifact not found: {input_path}")

        # ── 2. Read upstream parquet ──────────────────────────────────────
        try:
            df = pl.read_parquet(input_path)
        except Exception as e:
            return ComponentResult.failed(f"Failed to read input parquet: {e}")

        input_row_count = len(df)
        records = df.to_dicts()

        # ── 3. Load and compile branch conditions ─────────────────────────
        branches = config.get("branches", [])

        try:
            compiled_conditions = self._compile_conditions(branches)
        except ValueError as e:
            return ComponentResult.failed(str(e))

        # ── 4. Evaluate each record against all branches (inclusive routing)
        # Initialize routing buckets: one per user branch + "else"
        routed: dict[str, list[dict[str, Any]]] = {
            branch.get("id", ""): [] for branch in branches
        }
        routed["else"] = []

        for record in records:
            matched_any = False

            for branch_id, compiled in compiled_conditions.items():
                branch_info = compiled["branch"]
                evaluator = compiled["evaluator"]
                try:
                    if self._evaluate_record(record, evaluator):
                        routed[branch_id].append(record)
                        matched_any = True
                except KeyError as e:
                    # Missing column — treat condition as not satisfied, log warning
                    logger.warning(
                        "[reroute] node=%s branch='%s': column %s not found in record, "
                        "treating condition as not satisfied",
                        node_id[:8],
                        branch_info.get("label", branch_id),
                        e,
                    )

            # Route to default "else" branch if no user-defined branch matched
            if not matched_any:
                routed["else"].append(record)

        # ── 5. Write output parquet artifacts per branch ──────────────────
        output_artifacts: list[str] = []
        branch_artifacts: dict[str, str] = {}
        branch_counts: dict[str, int] = {}

        # Write user branches
        for branch in branches:
            branch_id = branch.get("id", "")
            branch_label = branch.get("label", branch_id)
            branch_records = routed.get(branch_id, [])
            branch_counts[branch_id] = len(branch_records)

            suffix = f"_{branch_id}"
            output_path = context.output_path(node_id, suffix)

            try:
                if branch_records:
                    branch_df = pl.DataFrame(branch_records)
                else:
                    # Write empty dataframe with same schema
                    branch_df = df.clear()
                branch_df.write_parquet(output_path, compression="snappy")
            except Exception as e:
                return ComponentResult.failed(
                    f"Failed to write output for branch '{branch_label}': {e}"
                )

            output_artifacts.append(output_path)
            branch_artifacts[branch_id] = output_path

        # Write "else" (default) branch
        else_records = routed["else"]
        branch_counts["else"] = len(else_records)

        else_output_path = context.output_path(node_id, "_else")
        try:
            if else_records:
                else_df = pl.DataFrame(else_records)
            else:
                else_df = df.clear()
            else_df.write_parquet(else_output_path, compression="snappy")
        except Exception as e:
            return ComponentResult.failed(
                f"Failed to write output for default branch 'Else': {e}"
            )

        output_artifacts.append(else_output_path)
        branch_artifacts["else"] = else_output_path

        # ── 6. Return result with routing metadata ────────────────────────
        duration_ms = int((time.perf_counter() - start_time) * 1000)
        total_routed = sum(branch_counts.values())

        logger.info(
            "[reroute] node=%s — %d input records routed to %d branches in %dms. "
            "Branch counts: %s",
            node_id[:8],
            input_row_count,
            len(branches) + 1,  # user branches + else
            duration_ms,
            branch_counts,
        )

        return ComponentResult.success(
            output_artifacts=output_artifacts,
            metrics={
                "row_count": input_row_count,
                "input_row_count": input_row_count,
                "total_routed_records": total_routed,
                "branch_count": len(branches) + 1,
                "duration_ms": duration_ms,
            },
            metadata={
                "routing_mode": "inclusive",
                "branch_artifacts": branch_artifacts,
                "branch_counts": branch_counts,
            },
        )
