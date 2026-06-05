"""
Temporal activities registry.

Exports all activities for worker registration.

Categories:
- source: Connector-driven extraction (estimate_row_count, extract_batch_to_file)
- staging: Provider-driven staging (ensure_stage, stage_batch_file, load_to_target, cleanup_stage)
- execution: Language-agnostic code execution (execute_node_code)
- component: Component-driven orchestration (execute_component, resolve_component_execution_plan, etc.)
- persistence: DB read/write (resolve_source_connection, update_transfer_run)
"""

# ─── Source activities ────────────────────────────────────────────────────────

from app.temporal.activities.source import (
    estimate_row_count,
    extract_batch_to_file,
)

# ─── Staging activities ───────────────────────────────────────────────────────

from app.temporal.activities.staging import (
    cleanup_stage,
    ensure_stage,
    load_to_target,
    stage_batch_file,
)

# ─── Execution activities ─────────────────────────────────────────────────────

from app.temporal.activities.execution import (
    execute_node_code,
)

# ─── Persistence activities ───────────────────────────────────────────────────

from app.temporal.activities.persistence import (
    resolve_source_connection,
    update_transfer_run,
)

# ─── Component-driven execution activities ────────────────────────────────────

from app.temporal.activities.component_execution import (
    execute_component,
    execute_component_pipeline,
    cleanup_intermediate_artifacts,
    resolve_component_execution_plan,
    cleanup_staging_tables,
)

# ─── Combined list for worker registration ────────────────────────────────────

ALL_ACTIVITIES = [
    # Source (connector-driven)
    estimate_row_count,
    extract_batch_to_file,
    # Staging (provider-driven)
    ensure_stage,
    stage_batch_file,
    load_to_target,
    cleanup_stage,
    # Execution (language-agnostic)
    execute_node_code,
    # Component-driven execution
    execute_component,
    execute_component_pipeline,
    cleanup_intermediate_artifacts,
    resolve_component_execution_plan,
    cleanup_staging_tables,
    # Persistence (DB-driven)
    resolve_source_connection,
    update_transfer_run,
]

__all__ = [
    "estimate_row_count",
    "extract_batch_to_file",
    "ensure_stage",
    "stage_batch_file",
    "load_to_target",
    "cleanup_stage",
    "execute_node_code",
    "execute_component",
    "execute_component_pipeline",
    "cleanup_intermediate_artifacts",
    "resolve_component_execution_plan",
    "cleanup_staging_tables",
    "resolve_source_connection",
    "update_transfer_run",
    "ALL_ACTIVITIES",
]
