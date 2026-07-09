"""
Dataclasses for Temporal workflow/activity inputs and outputs.

These must be serializable (no SQLAlchemy models, no DB sessions).
Temporal serializes them to JSON for transport between client → worker.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Optional


@dataclass
class ExtractionParams:
    """Input to the PipelineExtractionWorkflow."""

    # Identifiers
    pipeline_id: str
    workspace_id: str
    transfer_run_id: str
    node_id: str

    # Source config
    connection_id: str
    connector_type: str
    source_config: dict[str, Any]

    # Extraction config
    schema_name: str
    table_name: str
    target_table: str
    batch_size: int = 1_000_000
    cursor_column: Optional[str] = None
    file_format: str = "parquet"
    max_retries: int = 3
    stage_name: str = ""

    # Runtime config (for staging/loading into Snowflake)
    runtime_type: str = "snowflake"
    runtime_config: dict[str, Any] = field(default_factory=dict)


@dataclass
class BatchResult:
    """Output from a single extract_and_stage_batch activity."""

    is_empty: bool = False
    row_count: int = 0
    file_name: str = ""
    size_bytes: int = 0
    cursor_state: Optional[dict[str, Any]] = None
    error: Optional[str] = None


@dataclass
class LoadResult:
    """Output from the load_to_target activity.

    status can be:
      - "success": all rows loaded successfully
      - "partial": some rows loaded, some failed (type mismatch, etc.)
      - "failed": zero rows loaded or exception during COPY INTO
    """

    status: str = "success"
    target_table: str = ""
    rows_loaded: int = 0
    details: str = ""
    error: Optional[str] = None


@dataclass
class ExtractionResult:
    """Final output of the PipelineExtractionWorkflow."""

    status: str = "success"
    rows_extracted: int = 0
    batches_completed: int = 0
    batches_failed: int = 0
    target_table: str = ""
    stage_name: str = ""
    bytes_staged: int = 0
    error: Optional[str] = None
