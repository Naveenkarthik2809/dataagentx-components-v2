"""
Execution-related domain schemas — options, metrics, preview, logs, schema discovery, DDL.
"""

import uuid
from datetime import datetime
from typing import Any, Optional

from app.schemas.base import SchemaBase


# ─── Execution Options ────────────────────────────────────────────────────────


class ExecutionOptions(SchemaBase):
    """Options for pipeline execution requests."""

    dry_run: bool = False
    retry_count: int = 0
    pipeline_timeout_ms: Optional[int] = None
    force: bool = False


# ─── Execution Metrics ────────────────────────────────────────────────────────


class NodeMetrics(SchemaBase):
    """Per-node execution metrics breakdown."""

    node_id: str
    node_name: Optional[str] = None
    query_id: Optional[str] = None
    rows_produced: Optional[int] = None
    bytes_scanned: Optional[int] = None
    duration_ms: Optional[int] = None
    credits_consumed: Optional[float] = None
    partitions_scanned: Optional[int] = None
    partitions_total: Optional[int] = None
    spill_to_local_storage_bytes: Optional[int] = None
    spill_to_remote_storage_bytes: Optional[int] = None
    state: Optional[str] = None


class AggregateMetrics(SchemaBase):
    """Aggregate execution metrics across all nodes."""

    total_rows_produced: Optional[int] = None
    total_bytes_scanned: Optional[int] = None
    total_duration_ms: Optional[int] = None
    total_credits_consumed: Optional[float] = None
    node_count: Optional[int] = None
    nodes_succeeded: Optional[int] = None
    nodes_failed: Optional[int] = None


class ExecutionMetricsResponse(SchemaBase):
    """Full execution metrics response with per-node breakdown and aggregates."""

    run_id: uuid.UUID
    pipeline_id: uuid.UUID
    nodes: list[NodeMetrics] = []
    aggregate: Optional[AggregateMetrics] = None
    cached: bool = False
    stale_warning: Optional[str] = None


# ─── Data Preview ─────────────────────────────────────────────────────────────


class DataPreviewResponse(SchemaBase):
    """Data preview response with column metadata and rows."""

    columns: list[str] = []
    column_types: list[str] = []
    rows: list[list[Any]] = []
    row_count: Optional[int] = None
    truncated: bool = False
    node_id: Optional[str] = None


# ─── Log Entries ──────────────────────────────────────────────────────────────


class LogEntry(SchemaBase):
    """Single log entry for execution progress tracking."""

    query_id: Optional[str] = None
    node_id: str
    timestamp: datetime
    state: str
    message: Optional[str] = None


# ─── Schema Discovery ─────────────────────────────────────────────────────────


class SchemaDiscoveryRequest(SchemaBase):
    """Request parameters for schema discovery (used as query params)."""

    level: str  # databases, schemas, tables, table_details
    database: Optional[str] = None
    schema_name: Optional[str] = None
    table: Optional[str] = None


class SchemaDiscoveryResponse(SchemaBase):
    """Response for schema discovery at any level."""

    level: str
    items: list[dict[str, Any]] = []
    database: Optional[str] = None
    schema_name: Optional[str] = None
    table: Optional[str] = None


# ─── DDL Operations ───────────────────────────────────────────────────────────


class DDLRequest(SchemaBase):
    """Request body for DDL operations."""

    operation: str  # create, alter, drop
    target: str  # database, schema, table
    definition: dict[str, Any] = {}
    dry_run: bool = False


class DDLResponse(SchemaBase):
    """Response for DDL operations."""

    status: str  # success, failed
    operation: str
    target: str
    sql_statement: Optional[str] = None
    message: Optional[str] = None
    metadata: dict[str, Any] = {}


# ─── Single-Node Execution ────────────────────────────────────────────────────


class SingleNodeExecutionResponse(SchemaBase):
    """Response for single-node execution."""

    status: str  # success, failed
    duration_ms: int
    node_id: str
    output_ref: Optional[str] = None
    columns: list[str] = []
    column_types: list[str] = []
    rows: list[list[Any]] = []
    row_count: Optional[int] = None
    error: Optional[str] = None
