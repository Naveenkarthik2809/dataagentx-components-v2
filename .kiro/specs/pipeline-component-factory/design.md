# Design Document: Pipeline Component Factory

## Overview

This design replaces the current pipeline node execution system — which relies on a NodeClassifier service, config_resolver service, code_generator service, external JSON template files, and a NODE_EXECUTOR_MAP — with a unified factory pattern mirroring the existing connector factory (`backend/app/services/connectors/`).

Each pipeline component becomes a self-contained class that owns its config schema, code templates for all supported languages, placeholder resolution, condition building, and config-to-code conversion. The database stores only configuration; executable code is generated at runtime via `component.config_to_code()`.

**Key design decisions:**
- Mirror the connector factory pattern exactly: `BasePipelineComponent` (ABC) → factory with `@register_component` decorator → `kinds/` folder with implementations
- No fallback behavior — every node type must be explicitly registered
- 12 categories organize components for both backend execution and frontend display
- Config normalization and merging are component responsibilities, not external services

## Architecture

### High-Level Architecture Diagram

```mermaid
graph TB
    subgraph "Pipeline Execution Flow (New)"
        A[Pipeline Orchestrator] --> B[build_component node_type]
        B --> C[COMPONENT_REGISTRY]
        C --> D[Component Instance]
        D --> E[merge_config]
        E --> F[normalize_config]
        F --> G[config_to_code config language]
        G --> H[Runtime Provider execute]
    end

    subgraph "Component Factory Module"
        C
        I[@register_component decorator]
        J[COMPONENT_ALIASES]
        K[build_component]
        L[get_components_by_category]
        M[validate_coverage]
    end

    subgraph "kinds/ Folder Structure"
        N[kinds/bridge/]
        O[kinds/transform/]
        P[kinds/prepare/]
        Q[kinds/join-parse/]
        R[kinds/logic/]
        S[kinds/rules/]
        T[kinds/ddl-transaction/]
        U[kinds/action/]
        V[kinds/report/]
        W[kinds/semantic-models/]
        X[kinds/domain-models/]
        Y[kinds/custom/]
    end

    I --> C
    N & O & P & Q & R & S & T & U & V & W & X & Y --> C
```

### Comparison: Old vs New

```mermaid
graph LR
    subgraph "OLD System"
        O1[Orchestrator] --> O2[NodeClassifier DB query]
        O2 --> O3[NODE_EXECUTOR_MAP]
        O3 --> O4[config_resolver]
        O4 --> O5[code_generator]
        O5 --> O6[JSON template files]
        O6 --> O7[Runtime]
    end

    subgraph "NEW System"
        N1[Orchestrator] --> N2[build_component]
        N2 --> N3[Component Instance]
        N3 --> N4[config_to_code]
        N4 --> N5[Runtime]
    end
```

### File Layout

```
backend/app/services/pipelines/components/
├── __init__.py                    # Public API exports
├── base.py                        # BasePipelineComponent ABC
├── factory.py                     # Registry, decorator, builder
└── kinds/
    ├── __init__.py                # Wildcard imports for registration
    ├── bridge/
    │   ├── __init__.py
    │   ├── source_mysql.py
    │   ├── source_postgresql.py
    │   ├── ... (29 source-table files)
    │   ├── table_input.py
    │   ├── multi_table_input.py
    │   ├── table_output.py
    │   ├── rewrite_table.py
    │   ├── table_update.py
    │   └── s3_load.py
    ├── transform/
    │   ├── __init__.py
    │   ├── deduplication.py
    │   ├── null_handling.py
    │   ├── ... (9 transform-pipeline files)
    ├── prepare/
    │   ├── __init__.py
    │   ├── data_cleansing.py
    │   ├── ... (12 prepare files)
    ├── join_parse/
    │   ├── __init__.py
    │   ├── join.py
    │   ├── except_op.py
    │   ├── ... (8 join-parse files)
    ├── logic/
    │   ├── __init__.py
    │   ├── and_gate.py
    │   ├── ... (12 logic files)
    ├── rules/
    │   ├── __init__.py
    │   ├── validation_rule.py
    │   ├── ... (6 rules files)
    ├── ddl_transaction/
    │   ├── __init__.py
    │   ├── create_table.py
    │   ├── ... (11 ddl+transaction files)
    ├── action/
    │   ├── __init__.py
    │   ├── run_transformation.py
    │   ├── ... (18 action files)
    ├── report/
    │   ├── __init__.py
    │   ├── email_report.py
    │   ├── ... (4 report files)
    ├── semantic_models/
    │   ├── __init__.py
    │   ├── core_patient_schema.py
    │   ├── ... (5 semantic model files)
    ├── domain_models/
    │   ├── __init__.py
    │   ├── healthcare.py
    │   ├── ... (8 domain model files)
    └── custom/
        ├── __init__.py
        ├── condition.py
        ├── ... (10 custom files)
```

