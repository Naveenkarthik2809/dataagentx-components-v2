"""
Temporal activities registry.

Exports all activities organized by category for worker registration.
Also provides legacy aliases for backward compatibility with in-flight workflows.

Categories:
- source: Connector-driven extraction (estimate_row_count, extract_batch_to_file)
- staging: Provider-driven staging (ensure_stage, stage_batch_file, load_to_target, cleanup_stage)
- execution: Language-agnostic code execution (execute_node_code)
- persistence: DB read/write (resolve_source_connection, update_transfer_run)
- legacy: Old activity names kept for in-flight workflow compatibility
"""

# ─── New modular activities ───────────────────────────────────────────────────

from app.temporal.activities.source import (
    estimate_row_count,
    extract_batch_to_file,
)
from app.temporal.activities.staging import (
    cleanup_stage,
    ensure_stage,
    load_to_target,
    stage_batch_file,
)
from app.temporal.activities.execution import (
    execute_node_code,
)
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

# ─── Legacy activities (backward compat for in-flight workflows) ──────────────
# Only activities with UNIQUE Temporal names that don't exist in the new files.
# These will be removed after all old workflows drain.
#
# Activities like ensure_stage, load_to_target, cleanup_stage, estimate_row_count,
# resolve_source_connection, and update_transfer_run share the same Temporal name
# between _legacy.py and the new files — the new files take precedence.
# Only the following have unique names not covered by new activities:

from app.temporal.activities._legacy import (
    extract_and_stage_batch,   # replaced by extract_batch_to_file + stage_batch_file
    execute_sql_node,          # replaced by execute_node_code(language="sql")
    execute_python_node,       # replaced by execute_node_code(language="python")
    execute_python_snowpark,   # replaced by execute_node_code(language="python_snowpark")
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
    # Component-driven execution (v4)
    execute_component,
    execute_component_pipeline,
    cleanup_intermediate_artifacts,
    resolve_component_execution_plan,
    cleanup_staging_tables,
    # Persistence (DB-driven)
    resolve_source_connection,
    update_transfer_run,
    # Legacy (backward compat — remove after workflow drain)
    extract_and_stage_batch,
    execute_sql_node,
    execute_python_node,
    execute_python_snowpark,
]

__all__ = [
    # New activities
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
    # Legacy
    "extract_and_stage_batch",
    "execute_sql_node",
    "execute_python_node",
    "execute_python_snowpark",
    # Registry
    "ALL_ACTIVITIES",
]
