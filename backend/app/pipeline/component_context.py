"""
ComponentExecutionContext & ComponentResult — the universal data contracts
for component-driven pipeline execution.

Every component's execute() receives a ComponentExecutionContext and returns
a ComponentResult. Data flows between components as Parquet files stored
in the intermediate directory.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from typing import Any, Optional


@dataclass
class ComponentExecutionContext:
    """Runtime context passed to every component's execute() method."""

    pipeline_id: str
    run_id: str
    workspace_id: str
    runtime_type: str
    runtime_config: dict[str, Any]

    # Intermediate storage area for parquet handoff between components
    intermediate_dir: str = "/tmp/dataagentx_intermediate"

    # Input from upstream component(s) — list of parquet file paths
    input_artifacts: list[str] = field(default_factory=list)

    # DB session for credential/config resolution (SQLAlchemy Session)
    db: Any = None

    # Execution mode
    is_dry_run: bool = False
    dry_run_row_limit: int = 1

    # Optional: stage name override (for sink components)
    stage_name: Optional[str] = None

    # Optional: node-level metadata passed by orchestrator
    node_id: str = ""
    node_name: str = ""

    # Pre-filter injected by orchestrator for reroute downstream nodes.
    # When set, the component should apply this filter BEFORE processing.
    # Contains: {"conditions": [...], "combinator": "and"|"or", "sql_where": "..."}
    pre_filter: Optional[dict[str, Any]] = None

    def __post_init__(self):
        os.makedirs(self.intermediate_dir, exist_ok=True)

    def output_path(self, node_id: str, suffix: str = "") -> str:
        """
        Deterministic output path for this component's result.

        Ensures idempotent retries — re-running produces the same file path.
        """
        safe_id = node_id.replace("::", "_").replace("/", "_")
        safe_run = self.run_id.replace("-", "")[:12] if self.run_id else "norun"
        name = f"{safe_run}_{safe_id}{suffix}.parquet"
        return os.path.join(self.intermediate_dir, name)

    def output_dir_for_node(self, node_id: str) -> str:
        """
        Return a dedicated subdirectory for multi-file output (e.g. batched extraction).
        """
        safe_id = node_id.replace("::", "_").replace("/", "_")
        safe_run = self.run_id.replace("-", "")[:12] if self.run_id else "norun"
        path = os.path.join(self.intermediate_dir, f"{safe_run}_{safe_id}")
        os.makedirs(path, exist_ok=True)
        return path


@dataclass
class ComponentResult:
    """Returned by every component's execute() method."""

    status: str  # "success" | "skipped" | "failed"

    # Parquet file paths produced by this component (consumed by downstream)
    output_artifacts: list[str] = field(default_factory=list)

    # Execution metrics (row_count, duration_ms, size_bytes, etc.)
    metrics: dict[str, Any] = field(default_factory=dict)

    # Error details (populated when status == "failed")
    error: str = ""

    # Arbitrary metadata (routing decisions for logic nodes, schema info, etc.)
    metadata: dict[str, Any] = field(default_factory=dict)

    @property
    def is_success(self) -> bool:
        return self.status == "success"

    @property
    def is_failed(self) -> bool:
        return self.status == "failed"

    @property
    def row_count(self) -> int:
        return self.metrics.get("row_count", 0)

    @classmethod
    def success(
        cls,
        output_artifacts: list[str] | None = None,
        metrics: dict[str, Any] | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> "ComponentResult":
        return cls(
            status="success",
            output_artifacts=output_artifacts or [],
            metrics=metrics or {},
            metadata=metadata or {},
        )

    @classmethod
    def failed(cls, error: str, metrics: dict[str, Any] | None = None) -> "ComponentResult":
        return cls(status="failed", error=error, metrics=metrics or {})

    @classmethod
    def skipped(cls, reason: str = "") -> "ComponentResult":
        return cls(status="skipped", metadata={"reason": reason})