## Components and Interfaces

### BasePipelineComponent (ABC)

The abstract base class defines the full contract. Every component implementation must extend this class. This mirrors `BaseConnector` in the connector system.

```python
# backend/app/services/pipelines/components/base.py

from __future__ import annotations

import re
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any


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
        """Generate a column reference for the target language."""
        if language == "sql":
            return f'"{name}"' if " " in name or name != name.lower() else name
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
```

### Factory Module

The factory module provides the registry, decorator, and builder — identical in structure to `backend/app/services/connectors/factory.py`.

```python
# backend/app/services/pipelines/components/factory.py

from __future__ import annotations

from typing import Dict, Type

from .base import BasePipelineComponent


# ─── Registry ─────────────────────────────────────────────────────────────────

COMPONENT_REGISTRY: Dict[str, Type[BasePipelineComponent]] = {}

COMPONENT_ALIASES: Dict[str, str] = {
    # Example: "source-table:postgres" -> "source-table:postgresql"
}


# ─── Decorator ────────────────────────────────────────────────────────────────

def register_component(node_type: str):
    """
    Decorator for auto-registration of pipeline component implementations.
    Raises ValueError on duplicate registration.
    """
    def wrapper(cls: Type[BasePipelineComponent]):
        if node_type in COMPONENT_REGISTRY:
            raise ValueError(
                f"Duplicate registration: '{node_type}' is already registered "
                f"to {COMPONENT_REGISTRY[node_type].__name__}"
            )
        COMPONENT_REGISTRY[node_type] = cls
        return cls
    return wrapper


# ─── Builder ──────────────────────────────────────────────────────────────────

def build_component(node_type: str) -> BasePipelineComponent:
    """
    Factory builder — create component instance from registry.
    No fallback behavior. Raises ValueError if not found.
    """
    # Resolve aliases
    resolved = COMPONENT_ALIASES.get(node_type, node_type)
    cls = COMPONENT_REGISTRY.get(resolved)
    if not cls:
        known = ", ".join(sorted(COMPONENT_REGISTRY.keys())) or "None registered"
        raise ValueError(
            f"Component type '{node_type}' not registered. "
            f"Known types: {known}"
        )
    return cls()


# ─── Query Functions ──────────────────────────────────────────────────────────

def get_all_registered_types() -> list[str]:
    """Return sorted list of all registered node_type strings."""
    return sorted(COMPONENT_REGISTRY.keys())


def get_components_by_category(category: str) -> list[BasePipelineComponent]:
    """Return all registered components matching the given category."""
    results = []
    for cls in COMPONENT_REGISTRY.values():
        instance = cls()
        if instance.get_category() == category:
            results.append(instance)
    return results


def get_node_palette() -> dict[str, list[dict]]:
    """
    Return all registered components grouped by category with metadata.
    Used by frontend "Add Node" sidebar.
    """
    palette: dict[str, list[dict]] = {}
    for node_type, cls in sorted(COMPONENT_REGISTRY.items()):
        instance = cls()
        category = instance.get_category()
        if category not in palette:
            palette[category] = []
        palette[category].append({
            "node_type": node_type,
            "label": instance.get_label(),
            "description": instance.get_description(),
            "icon": instance.get_icon(),
        })
    return palette


def validate_coverage(node_type_definitions: list[dict]) -> list[str]:
    """
    Compare active node_type definitions against registry + aliases.
    Returns list of unregistered node types.
    """
    all_registered = set(COMPONENT_REGISTRY.keys()) | set(COMPONENT_ALIASES.keys())
    missing = []
    for defn in node_type_definitions:
        if defn.get("is_active", True):
            nt = defn["node_type"]
            if nt not in all_registered:
                missing.append(nt)
    return sorted(missing)


# ─── Trigger Registration ─────────────────────────────────────────────────────
# Import kinds to trigger all @register_component decorators
from .kinds import *  # noqa: F401, F403, E402
```

