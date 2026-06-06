# backend/app/services/pipelines/components/base.py

from __future__ import annotations

import re
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any, TYPE_CHECKING

if TYPE_CHECKING:
    from app.pipeline.component_context import ComponentExecutionContext, ComponentResult


@dataclass
class ComponentCapabilities:
    """Describes what operations and features a component supports."""
    can_generate_code: bool = True
    can_preview: bool = False
    supports_dry_run: bool = True
    is_executable: bool = True
    supported_pipeline_types: list[str] = field(
        default_factory=lambda: ["orchestration", "transformation"]
    )
    max_inputs: int = 1
    max_outputs: int = 1


class BasePipelineComponent(ABC):
    """
    Abstract base for all pipeline component implementations.

    Each component is self-contained: it owns its config schema,
    code templates, placeholder resolution, and code generation.
    """

    # ─── Identity & Classification ────────────────────────────────────────

    @abstractmethod
    def get_component_type(self) -> str:
        """Return the node_type string (registry key). e.g. 'transform-pipeline:filter'"""
        ...

    @abstractmethod
    def get_execution_role(self) -> str:
        """Return the execution role. e.g. 'source', 'transform', 'ddl', 'logic', 'skip'"""
        ...

    @abstractmethod
    def get_category(self) -> str:
        """Return the Component_Category for backend grouping and frontend panel display."""
        ...

    @abstractmethod
    def get_supported_languages(self) -> list[str]:
        """Return list of supported target languages. e.g. ['sql', 'python', 'snowpark']"""
        ...

    @abstractmethod
    def get_supported_pipeline_types(self) -> list[str]:
        """Return list of pipeline types this component supports. e.g. ['orchestration', 'transformation']"""
        ...

    # ─── Metadata ─────────────────────────────────────────────────────────

    @abstractmethod
    def get_label(self) -> str:
        """Return human-readable label for UI display."""
        ...

    @abstractmethod
    def get_description(self) -> str:
        """Return description string for UI display."""
        ...

    @abstractmethod
    def get_icon(self) -> str:
        """Return icon identifier for UI display."""
        ...

    # ─── Config ───────────────────────────────────────────────────────────

    @abstractmethod
    def get_config_schema(self) -> dict[str, Any]:
        """Return the Config_Schema dict describing all fields, types, required status, defaults."""
        ...

    @abstractmethod
    def get_default_config(self) -> dict[str, Any]:
        """Return the default config matching node-type-definitions entry."""
        ...

    @abstractmethod
    def get_capabilities(self) -> ComponentCapabilities:
        """Return the ComponentCapabilities dataclass."""
        ...

    # ─── Code Generation ──────────────────────────────────────────────────

    @abstractmethod
    def get_templates(self) -> dict[str, str]:
        """Return dict mapping language -> code template string."""
        ...

    @abstractmethod
    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        """Build the Placeholder_Map from config for template interpolation."""
        ...

    @abstractmethod
    def config_to_code(self, config: dict[str, Any], language: str) -> str:
        """Generate executable code from config in the target language."""
        ...

    @abstractmethod
    def code_to_config(self, code: str, language: str) -> dict[str, Any]:
        """Extract config dict from code string (reverse of config_to_code)."""
        ...

    # ─── Component Execution (v2 — component-driven orchestration) ──────

    async def execute(
        self,
        config: dict[str, Any],
        context: "ComponentExecutionContext",
    ) -> "ComponentResult":
        """
        Execute this component's operation.

        - Source components: extract data → write Parquet to intermediate area
        - Transform components: read input Parquet → transform → write output Parquet
        - Sink/Output components: read input Parquet → load to target table
        - Logic components: evaluate condition → return routing decision

        All data handoff between components happens via Parquet files
        in the intermediate runtime area.

        Subclasses override this to provide real execution logic.
        Components that haven't been migrated yet raise NotImplementedError.
        """
        from app.pipeline.component_context import ComponentResult
        raise NotImplementedError(
            f"{self.__class__.__name__} does not support direct execution yet. "
            f"Migrate by implementing execute() on this component."
        )

    def supports_execute(self) -> bool:
        """
        Return True if this component has a real execute() implementation.

        Used by the orchestrator to decide whether to use the new component-driven
        path or fall back to the legacy orchestration.
        """
        # Check if execute is overridden (not the base class default)
        return type(self).execute is not BasePipelineComponent.execute

    def get_input_contract(self) -> dict[str, Any]:
        """
        Describe what this component expects as input.

        Returns a dict with keys like:
        - "requires_parquet": bool — whether upstream must provide parquet artifacts
        - "min_inputs": int — minimum number of input artifacts
        - "schema_fields": list — expected column names (optional)
        """
        return {"requires_parquet": True, "min_inputs": 0}

    def get_output_contract(self) -> dict[str, Any]:
        """
        Describe what this component produces as output.

        Returns a dict with keys like:
        - "produces_parquet": bool — whether this component writes parquet
        - "schema_fields": list — output column names (optional)
        """
        return {"produces_parquet": True}

    # ─── Config Normalization & Merging ───────────────────────────────────

    def normalize_config(self, raw_config: dict[str, Any]) -> dict[str, Any]:
        """
        Normalize raw config keys to snake_case (default implementation).
        Subclasses may override for custom normalization.
        """
        return {self._to_snake(k): v for k, v in raw_config.items()}

    def merge_config(
        self,
        node_data_config: dict[str, Any] | None = None,
        node_config: dict[str, Any] | None = None,
        component_config: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """
        Merge config sources in priority order (component_config highest).
        """
        result: dict[str, Any] = {}
        for src in (node_data_config, node_config, component_config):
            if src:
                result.update(src)
        return result

    def validate_config(self, config: dict[str, Any]) -> list[dict[str, str]]:
        """
        Validate config against schema. Returns list of field-level errors.
        Each error: {"field": "field_name", "error": "description"}
        """
        errors = []
        schema = self.get_config_schema()
        fields = schema.get("fields", [])
        for field_def in fields:
            name = field_def["name"]
            if field_def.get("required") and not config.get(name):
                errors.append({"field": name, "error": f"Required field '{name}' is missing"})
        return errors

    # ─── Template Interpolation ───────────────────────────────────────────

    _PLACEHOLDER_RE = re.compile(r"\{\{(\w+)\}\}")

    def interpolate_template(self, template: str, placeholders: dict[str, str]) -> str:
        """Replace {{key}} tokens in template with resolved placeholder values."""
        def replacer(match):
            key = match.group(1)
            return placeholders.get(key, match.group(0))
        return self._PLACEHOLDER_RE.sub(replacer, template)

    # ─── Condition Builder ────────────────────────────────────────────────

    def build_condition(
        self,
        rules: list[dict[str, Any]],
        combinator: str = "AND",
        language: str = "sql",
    ) -> str:
        """
        Recursively compile a rule tree into a condition expression.
        Supports nested groups with AND/OR combinators.
        """
        parts = []
        for rule in rules:
            if "rules" in rule:
                # Nested group
                nested = self.build_condition(rule["rules"], rule.get("combinator", "AND"), language)
                parts.append(f"({nested})")
            else:
                col = self.column_ref(rule["field"], language)
                val = self.literal(rule["value"], language)
                parts.append(self.comparison(col, rule["operator"], val, language))
        joiner = f" {combinator.upper()} " if language == "sql" else f" {'and' if combinator == 'AND' else 'or'} "
        return joiner.join(parts)

    def column_ref(self, name: str, language: str) -> str:
        """Generate a column reference for the target language.
        Always quotes SQL identifiers for Snowflake compatibility with case-sensitive columns.
        """
        if language in ("sql", "snowsql"):
            return f'"{name}"'
        elif language == "python":
            return f'df["{name}"]'
        elif language == "snowpark":
            return f'col("{name}")'
        return name

    def literal(self, value: Any, language: str) -> str:
        """Generate a literal value for the target language."""
        if isinstance(value, str):
            if language == "sql":
                return f"'{value}'"
            elif language in ("python", "snowpark"):
                return f'"{value}"'
        return str(value)

    def comparison(self, column: str, operator: str, value: str, language: str) -> str:
        """Generate a comparison expression for the target language."""
        op_map_sql = {"eq": "=", "neq": "!=", "gt": ">", "lt": "<", "gte": ">=", "lte": "<="}
        op_map_py = {"eq": "==", "neq": "!=", "gt": ">", "lt": "<", "gte": ">=", "lte": "<="}
        if language == "sql":
            return f"{column} {op_map_sql.get(operator, '=')} {value}"
        elif language in ("python", "snowpark"):
            return f"{column} {op_map_py.get(operator, '==')} {value}"
        return f"{column} {operator} {value}"

    def case_when(
        self, condition: str, then_val: str, else_val: str, alias: str, language: str
    ) -> str:
        """Generate a CASE/WHEN expression for the target language."""
        if language == "sql":
            return f"CASE WHEN {condition} THEN {then_val} ELSE {else_val} END AS {alias}"
        elif language == "python":
            return f'np.where({condition}, {then_val}, {else_val})'
        elif language == "snowpark":
            return f'when({condition}, lit({then_val})).otherwise(lit({else_val})).alias("{alias}")'
        return ""

    # ─── Private Helpers ──────────────────────────────────────────────────

    _CAMEL_RE1 = re.compile(r"([A-Z]+)([A-Z][a-z])")
    _CAMEL_RE2 = re.compile(r"([a-z\d])([A-Z])")

    def _to_snake(self, name: str) -> str:
        if "_" in name and name == name.lower():
            return name
        s1 = self._CAMEL_RE1.sub(r"\1_\2", name)
        return self._CAMEL_RE2.sub(r"\1_\2", s1).lower()
