"""
ConditionBuilder — language-aware expression generator for pipeline nodes.

Converts UI config (rule trees, column references, operators) into
executable expressions for any target language. Used by build_placeholders()
to produce language-specific values for template interpolation.

Supported languages:
- sql / snowsql: Standard SQL (Snowflake dialect)
- python_snowpark: Snowpark col/lit/when syntax
- python_pyspark: PySpark F.col/F.lit/F.when syntax
- python: Pandas df["col"] syntax

Usage:
    cb = ConditionBuilder("python_snowpark")
    expr = cb.build_condition(rules, "and")
    # → '(col("age") >= lit(18)) & (col("status") == lit("VIP"))'
"""

from __future__ import annotations

from typing import Any


class ConditionBuilder:
    """Builds expressions in a target language from abstract rule configs."""

    def __init__(self, language: str = "sql"):
        self.language = language.lower().strip()
        self._is_sql = self.language in ("sql", "snowsql")
        self._is_snowpark = self.language in ("python_snowpark",)
        self._is_pyspark = self.language in ("python_pyspark",)
        self._is_pandas = self.language in ("python",)

    # ─── Core: Recursive Rule Tree → Expression ──────────────────────────

    def build_condition(self, rules: list[dict], combinator: str = "and") -> str:
        """
        Recursively compile a rule tree into a condition expression.

        Args:
            rules: List of rule dicts. Each is either:
                - Simple: {"column": str, "operator": str, "value": str}
                - Group:  {"type": "group", "combinator": str, "children": [...]}
            combinator: "and" | "or" — how to join top-level rules.

        Returns:
            Expression string in the target language.
        """
        parts: list[str] = []

        for rule in rules:
            if not isinstance(rule, dict):
                continue

            if rule.get("type") == "group":
                children = rule.get("children") or rule.get("rules") or []
                inner_comb = (rule.get("combinator") or "and")
                inner = self.build_condition(children, inner_comb)
                if inner and inner != self._true_literal():
                    parts.append(f"({inner})")
            else:
                expr = self.comparison(
                    rule.get("column", ""),
                    rule.get("operator", "eq"),
                    rule.get("value", ""),
                )
                if expr:
                    parts.append(expr)

        if not parts:
            return self._true_literal()

        joiner = self._combinator_joiner(combinator)
        return joiner.join(parts)

    # ─── Primitives ──────────────────────────────────────────────────────

    def column_ref(self, name: str) -> str:
        """Build a column reference."""
        if not name:
            return ""
        if self._is_sql:
            return f'"{name}"'
        elif self._is_snowpark:
            return f'col("{name}")'
        elif self._is_pyspark:
            return f'F.col("{name}")'
        elif self._is_pandas:
            return f'df["{name}"]'
        return f'"{name}"'

    def literal(self, value: str) -> str:
        """Build a literal value."""
        is_numeric = self._is_numeric(value)
        if self._is_sql:
            return value if is_numeric else f"'{value}'"
        elif self._is_snowpark:
            return f"lit({value})" if is_numeric else f'lit("{value}")'
        elif self._is_pyspark:
            return f"F.lit({value})" if is_numeric else f'F.lit("{value}")'
        elif self._is_pandas:
            return value if is_numeric else f'"{value}"'
        return value if is_numeric else f"'{value}'"

    def comparison(self, column: str, operator: str, value: str = "") -> str:
        """Build a comparison expression."""
        if not column:
            return ""

        col = self.column_ref(column)
        val = self.literal(value) if value else ""

        if self._is_sql:
            return self._comparison_sql(col, operator, value, val)
        elif self._is_snowpark:
            return self._comparison_snowpark(col, operator, value, val)
        elif self._is_pyspark:
            return self._comparison_pyspark(col, operator, value, val)
        elif self._is_pandas:
            return self._comparison_pandas(col, operator, value, val)
        return self._comparison_sql(col, operator, value, val)

    def case_when(self, condition: str, then_val: str, else_val: str, alias: str) -> str:
        """Build a CASE WHEN / when().otherwise() expression."""
        if self._is_sql:
            return (
                f"CASE WHEN ({condition}) THEN '{then_val}' "
                f"ELSE '{else_val}' END AS \"{alias}\""
            )
        elif self._is_snowpark:
            return (
                f'when({condition}, lit("{then_val}"))'
                f'.otherwise(lit("{else_val}")).alias("{alias}")'
            )
        elif self._is_pyspark:
            return (
                f'F.when({condition}, F.lit("{then_val}"))'
                f'.otherwise(F.lit("{else_val}")).alias("{alias}")'
            )
        elif self._is_pandas:
            return f'np.where({condition}, "{then_val}", "{else_val}")'
        return f"CASE WHEN ({condition}) THEN '{then_val}' ELSE '{else_val}' END AS \"{alias}\""

    def is_null(self, column: str) -> str:
        """Build an IS NULL check."""
        col = self.column_ref(column)
        if self._is_sql:
            return f'{col} IS NULL'
        elif self._is_snowpark:
            return f'{col}.is_null()'
        elif self._is_pyspark:
            return f'{col}.isNull()'
        elif self._is_pandas:
            return f'{col}.isna()'
        return f'{col} IS NULL'

    def is_not_null(self, column: str) -> str:
        """Build an IS NOT NULL check."""
        col = self.column_ref(column)
        if self._is_sql:
            return f'{col} IS NOT NULL'
        elif self._is_snowpark:
            return f'~{col}.is_null()'
        elif self._is_pyspark:
            return f'{col}.isNotNull()'
        elif self._is_pandas:
            return f'{col}.notna()'
        return f'{col} IS NOT NULL'

    def coalesce(self, column: str, default: str) -> str:
        """Build a COALESCE / fillna expression."""
        col = self.column_ref(column)
        val = self.literal(default)
        if self._is_sql:
            return f'COALESCE({col}, {val})'
        elif self._is_snowpark:
            return f'coalesce({col}, {val})'
        elif self._is_pyspark:
            return f'F.coalesce({col}, {val})'
        elif self._is_pandas:
            return f'{col}.fillna({val})'
        return f'COALESCE({col}, {val})'

    def cast(self, column: str, to_type: str) -> str:
        """Build a CAST / astype expression."""
        col = self.column_ref(column)
        if self._is_sql:
            return f'CAST({col} AS {to_type.upper()})'
        elif self._is_snowpark:
            return f'{col}.cast("{to_type.lower()}")'
        elif self._is_pyspark:
            return f'{col}.cast("{to_type.lower()}")'
        elif self._is_pandas:
            type_map = {
                "integer": "int64", "bigint": "int64", "int": "int64",
                "float": "float64", "double": "float64", "decimal": "float64",
                "varchar": "str", "string": "str", "text": "str",
                "boolean": "bool", "date": "datetime64[ns]",
                "timestamp": "datetime64[ns]",
            }
            pd_type = type_map.get(to_type.lower(), "str")
            return f'{col}.astype("{pd_type}")'
        return f'CAST({col} AS {to_type.upper()})'

    def window_row_number(
        self, partition_cols: list[str], order_col: str, direction: str = "ASC"
    ) -> str:
        """Build a ROW_NUMBER() OVER window expression."""
        if self._is_sql:
            parts = ", ".join(f'"{c}"' for c in partition_cols)
            return (
                f'ROW_NUMBER() OVER (PARTITION BY {parts} '
                f'ORDER BY "{order_col}" {direction.upper()})'
            )
        elif self._is_snowpark:
            part_cols = ", ".join(f'col("{c}")' for c in partition_cols)
            order_expr = f'col("{order_col}").desc()' if direction.upper() == "DESC" else f'col("{order_col}")'
            return (
                f'row_number().over(Window.partition_by({part_cols})'
                f'.order_by({order_expr}))'
            )
        elif self._is_pyspark:
            part_cols = ", ".join(f'F.col("{c}")' for c in partition_cols)
            order_expr = f'F.col("{order_col}").desc()' if direction.upper() == "DESC" else f'F.col("{order_col}")'
            return (
                f'F.row_number().over(Window.partitionBy({part_cols})'
                f'.orderBy({order_expr}))'
            )
        elif self._is_pandas:
            cols_str = ", ".join(f'"{c}"' for c in partition_cols)
            asc = direction.upper() != "DESC"
            return f'df.groupby([{cols_str}]).cumcount(ascending={asc}) + 1'
        return f'ROW_NUMBER() OVER (PARTITION BY {", ".join(partition_cols)} ORDER BY {order_col} {direction})'

    def aggregate_fn(self, fn: str, column: str, alias: str = "") -> str:
        """Build an aggregate function call."""
        col = self.column_ref(column)
        fn_upper = fn.upper()
        fn_lower = fn.lower()
        alias_part = f' AS "{alias}"' if alias else ""

        if self._is_sql:
            if fn_lower == "count" and column == "*":
                return f'COUNT(*){alias_part}'
            return f'{fn_upper}({col}){alias_part}'
        elif self._is_snowpark:
            fn_map = {"count": "count", "sum": "sum_", "avg": "avg", "min": "min_", "max": "max_"}
            sf_fn = fn_map.get(fn_lower, fn_lower)
            alias_call = f'.alias("{alias}")' if alias else ""
            if fn_lower == "count" and column == "*":
                return f'count("*"){alias_call}'
            return f'{sf_fn}({col}){alias_call}'
        elif self._is_pyspark:
            alias_call = f'.alias("{alias}")' if alias else ""
            if fn_lower == "count" and column == "*":
                return f'F.count("*"){alias_call}'
            return f'F.{fn_lower}({col}){alias_call}'
        elif self._is_pandas:
            return f'("{column}", "{fn_lower}")'
        return f'{fn_upper}({col}){alias_part}'

    def string_fn(self, fn: str, column: str) -> str:
        """Build a string function (trim, lower, upper, etc.)."""
        col = self.column_ref(column)
        if self._is_sql:
            fn_map = {"trim": f"TRIM({col})", "lower": f"LOWER({col})",
                      "upper": f"UPPER({col})", "title": f"INITCAP({col})"}
            return fn_map.get(fn, f"{fn.upper()}({col})")
        elif self._is_snowpark:
            fn_map = {"trim": f"trim({col})", "lower": f"lower({col})",
                      "upper": f"upper({col})", "title": f"initcap({col})"}
            return fn_map.get(fn, f"{fn}({col})")
        elif self._is_pyspark:
            fn_map = {"trim": f"F.trim({col})", "lower": f"F.lower({col})",
                      "upper": f"F.upper({col})", "title": f"F.initcap({col})"}
            return fn_map.get(fn, f"F.{fn}({col})")
        elif self._is_pandas:
            fn_map = {"trim": f"{col}.str.strip()", "lower": f"{col}.str.lower()",
                      "upper": f"{col}.str.upper()", "title": f"{col}.str.title()"}
            return fn_map.get(fn, f"{col}.str.{fn}()")
        return f"{fn.upper()}({col})"

    def hash_fn(self, column: str, algorithm: str = "md5") -> str:
        """Build a hash function expression."""
        col = self.column_ref(column)
        if self._is_sql:
            if algorithm == "sha256":
                return f'SHA2({col}, 256)'
            return f'MD5({col})'
        elif self._is_snowpark:
            if algorithm == "sha256":
                return f'sha2({col}, 256)'
            return f'md5({col})'
        elif self._is_pyspark:
            if algorithm == "sha256":
                return f'F.sha2({col}, 256)'
            return f'F.md5({col})'
        elif self._is_pandas:
            return f'{col}.apply(lambda v: hashlib.{algorithm}(str(v).encode()).hexdigest())'
        return f'MD5({col})'

    def mask_fn(self, column: str, strategy: str = "full") -> str:
        """Build a masking expression."""
        col = self.column_ref(column)
        if self._is_sql:
            if strategy == "hash":
                return f'MD5({col})'
            elif strategy == "partial":
                return (
                    f'CONCAT(LEFT({col}, 1), '
                    f"REPEAT('*', LENGTH({col}) - 2), "
                    f'RIGHT({col}, 1))'
                )
            return f"REPEAT('*', LENGTH({col}))"
        elif self._is_snowpark:
            if strategy == "hash":
                return f'md5({col})'
            elif strategy == "partial":
                return (
                    f'concat(substring({col}, 1, 1), '
                    f"repeat(lit('*'), length({col}) - lit(2)), "
                    f'substring({col}, length({col}), 1))'
                )
            return f"repeat(lit('*'), length({col}))"
        elif self._is_pyspark:
            if strategy == "hash":
                return f'F.md5({col})'
            elif strategy == "partial":
                return (
                    f'F.concat(F.substring({col}, 1, 1), '
                    f"F.repeat(F.lit('*'), F.length({col}) - 2), "
                    f'F.substring({col}, F.length({col}), 1))'
                )
            return f"F.repeat(F.lit('*'), F.length({col}))"
        elif self._is_pandas:
            if strategy == "hash":
                return f'{col}.apply(lambda v: hashlib.md5(str(v).encode()).hexdigest())'
            elif strategy == "partial":
                return f'{col}.apply(lambda v: v[0] + "*" * (len(str(v))-2) + v[-1] if len(str(v))>2 else "**")'
            return f'{col}.apply(lambda v: "*" * len(str(v)))'
        return f"REPEAT('*', LENGTH({col}))"

    # ─── Column List Helpers ─────────────────────────────────────────────

    def column_list(self, columns: list[str]) -> str:
        """Build a comma-separated column list."""
        if self._is_sql:
            return ", ".join(f'"{c}"' for c in columns)
        elif self._is_snowpark:
            return ", ".join(f'col("{c}")' for c in columns)
        elif self._is_pyspark:
            return ", ".join(f'F.col("{c}")' for c in columns)
        elif self._is_pandas:
            return ", ".join(f'"{c}"' for c in columns)
        return ", ".join(f'"{c}"' for c in columns)

    def column_list_quoted(self, columns: list[str]) -> str:
        """Build a Python-style list of quoted column names."""
        return ", ".join(f'"{c}"' for c in columns)

    # ─── Private: Language-Specific Comparison Builders ───────────────────

    def _comparison_sql(self, col: str, op: str, raw_val: str, lit_val: str) -> str:
        """SQL comparison expression."""
        op_map = {
            "eq": f"{col} = {lit_val}",
            "neq": f"{col} != {lit_val}",
            "gt": f"{col} > {lit_val}",
            "lt": f"{col} < {lit_val}",
            "gte": f"{col} >= {lit_val}",
            "lte": f"{col} <= {lit_val}",
            "contains": f"{col} LIKE '%{raw_val}%'",
            "not_contains": f"{col} NOT LIKE '%{raw_val}%'",
            "starts_with": f"{col} LIKE '{raw_val}%'",
            "ends_with": f"{col} LIKE '%{raw_val}'",
            "in": f"{col} IN ({raw_val})",
            "not_in": f"{col} NOT IN ({raw_val})",
            "is_null": f"{col} IS NULL",
            "is_not_null": f"{col} IS NOT NULL",
            "between": f"{col} BETWEEN {raw_val}",
            "regex": f"{col} RLIKE '{raw_val}'",
        }
        return op_map.get(op, f"{col} = {lit_val}")

    def _comparison_snowpark(self, col: str, op: str, raw_val: str, lit_val: str) -> str:
        """Snowpark comparison expression."""
        op_map = {
            "eq": f"{col} == {lit_val}",
            "neq": f"{col} != {lit_val}",
            "gt": f"{col} > {lit_val}",
            "lt": f"{col} < {lit_val}",
            "gte": f"{col} >= {lit_val}",
            "lte": f"{col} <= {lit_val}",
            "contains": f'{col}.contains({lit_val})',
            "not_contains": f'~{col}.contains({lit_val})',
            "starts_with": f'{col}.startswith({lit_val})',
            "ends_with": f'{col}.endswith({lit_val})',
            "in": f"{col}.isin([{raw_val}])",
            "not_in": f"~{col}.isin([{raw_val}])",
            "is_null": f"{col}.is_null()",
            "is_not_null": f"~{col}.is_null()",
            "regex": f'{col}.rlike("{raw_val}")',
        }
        return op_map.get(op, f"{col} == {lit_val}")

    def _comparison_pyspark(self, col: str, op: str, raw_val: str, lit_val: str) -> str:
        """PySpark comparison expression."""
        op_map = {
            "eq": f"{col} == {lit_val}",
            "neq": f"{col} != {lit_val}",
            "gt": f"{col} > {lit_val}",
            "lt": f"{col} < {lit_val}",
            "gte": f"{col} >= {lit_val}",
            "lte": f"{col} <= {lit_val}",
            "contains": f'{col}.contains({lit_val})',
            "not_contains": f'~{col}.contains({lit_val})',
            "starts_with": f'{col}.startswith({lit_val})',
            "ends_with": f'{col}.endswith({lit_val})',
            "in": f"{col}.isin([{raw_val}])",
            "not_in": f"~{col}.isin([{raw_val}])",
            "is_null": f"{col}.isNull()",
            "is_not_null": f"{col}.isNotNull()",
            "regex": f'{col}.rlike("{raw_val}")',
        }
        return op_map.get(op, f"{col} == {lit_val}")

    def _comparison_pandas(self, col: str, op: str, raw_val: str, lit_val: str) -> str:
        """Pandas comparison expression."""
        op_map = {
            "eq": f"{col} == {lit_val}",
            "neq": f"{col} != {lit_val}",
            "gt": f"{col} > {lit_val}",
            "lt": f"{col} < {lit_val}",
            "gte": f"{col} >= {lit_val}",
            "lte": f"{col} <= {lit_val}",
            "contains": f'{col}.str.contains("{raw_val}", na=False)',
            "not_contains": f'~{col}.str.contains("{raw_val}", na=False)',
            "starts_with": f'{col}.str.startswith("{raw_val}")',
            "ends_with": f'{col}.str.endswith("{raw_val}")',
            "in": f"{col}.isin([{raw_val}])",
            "not_in": f"~{col}.isin([{raw_val}])",
            "is_null": f"{col}.isna()",
            "is_not_null": f"{col}.notna()",
            "regex": f'{col}.str.contains(r"{raw_val}", regex=True, na=False)',
        }
        return op_map.get(op, f"{col} == {lit_val}")

    # ─── Private: Utilities ──────────────────────────────────────────────

    def _combinator_joiner(self, combinator: str) -> str:
        """Return the join string for combining conditions."""
        comb = combinator.lower().strip()
        if self._is_sql:
            return f" {comb.upper()} "
        else:
            # Python-style: & for AND, | for OR
            return " & " if comb == "and" else " | "

    def _true_literal(self) -> str:
        """Return a 'always true' expression."""
        if self._is_sql:
            return "1=1"
        elif self._is_snowpark:
            return "lit(True)"
        elif self._is_pyspark:
            return "F.lit(True)"
        elif self._is_pandas:
            return "True"
        return "1=1"

    @staticmethod
    def _is_numeric(value: str) -> bool:
        """Check if a string value is numeric."""
        if not value:
            return False
        try:
            float(value)
            return True
        except (ValueError, TypeError):
            return False