### Example Component Implementation

This shows how a concrete component is implemented, mirroring how `SnowflakeConnector` extends `BaseConnector`:

```python
# backend/app/services/pipelines/components/kinds/transform/deduplication.py

from __future__ import annotations
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("transform-pipeline:deduplication")
class DeduplicationComponent(BasePipelineComponent):
    """Deduplication transform — removes duplicate rows by key columns."""

    def get_component_type(self) -> str:
        return "transform-pipeline:deduplication"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "transform"

    def get_supported_languages(self) -> list[str]:
        return ["sql", "python", "snowpark"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Deduplication"

    def get_description(self) -> str:
        return "Remove duplicate rows based on key columns"

    def get_icon(self) -> str:
        return "dedup"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "key_columns", "type": "array", "required": True, "label": "Key Columns"},
                {"name": "keep_rule", "type": "string", "required": False, "default": "first",
                 "options": ["first", "last", "min", "max"]},
                {"name": "dedup_order", "type": "string", "required": False, "default": "1"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"key_columns": [], "keep_rule": "first", "dedup_order": "1"}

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
                "SELECT *\nFROM source_data\nQUALIFY ROW_NUMBER() OVER (\n"
                "  PARTITION BY {{key_columns_sql}}\n"
                "  ORDER BY {{dedup_order_sql}}\n) = 1;"
            ),
            "python": (
                'import pandas as pd\n\ndef transform(df: pd.DataFrame) -> pd.DataFrame:\n'
                '    key_columns = [{{key_columns_py}}]\n'
                '    keep_rule = "{{keep_rule}}"\n'
                '    keep_map = {"first": "first", "last": "last"}\n'
                '    return df.drop_duplicates(subset=key_columns, '
                'keep=keep_map.get(keep_rule, "first"))'
            ),
            "snowpark": (
                "from snowflake.snowpark.window import Window\n\n"
                "w = Window.partition_by({{key_columns_sql}}).order_by({{dedup_order_sql}})\n"
                'result = df.with_column("_rn", row_number().over(w))'
                '.filter(col("_rn") == 1).drop("_rn")'
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        key_cols = config.get("key_columns", [])
        keep_rule = config.get("keep_rule", "first")
        dedup_order = config.get("dedup_order", "1")

        if language == "sql":
            return {
                "key_columns_sql": ", ".join(key_cols) if key_cols else "1",
                "dedup_order_sql": dedup_order or "1",
            }
        elif language == "python":
            return {
                "key_columns_py": ", ".join(f'"{c}"' for c in key_cols),
                "keep_rule": keep_rule,
            }
        elif language == "snowpark":
            return {
                "key_columns_sql": ", ".join(f'"{c}"' for c in key_cols) if key_cols else '"1"',
                "dedup_order_sql": f'"{dedup_order}"' if dedup_order else '"1"',
            }
        return {}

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
        # Reverse parsing — extract key_columns from PARTITION BY clause (SQL)
        import re
        config: dict[str, Any] = {}
        if language == "sql":
            match = re.search(r"PARTITION BY (.+)", code)
            if match:
                cols = [c.strip() for c in match.group(1).split(",")]
                config["key_columns"] = cols
            order_match = re.search(r"ORDER BY (.+)", code)
            if order_match:
                config["dedup_order"] = order_match.group(1).strip()
        return config
```

## Data Models

### ComponentCapabilities

```python
@dataclass
class ComponentCapabilities:
    """Describes what operations and features a component supports."""
    can_generate_code: bool = True          # Whether this component produces executable code
    can_preview: bool = False               # Whether data preview is supported
    supports_dry_run: bool = True           # Whether dry-run validation works
    is_executable: bool = True              # Whether the runtime should execute this node
    supported_pipeline_types: list[str] = field(
        default_factory=lambda: ["orchestration", "transformation"]
    )
    max_inputs: int = 1                     # Max incoming edges
    max_outputs: int = 1                    # Max outgoing edges
```

### Config Schema Format

Each component defines its config schema as a dict. This replaces the implicit schema that was previously scattered across the code_generator and config_resolver:

```python
{
    "fields": [
        {
            "name": "key_columns",       # Field name (snake_case canonical)
            "type": "array",             # string | integer | boolean | array | object
            "required": True,
            "default": [],
            "label": "Key Columns",      # UI label
            "description": "Columns to deduplicate on",
            "items_type": "string",      # For array fields
        },
        {
            "name": "keep_rule",
            "type": "string",
            "required": False,
            "default": "first",
            "options": ["first", "last", "min", "max"],  # Enum constraint
        },
    ]
}
```

