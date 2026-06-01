"""
Schema-driven node classifier.

Uses node_type_definitions (base_type, category) from the DB to determine
what execution role a node plays. No hardcoded node_type string checks.

The DB already defines:
  - base_type: "source-table", "bridge", "transform", "transform-pipeline",
               "ddl", "transaction", "custom", "logic", "rules", "s3-load", etc.
  - category: "source-target", "transform", "prepare", "input-output",
              "ddl-transaction", "action", "logic", "rules", "load", etc.

This module maps (base_type, category) → execution_role using a lookup
that can be extended by adding rows to node_type_definitions in the DB.

Usage:
    from app.services.pipelines.classifier import NodeClassifier

    classifier = NodeClassifier(db)
    classification = classifier.classify(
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

from sqlalchemy.orm import Session

from app.models.node_type_definitions import NodeTypeDefinition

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


# Roles recognised directly from node_type_definitions.category.
# category IS the execution role — no separate mapping needed.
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
    default_config: dict = field(default_factory=dict)  # from node_type_definitions
    language: str = "sql"  # from pipeline_components.language or detection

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


class NodeClassifier:
    """
    Classifies nodes by querying node_type_definitions from the DB.

    Loads all definitions once per pipeline execution (they're system-level,
    not workspace-scoped, and rarely change). This means one DB query serves
    the entire pipeline run regardless of how many nodes it has.

    Usage:
        classifier = NodeClassifier(db)

        for node in nodes:
            classification = classifier.classify(
                node_type=node["type"],
                component_language=component.language,
                graph_role=graph.graph_role(node["id"]),
            )
            if classification.role == ROLE_SOURCE:
                # handle source...
    """

    def __init__(self, db: Session):
        """
        Load all active node type definitions into memory.

        Args:
            db: SQLAlchemy session (used for one query, then released).
        """
        definitions = (
            db.query(NodeTypeDefinition)
            .filter(NodeTypeDefinition.is_active.is_(True))
            .all()
        )

        # Index by exact node_type for O(1) lookup
        self._by_node_type: dict[str, NodeTypeDefinition] = {
            d.node_type: d for d in definitions
        }

        # Index by base_type (first match) for fallback when node_type
        # doesn't have a variant suffix (e.g. just "source-table" without ":mysql")
        self._by_base_type: dict[str, NodeTypeDefinition] = {}
        for d in definitions:
            if d.base_type not in self._by_base_type:
                self._by_base_type[d.base_type] = d

        logger.debug(
            "NodeClassifier loaded %d definitions (%d unique base_types)",
            len(definitions),
            len(self._by_base_type),
        )

    def classify(
        self,
        node_type: str,
        component_language: str = "sql",
        graph_role: str = "middle",
        component_config: Optional[dict] = None,
    ) -> NodeClassification:
        """
        Classify a node by its node_type string.

        Args:
            node_type: The node_type from the pipeline draft
                       (e.g. "source-table:mysql", "transform-pipeline:filter",
                        "table-input", "s3-load", "custom:run-transformation")
            component_language: The language field from pipeline_components
            graph_role: "input" / "output" / "middle" from graph position
            component_config: Optional component.config dict for additional
                              context (e.g. detecting mapping nodes by mappingConfig)

        Returns:
            NodeClassification with the execution role resolved.
        """
        comp_cfg = component_config or {}

        # Look up in DB definitions (exact match first)
        defn = self._by_node_type.get(node_type)

        # Fallback: try base_type prefix
        if not defn:
            base = node_type.split(":")[0] if ":" in node_type else node_type
            defn = self._by_base_type.get(base)

        if defn:
            base_type = defn.base_type
            category = defn.category
            default_config = defn.default_config or {}
        else:
            # Unknown node type — use empty defaults
            base_type = node_type.split(":")[0] if ":" in node_type else node_type
            category = "unknown"
            default_config = {}
            logger.warning(
                "NodeClassifier: unknown node_type %r — falling back to base_type=%r",
                node_type,
                base_type,
            )

        # Resolve execution role
        role = self._resolve_role(
            base_type=base_type,
            category=category,
            default_config=default_config,
            graph_role=graph_role,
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
        self,
        base_type: str,
        category: str,
        default_config: dict,
        graph_role: str,
        component_language: str,
        component_config: dict,
    ) -> str:
        """
        Map node category → execution role.

        category in node_type_definitions IS the execution role.
        No hardcoded base_type strings or mapping dicts needed.

        Resolution order:
          1. Language override (Python → ROLE_PYTHON, detected at runtime)
          2. Runtime config overrides (mappingConfig, transformationPipelineId)
          3. category read directly from node_type_definitions
          4. Fallback to ROLE_SQL for unrecognised categories
        """
        # ── 1. Language override (runtime, not stored in DB) ──
        if component_language in ("python", "py", "python_snowpark"):
            return ROLE_PYTHON

        # ── 2. Runtime config overrides ──
        if component_config.get("mappingConfig"):
            return ROLE_MAPPING
        if component_config.get("transformationPipelineId") or component_config.get("pipelineId"):
            return ROLE_SUB_PIPELINE

        # ── 3. Category IS the execution role ──
        if category in _VALID_ROLES:
            return category

        # ── 4. Fallback ──
        logger.warning(
            "NodeClassifier: unrecognised category %r for base_type=%r — falling back to sql",
            category, base_type,
        )
        return ROLE_SQL

    def get_definition(self, node_type: str) -> Optional[NodeTypeDefinition]:
        """
        Get the raw NodeTypeDefinition for a node_type.

        Useful when you need access to label, icon, description, etc.
        Returns None if not found.
        """
        defn = self._by_node_type.get(node_type)
        if not defn:
            base = node_type.split(":")[0] if ":" in node_type else node_type
            defn = self._by_base_type.get(base)
        return defn

    def get_all_base_types(self) -> list[str]:
        """Return all known base_types (useful for debugging/introspection)."""
        return sorted(self._by_base_type.keys())

    def get_node_types_for_role(self, role: str) -> list[str]:
        """
        Return all node_types that map to a given execution role.

        Useful for debugging: "which nodes are classified as sources?"
        """
        results = []
        for node_type, defn in self._by_node_type.items():
            classification = self.classify(node_type)
            if classification.role == role:
                results.append(node_type)
        return sorted(results)
