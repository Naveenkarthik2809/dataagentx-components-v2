# backend/app/services/pipelines/components/kinds/transform/filter.py

from __future__ import annotations

import logging
import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component

logger = logging.getLogger(__name__)


@register_component("transform-pipeline:filter")
class FilterComponent(BasePipelineComponent):
    """Filter transform — applies WHERE clause filtering to data."""

    def get_component_type(self) -> str:
        return "transform-pipeline:filter"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "transform"

    def get_supported_languages(self) -> list[str]:
        return ["sql", "python", "snowpark"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Filter"

    def get_description(self) -> str:
        return "Filter rows using WHERE clause conditions"

    def get_icon(self) -> str:
        return "filter"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "transformConfig",
                    "type": "transform-config",
                    "label": "Filter Configuration",
                    "description": "Configure filter conditions",
                    "order": 1,
                    "tableColumns": [
                        {"key": "column", "label": "Column", "fieldType": "column-select", "placeholder": "Select column"},
                        {"key": "operator", "label": "Operator", "fieldType": "select", "options": [
                            {"label": "Equals", "value": "eq"},
                            {"label": "Not Equals", "value": "neq"},
                            {"label": "Greater Than", "value": "gt"},
                            {"label": "Less Than", "value": "lt"},
                            {"label": ">=", "value": "gte"},
                            {"label": "<=", "value": "lte"},
                        ]},
                        {"key": "value", "label": "Value", "fieldType": "text", "placeholder": "Enter value"},
                    ],
                    "itemLabel": "Filter Condition",
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"filter_column": "", "filter_operator": "eq", "filter_value": ""}

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=True,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["transformation"],
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "sql": (
                "SELECT *\nFROM source_data\nWHERE {{filter_expression}};"
            ),
            "python": (
                "import pandas as pd\n\n\n"
                "def transform(df: pd.DataFrame) -> pd.DataFrame:\n"
                "    return df[{{filter_expression}}]"
            ),
            "snowpark": (
                "from snowflake.snowpark.functions import col, lit\n\n"
                "result = df.filter({{filter_expression}})"
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        # Extract from new transformConfig.items table structure
        transform_config = config.get("transform_config") or config.get("transformConfig") or {}
        items = transform_config.get("items", []) if isinstance(transform_config, dict) else []

        # Fallback to legacy flat config
        if not items:
            col = config.get("filter_column", "")
            op = config.get("filter_operator", "eq")
            val = config.get("filter_value", "")
            if col:
                items = [{"column": col, "operator": op, "value": val}]

        # Build filter expressions from items (multiple conditions joined with AND)
        conditions = []
        for item in items:
            col = item.get("column", "")
            op = item.get("operator", "eq")
            val = item.get("value", "")
            if not col:
                continue
            col_ref = self.column_ref(col, language)
            val_ref = self.literal(val, language)
            conditions.append(self.comparison(col_ref, op, val_ref, language))

        if not conditions:
            return {"filter_expression": "1=1"}

        joiner = " AND " if language == "sql" else " & "
        return {"filter_expression": joiner.join(conditions)}

    def config_to_code(self, config: dict[str, Any], language: str) -> str:
        if language not in self.get_supported_languages():
            raise ValueError(
                f"Language '{language}' not supported by {self.get_component_type()}. "
                f"Supported: {self.get_supported_languages()}"
            )
        templates = self.get_templates()
        placeholders = self.build_placeholders(config, language)
        return self.interpolate_template(templates[language], placeholders)

    def code_to_config(self, code: str, language: str) -> dict[str, Any]:
        config: dict[str, Any] = {}
        if language == "sql":
            where_match = re.search(r"WHERE\s+(\w+)\s*(=|!=|>|<|>=|<=)\s*'?([^';]+)'?", code)
            if where_match:
                config["filter_column"] = where_match.group(1)
                op_reverse = {"=": "eq", "!=": "neq", ">": "gt", "<": "lt", ">=": "gte", "<=": "lte"}
                config["filter_operator"] = op_reverse.get(where_match.group(2), "eq")
                config["filter_value"] = where_match.group(3).strip().strip("'")
        elif language == "python":
            match = re.search(r'df\["(\w+)"\]\s*(==|!=|>|<|>=|<=)\s*"?([^"\]]+)"?', code)
            if match:
                config["filter_column"] = match.group(1)
                op_reverse = {"==": "eq", "!=": "neq", ">": "gt", "<": "lt", ">=": "gte", "<=": "lte"}
                config["filter_operator"] = op_reverse.get(match.group(2), "eq")
                config["filter_value"] = match.group(3).strip().strip('"')
        return config


    # ─── Component Execution ──────────────────────────────────────────────

    def get_input_contract(self) -> dict[str, Any]:
        return {"requires_parquet": True, "min_inputs": 1}

    def get_output_contract(self) -> dict[str, Any]:
        return {"produces_parquet": True}

    async def execute(
        self,
        config: dict[str, Any],
        context: "Any",
    ) -> "Any":
        """
        Apply filter conditions to upstream Parquet data → write filtered Parquet.

        Reads from context.input_artifacts[0], applies Polars filter expressions
        built from the component's transformConfig items, and writes the result.

        Config keys expected:
        - transformConfig.items: list of {column, operator, value} dicts
        - OR legacy: filter_column, filter_operator, filter_value
        """
        from app.pipeline.component_context import ComponentResult
        import polars as pl
        import os
        import time

        start_time = time.perf_counter()
        node_id = config.get("node_id", context.node_id)

        # ── 1. Validate input ─────────────────────────────────────────────
        if not context.input_artifacts:
            return ComponentResult.failed("Filter requires at least one input artifact (parquet file)")

        input_path = context.input_artifacts[0]
        if not os.path.exists(input_path):
            return ComponentResult.failed(f"Input artifact not found: {input_path}")

        # ── 2. Read upstream parquet ──────────────────────────────────────
        try:
            df = pl.read_parquet(input_path)
        except Exception as e:
            return ComponentResult.failed(f"Failed to read input parquet: {e}")

        input_row_count = len(df)

        # ── 3. Build filter conditions ────────────────────────────────────
        transform_config = config.get("transform_config") or config.get("transformConfig") or {}
        items = transform_config.get("items", []) if isinstance(transform_config, dict) else []

        # Fallback to legacy flat config
        if not items:
            col = config.get("filter_column", "")
            op = config.get("filter_operator", "eq")
            val = config.get("filter_value", "")
            if col:
                items = [{"column": col, "operator": op, "value": val}]

        # ── 4. Apply Polars filter expressions ────────────────────────────
        if items:
            try:
                filter_expr = self._build_polars_filter(items, df.schema)
                if filter_expr is not None:
                    df = df.filter(filter_expr)
            except Exception as e:
                return ComponentResult.failed(f"Filter expression failed: {e}")

        # ── 5. Write result to output parquet ─────────────────────────────
        output_path = context.output_path(node_id)

        try:
            df.write_parquet(output_path, compression="snappy")
        except Exception as e:
            return ComponentResult.failed(f"Failed to write output parquet: {e}")

        # ── 6. Return result ──────────────────────────────────────────────
        duration_ms = int((time.perf_counter() - start_time) * 1000)
        output_row_count = len(df)
        size_bytes = os.path.getsize(output_path) if os.path.exists(output_path) else 0

        logger.info(
            "[filter] node=%s — %d → %d rows (filtered %d) in %dms",
            node_id[:8], input_row_count, output_row_count,
            input_row_count - output_row_count, duration_ms,
        )

        return ComponentResult.success(
            output_artifacts=[output_path],
            metrics={
                "row_count": output_row_count,
                "input_row_count": input_row_count,
                "filtered_count": input_row_count - output_row_count,
                "size_bytes": size_bytes,
                "duration_ms": duration_ms,
            },
        )

    def _build_polars_filter(
        self,
        items: list[dict[str, Any]],
        schema: Any,
    ) -> Any:
        """
        Build a Polars filter expression from a list of condition items.

        Each item: {"column": "name", "operator": "eq|neq|gt|lt|gte|lte", "value": "..."}
        Multiple items are combined with AND.
        """
        import polars as pl

        op_map = {
            "eq": lambda col, val: col == val,
            "neq": lambda col, val: col != val,
            "gt": lambda col, val: col > val,
            "lt": lambda col, val: col < val,
            "gte": lambda col, val: col >= val,
            "lte": lambda col, val: col <= val,
        }

        expressions = []
        for item in items:
            col_name = item.get("column", "")
            operator = item.get("operator", "eq")
            value = item.get("value", "")

            if not col_name:
                continue

            # Skip if column doesn't exist in the schema
            if col_name not in schema.names():
                logger.warning("[filter] column '%s' not found in schema, skipping", col_name)
                continue

            # Attempt numeric coercion for numeric columns
            col_dtype = schema[col_name]
            coerced_value: Any = value
            if col_dtype in (pl.Int8, pl.Int16, pl.Int32, pl.Int64,
                             pl.UInt8, pl.UInt16, pl.UInt32, pl.UInt64):
                try:
                    coerced_value = int(value)
                except (ValueError, TypeError):
                    pass
            elif col_dtype in (pl.Float32, pl.Float64):
                try:
                    coerced_value = float(value)
                except (ValueError, TypeError):
                    pass

            col_expr = pl.col(col_name)
            op_fn = op_map.get(operator)
            if op_fn:
                expressions.append(op_fn(col_expr, coerced_value))

        if not expressions:
            return None

        # Combine with AND
        combined = expressions[0]
        for expr in expressions[1:]:
            combined = combined & expr

        return combined