### Execution Roles

The execution roles are string constants declared by each component via `get_execution_role()`. These replace the NodeClassifier's role resolution:

| Role | Description | Example Components |
|------|-------------|-------------------|
| `source` | Data ingress from external systems | source-table:* |
| `bridge_input` | Read from warehouse tables | table-input, multi-table-input |
| `bridge_output` | Write to warehouse tables | table-output, rewrite-table, table-update |
| `transform` | Data transformation | transform-pipeline:*, transform:* |
| `s3_load` | S3 COPY INTO operations | s3-load |
| `ddl` | Schema operations | ddl:* |
| `logic` | Orchestration control flow | logic:* |
| `sub_pipeline` | Sub-pipeline invocation | custom:run-transformation, custom:run-orchestration |
| `action` | Side-effect operations | custom:send-email, custom:webhook-post |
| `skip` | No-op structural nodes | pipeline-start |

### Component Categories (12)

Categories serve dual purpose: backend execution grouping and frontend "Add Node" panel display.

| Category | Node Types | Count |
|----------|-----------|-------|
| `bridge` | source-table:*, table-input, multi-table-input, table-output, rewrite-table, table-update, s3-load | 35 |
| `transform` | transform-pipeline:* | 9 |
| `prepare` | transform:* | 12 |
| `join-parse` | join:join, transform:except/intersect/union/union-by-name/regex/text-to-columns, mapping | 8 |
| `logic` | logic:* | 12 |
| `rules` | rules:* | 6 |
| `ddl-transaction` | ddl:*, transaction:* | 11 |
| `action` | custom:run-*, custom:send-email, custom:webhook-post, etc. | 18 |
| `report` | custom:email-report, custom:powerbi-write, custom:tableau-write, custom:visualize | 4 |
| `semantic-models` | semantic-model:* | 5 |
| `domain-models` | domain-model:* | 8 |
| `custom` | custom:condition, custom:script, custom:sql-statement, etc. | 10 |
| **Total** | | **138** |

### Supported Languages

```python
SUPPORTED_LANGUAGES = ["sql", "python", "snowpark", "snowsql", "yaml", "json"]
```

Not all components support all languages. Each component declares its supported set via `get_supported_languages()`. Most components support at minimum `sql`. Transform components typically support `sql`, `python`, and `snowpark`.

## Integration Points with the Orchestrator

### New Orchestrator Execution Flow

The `ExecutionOrchestrator` is refactored to use the component factory exclusively. The old imports (`NODE_EXECUTOR_MAP`, `NodeClassifier`, `config_resolver`, `code_generator`) are removed entirely.

```python
# Simplified execution flow in the new orchestrator

from app.services.pipelines.components.factory import build_component

class ExecutionOrchestrator:
    async def execute_node(self, node: dict, target_language: str) -> str:
        """Execute a single node using the component factory."""
        node_type = node["data"]["node_type"]
        
        # 1. Resolve component (replaces NodeClassifier + NODE_EXECUTOR_MAP)
        component = build_component(node_type)
        
        # 2. Validate pipeline type (replaces hardcoded allowed sets)
        if pipeline_type not in component.get_supported_pipeline_types():
            raise ValueError(
                f"Node type '{node_type}' not allowed in '{pipeline_type}' pipelines"
            )
        
        # 3. Merge config (replaces config_resolver.merge)
        merged = component.merge_config(
            node_data_config=node.get("data", {}).get("config"),
            node_config=node.get("config"),
            component_config=pipeline_component.config,
        )
        
        # 4. Normalize config (replaces config_resolver.normalize)
        normalized = component.normalize_config(merged)
        
        # 5. Generate code (replaces code_generator + JSON templates)
        code = component.config_to_code(normalized, target_language)
        
        # 6. Dispatch to runtime
        return code
```

### Integration Sequence Diagram

