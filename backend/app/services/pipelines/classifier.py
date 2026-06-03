"""
Factory-driven node classifier.

Uses the component factory registry to determine what execution role
a node plays. No database queries needed.

Each registered component provides:
  - get_component_type() → node_type string
  - get_execution_role() → role string
  - get_category() → category string
  - get_default_config() → default config dict

This module maps node_type → execution_role using the factory registry,
with runtime overrides for language and config-based role changes.

Usage:
    from app.services.pipelines.classifier import classify_node

    classification = classify_node(
        node_type="source-table:mysql",
        component_language="sql",
        graph_role="input",
    )
    print(classification.role)  # "source"
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from typing import Optional

from app.services.pipelines.components.factory import (
    COMPONENT_REGISTRY,
    COMPONENT_ALIASES,
    build_component,
)

logger = logging.getLogger(__name__)


# ── Execution Roles ───────────────────────────────────────────────────────────
# These are the roles the execution engine understands.
# Each role maps to a specific execution behavior in the workflow.

ROLE_SOURCE = "source"
ROLE_BRIDGE_INPUT = "bridge_input"
ROLE_BRIDGE_OUTPUT = "bridge_output"
ROLE_TRANSFORM = "transform"
ROLE_MAPPING = "mapping"
ROLE_SUB_PIPELINE = "sub_pipeline"
ROLE_S3_LOAD = "s3_load"
ROLE_DDL = "ddl"
ROLE_LOGIC = "logic"
ROLE_PYTHON = "python_snowpark"
ROLE_SQL = "sql"
ROLE_SKIP = "skip"


# Roles recognised directly from component execution roles.
_VALID_ROLES = frozenset({
    ROLE_SOURCE, ROLE_BRIDGE_INPUT, ROLE_BRIDGE_OUTPUT,
    ROLE_TRANSFORM, ROLE_MAPPING, ROLE_SUB_PIPELINE,
    ROLE_S3_LOAD, ROLE_DDL, ROLE_LOGIC, ROLE_PYTHON,
    ROLE_SQL, ROLE_SKIP,
})


@dataclass(frozen=True)
class NodeClassification:
    """Result of classifying a node — what role it plays in execution."""

    node_type: str  # e.g. "source-table:mysql"
    base_type: str  # e.g. "source-table"
    category: str  # e.g. "source-target"
    role: str  # execution role (ROLE_* constant)
    default_config: dict = field(default_factory=dict)
    language: str = "sql"

    @property
    def is_source(self) -> bool:
        return self.role == ROLE_SOURCE

    @property
    def is_bridge_input(self) -> bool:
        return self.role == ROLE_BRIDGE_INPUT

    @property
    def is_bridge_output(self) -> bool:
        return self.role == ROLE_BRIDGE_OUTPUT

    @property
    def is_transform(self) -> bool:
        return self.role == ROLE_TRANSFORM

    @property
    def is_mapping(self) -> bool:
        return self.role == ROLE_MAPPING

    @property
    def is_sub_pipeline(self) -> bool:
        return self.role == ROLE_SUB_PIPELINE

    @property
    def is_s3_load(self) -> bool:
        return self.role == ROLE_S3_LOAD

    @property
    def is_ddl(self) -> bool:
        return self.role == ROLE_DDL

    @property
    def is_python(self) -> bool:
        return self.role == ROLE_PYTHON

    @property
    def is_skip(self) -> bool:
        return self.role == ROLE_SKIP

    @property
    def is_executable(self) -> bool:
        return self.role not in (ROLE_SKIP, ROLE_BRIDGE_INPUT, ROLE_LOGIC)


def classify_node(
    node_type: str,
    component_language: str = "sql",
    graph_role: str = "middle",
    component_config: Optional[dict] = None,
) -> NodeClassification:
    """
    Classify a node by its node_type string using the factory registry.

    Args:
        node_type: The node_type from the pipeline draft
                   (e.g. "source-table:mysql", "transform-pipeline:filter")
        component_language: The language field from pipeline_components
        graph_role: "input" / "output" / "middle" from graph position
        component_config: Optional component.config dict for additional
                          context (e.g. detecting mapping nodes by mappingConfig)

    Returns:
        NodeClassification with the execution role resolved.
    """
    comp_cfg = component_config or {}

    # Resolve from factory registry (handles aliases too)
    resolved_type = COMPONENT_ALIASES.get(node_type, node_type)
    cls = COMPONENT_REGISTRY.get(resolved_type)

    if not cls:
        # Try base_type prefix fallback
        base = node_type.split(":")[0] if ":" in node_type else node_type
        resolved_base = COMPONENT_ALIASES.get(base, base)
        cls = COMPONENT_REGISTRY.get(resolved_base)

    if cls:
        instance = cls()
        base_type = instance.get_component_type().split(":")[0]
        category = instance.get_category()
        default_config = instance.get_default_config()
        execution_role = instance.get_execution_role()
    else:
        # Unknown node type — use empty defaults
        base_type = node_type.split(":")[0] if ":" in node_type else node_type
        category = "unknown"
        default_config = {}
        execution_role = ROLE_SQL
        logger.warning(
            "classify_node: unknown node_type %r — falling back to role=%r",
            node_type, ROLE_SQL,
        )

    # Apply runtime overrides
    role = _resolve_role(
        base_execution_role=execution_role,
        category=category,
        component_language=component_language,
        component_config=comp_cfg,
    )

    return NodeClassification(
        node_type=node_type,
        base_type=base_type,
        category=category,
        role=role,
        default_config=default_config,
        language=component_language,
    )


def _resolve_role(
    base_execution_role: str,
    category: str,
    component_language: str,
    component_config: dict,
) -> str:
    """
    Apply runtime overrides to the base execution role.

    Resolution order:
      1. Language override (Python → ROLE_PYTHON)
      2. Runtime config overrides (mappingConfig, transformationPipelineId)
      3. Component's declared execution role
      4. Fallback to ROLE_SQL for unrecognised roles
    """
    # ── 1. Language override (runtime, not stored in registry) ──
    if component_language in ("python", "py", "python_snowpark"):
        return ROLE_PYTHON

    # ── 2. Runtime config overrides ──
    if component_config.get("mappingConfig"):
        return ROLE_MAPPING
    if component_config.get("transformationPipelineId") or component_config.get("pipelineId"):
        return ROLE_SUB_PIPELINE

    # ── 3. Component's declared execution role ──
    if base_execution_role in _VALID_ROLES:
        return base_execution_role

    # ── 4. Fallback ──
    logger.warning(
        "classify_node: unrecognised execution_role %r for category=%r — falling back to sql",
        base_execution_role, category,
    )
    return ROLE_SQL