```mermaid
sequenceDiagram
    participant Router as API Router
    participant Orch as ExecutionOrchestrator
    participant Factory as ComponentFactory
    participant Comp as Component Instance
    participant Runtime as Runtime Provider

    Router->>Orch: execute(pipeline_id, options)
    Orch->>Orch: Load pipeline draft, resolve topology
    
    loop For each node in topological order
        Orch->>Factory: build_component(node_type)
        Factory-->>Orch: component instance
        Orch->>Comp: merge_config(sources...)
        Comp-->>Orch: merged config
        Orch->>Comp: normalize_config(merged)
        Comp-->>Orch: normalized config
        Orch->>Comp: config_to_code(config, language)
        Comp-->>Orch: generated code string
    end
    
    Orch->>Runtime: execute_query(merged_code)
    Runtime-->>Orch: execution result
```

### Code Merger Integration

The `CodeMergerService` currently reads the `code` field from `PipelineComponent` records. In the new system, it generates code at merge time:

```python
# CodeMergerService (refactored)

from app.services.pipelines.components.factory import build_component

class CodeMergerService:
    def merge(self, db: Session, pipeline_id: UUID, workspace_id: UUID) -> str:
        """Merge pipeline code by generating from config at merge time."""
        nodes = self._get_nodes_in_topological_order(db, pipeline_id)
        code_segments = []
        
        for node in nodes:
            node_type = node["data"]["node_type"]
            component = build_component(node_type)
            
            # Skip non-executable nodes
            if not component.get_capabilities().is_executable:
                continue
            
            # Get stored config from pipeline_components table
            pc = self._get_pipeline_component(db, node["id"], pipeline_id)
            config = pc.config if pc else component.get_default_config()
            
            # Generate code from config (never read stored code)
            code = component.config_to_code(config, self.target_language)
            code_segments.append(code)
        
        return self.delimiter.join(code_segments)
```

### Code Generation API Endpoint

The `/code-generation` route uses the factory directly:

```python
# Router handler (refactored)

from app.services.pipelines.components.factory import build_component

@router.post("/code-generation")
def generate_code(request: CodeGenRequest):
    component = build_component(request.node_type)
    
    result = {}
    for lang in component.get_supported_languages():
        result[lang] = component.config_to_code(request.config, lang)
    
    return {"languages": result}
```

### Temporal Pipeline Service Integration

The Temporal service uses the factory for source node resolution and code generation:

```python
# TemporalPipelineService (refactored)

from app.services.pipelines.components.factory import build_component

class TemporalPipelineService:
    def resolve_source_nodes(self, nodes: list[dict]) -> list[dict]:
        """Identify source nodes using component metadata."""
        sources = []
        for node in nodes:
            component = build_component(node["data"]["node_type"])
            if component.get_execution_role() == "source":
                sources.append(node)
        return sources
    
    def generate_node_code(self, node: dict, config: dict, language: str) -> str:
        """Generate code for a node using the component factory."""
        component = build_component(node["data"]["node_type"])
        merged = component.merge_config(
            node_data_config=node.get("data", {}).get("config"),
            component_config=config,
        )
        normalized = component.normalize_config(merged)
        return component.config_to_code(normalized, language)
```

### Dry Run Mode

Dry run uses the identical code path but routes to `validate_query()` instead of `execute_query()`:

```python
# In ExecutionOrchestrator

if options.dry_run:
    # Same code generation path
    component = build_component(node_type)
    code = component.config_to_code(normalized_config, target_language)
    
    # Validate instead of execute
    validation_result = provider.validate_query(code)
    
    # Also run config validation
    config_errors = component.validate_config(normalized_config)
```

### Sub-Pipeline Inliner

```python
# sub_pipeline_inliner.py (refactored)

from app.services.pipelines.components.factory import build_component

def inline_sub_pipeline(nodes: list[dict], language: str) -> str:
    """Generate code for inlined sub-pipeline nodes."""
    segments = []
    for node in nodes:
        component = build_component(node["data"]["node_type"])
        config = node.get("config", component.get_default_config())
        segments.append(component.config_to_code(config, language))
    return "\n".join(segments)
```

## Migration Strategy

### Phase 1: Create New Component Infrastructure (Non-Breaking)

1. Create `backend/app/services/pipelines/components/` directory structure
2. Implement `base.py` with `BasePipelineComponent` ABC
3. Implement `factory.py` with registry, decorator, and builder
4. Create `kinds/` folder with category subfolders
5. Create `kinds/__init__.py` with wildcard imports

**Validation:** Import the factory module — no registrations yet, but the infrastructure works.

### Phase 2: Implement Components (Incremental, Non-Breaking)

Implement components category by category. Each component file:
- Extends `BasePipelineComponent`
- Uses `@register_component(node_type)` decorator
- Moves the relevant template from JSON files into `get_templates()`
- Implements `build_placeholders()` with the logic currently in code_generator
- Implements `config_to_code()` using template + placeholders

**Order of implementation:**
1. Bridge components (35) — highest usage, validates the pattern
2. Transform components (9) — multi-language, validates language support
3. Prepare components (12) — similar to transform
4. DDL + Transaction components (11) — SQL-only, simpler
5. Logic components (12) — orchestration-specific
6. Join-parse components (8) — multi-input handling
7. Action components (18) — side-effect nodes
8. Rules components (6) — condition-heavy
9. Report components (4) — simple
10. Semantic + Domain model components (13) — metadata-heavy
11. Custom utility components (10) — general purpose

**Validation per batch:** Run `validate_coverage()` to track progress toward 138.

### Phase 3: Integrate Orchestrator (Breaking Change, Behind Feature Flag)

1. Add feature flag: `USE_COMPONENT_FACTORY=true/false`
2. Modify `ExecutionOrchestrator` to check the flag:
   - If `true`: use `build_component()` path
   - If `false`: use old `NODE_EXECUTOR_MAP` path
3. Modify `CodeMergerService` similarly
4. Modify code generation router similarly
5. Modify Temporal pipeline service similarly

```python
import os

USE_COMPONENT_FACTORY = os.environ.get("USE_COMPONENT_FACTORY", "false").lower() == "true"

# In orchestrator:
if USE_COMPONENT_FACTORY:
    component = build_component(node_type)
    code = component.config_to_code(config, language)
else:
    # Old path (NODE_EXECUTOR_MAP)
    executor_cls = NODE_EXECUTOR_MAP.get(node_type)
    ...
```

### Phase 4: Data Migration (Code → Config)

For any `pipeline_components` records that have a `code` field with content but no proper `config`:

```python
# Migration script
from app.services.pipelines.components.factory import build_component

def migrate_code_to_config(db: Session):
    """Convert stored code back to config using code_to_config()."""
    components = db.query(PipelineComponent).filter(
        PipelineComponent.code.isnot(None),
        PipelineComponent.code != "",
    ).all()
    
    for pc in components:
        try:
            component = build_component(pc.node_type)
            extracted_config = component.code_to_config(pc.code, pc.language or "sql")
            # Merge with existing config (existing config takes priority)
            if pc.config:
                extracted_config.update(pc.config)
            pc.config = extracted_config
            # Clear code field (config is now the source of truth)
            pc.code = None
        except ValueError:
            # Unknown node type — log and skip
            logger.warning(f"Cannot migrate component {pc.id}: unknown type {pc.node_type}")
    
    db.commit()
```

### Phase 5: Remove Old System

Once the feature flag is validated in production:

1. Remove `backend/app/services/pipelines/node_executors/` directory
2. Remove `backend/app/services/pipelines/classifier.py`
3. Remove code_generator module references
4. Remove `backend/seed_data/code-templates/` JSON files
5. Remove the feature flag and old code paths
6. Remove `NODE_EXECUTOR_MAP` imports from all modules
7. Drop the `code` column from `pipeline_components` table (or mark deprecated)

### Migration Risk Mitigation

| Risk | Mitigation |
|------|-----------|
| Template output differs from old JSON templates | Snapshot tests comparing old vs new output for all 138 types |
| Missing node type registration | `validate_coverage()` run in CI against node-type-definitions.json |
| Config normalization differences | Side-by-side comparison in staging with feature flag |
| Performance regression (instantiation overhead) | Component instances are lightweight dataclass-like objects; benchmark confirms <1ms |
| Rollback needed | Feature flag allows instant rollback to old path |

## Error Handling

### Factory Errors

| Error | When | Response |
|-------|------|----------|
| `ValueError("Component type 'X' not registered...")` | `build_component()` called with unknown type | Lists all registered types in error message |
| `ValueError("Duplicate registration: 'X'...")` | Two classes try to register the same node_type | Fails at import time — caught during development |
| `ValueError("Language 'X' not supported...")` | `config_to_code()` called with unsupported language | Lists component's supported languages |

### Config Validation Errors

`validate_config()` returns a list of field-level errors without raising:

```python
errors = component.validate_config(config)
# [{"field": "key_columns", "error": "Required field 'key_columns' is missing"}]
```

The orchestrator checks this list and raises an `HTTPException(400)` if non-empty during dry-run mode.

### Code Generation Errors

If `build_placeholders()` cannot resolve a required placeholder (e.g., missing config field), the component should raise a `ValueError` with a descriptive message indicating which config field is missing.

If `config_to_code()` produces code with unresolved `{{placeholder}}` tokens, this indicates a bug in the component's `build_placeholders()` implementation. The orchestrator logs a warning but proceeds (the runtime will likely reject the code with a syntax error).

### Runtime Errors

Runtime errors (SQL syntax errors, permission errors, timeout) are handled by the existing `ErrorClassifier` in the orchestrator — unchanged by this refactor.

### Import-Time Registration Errors

If a component file has a syntax error or import failure, the `from .kinds import *` in `factory.py` will propagate the error at application startup. This is intentional — it ensures all 138 components are loadable before the application accepts requests.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Config-to-code round trip

*For any* registered component and *for any* valid config (conforming to the component's config schema), calling `config_to_code(config, language)` then `code_to_config(result, language)` SHALL produce a config dict that is equivalent to the original config for all fields that appear in the generated code.

**Validates: Requirements 1.10**

### Property 2: Component contract invariant

*For any* registered component in the COMPONENT_REGISTRY, the component SHALL satisfy all of: `get_config_schema()` returns a dict with a "fields" list, `get_capabilities()` returns a `ComponentCapabilities` instance, `get_category()` returns one of the 12 valid category strings, `get_default_config()` returns a non-None dict, `get_supported_pipeline_types()` returns a non-empty list with values from {"orchestration", "transformation"}, `get_supported_languages()` returns a non-empty list, `get_label()` returns a non-empty string, and `build_placeholders(get_default_config(), first_supported_language)` returns a dict.

**Validates: Requirements 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 25.1, 25.2**

### Property 3: Factory resolution correctness

*For any* node_type string present in the COMPONENT_REGISTRY, calling `build_component(node_type)` SHALL return an instance of `BasePipelineComponent` whose `get_component_type()` equals the requested node_type.

**Validates: Requirements 2.3**

### Property 4: Alias resolution equivalence

*For any* alias in COMPONENT_ALIASES, calling `build_component(alias)` SHALL return a component of the same class as `build_component(COMPONENT_ALIASES[alias])`.

**Validates: Requirements 2.7, 2.8**

### Property 5: Unregistered type rejection

*For any* string that is NOT present in COMPONENT_REGISTRY and NOT present in COMPONENT_ALIASES, calling `build_component(that_string)` SHALL raise a ValueError.

**Validates: Requirements 2.4, 2.5**

### Property 6: Unsupported language rejection

*For any* registered component and *for any* language string NOT in the component's `get_supported_languages()` list, calling `config_to_code(default_config, that_language)` SHALL raise a ValueError.

**Validates: Requirements 7.4**

### Property 7: Config normalization converts camelCase to snake_case

*For any* dict with camelCase keys, calling `normalize_config(dict)` on the default implementation SHALL produce a dict where all keys are in snake_case format and all original values are preserved.

**Validates: Requirements 4.2, 4.5**

### Property 8: Config merge priority

*For any* three config dicts (node_data_config, node_config, component_config) where the same key exists in multiple sources, calling `merge_config(node_data_config, node_config, component_config)` SHALL return a dict where the value for that key equals the value from the highest-priority source (component_config > node_config > node_data_config).

**Validates: Requirements 4.3**

### Property 9: Template interpolation completeness

*For any* template string containing `{{key}}` tokens and *for any* placeholder map that contains all keys referenced in the template, calling `interpolate_template(template, placeholders)` SHALL produce a string with zero remaining `{{key}}` tokens.

**Validates: Requirements 5.2, 5.5**

### Property 10: Condition builder language correctness

*For any* non-empty rule tree and *for any* supported language, calling `build_condition(rules, combinator, language)` SHALL produce a non-empty string that uses the language-appropriate syntax: SQL uses standard operators (=, AND, OR), Python uses pandas syntax (df[]), and Snowpark uses col() syntax.

**Validates: Requirements 6.1, 6.3, 6.4, 6.5**

### Property 11: Coverage validation detects missing registrations

*For any* list of node_type_definition dicts and *for any* registry state, `validate_coverage(definitions)` SHALL return exactly those active node_types that are NOT present in either COMPONENT_REGISTRY or COMPONENT_ALIASES.

**Validates: Requirements 24.1, 24.2, 24.3**
