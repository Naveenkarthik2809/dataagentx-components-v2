"""
RunTransformationExecutor — triggers execution of a connected transformation pipeline.

This executor handles "run-transformation" nodes in orchestration pipelines.
When an orchestration pipeline reaches a run-transformation node, this executor
loads the referenced transformation pipeline and executes it as a nested run
within the same runtime context.

Follows the common executor interface pattern (execute method) so it can be
registered in the NODE_EXECUTOR_MAP dispatch and used by the execution engine.
Uses dependency injection for the pipeline_service — no global state or direct
imports of service implementations.
"""

from __future__ import annotations

from typing import Any, Protocol, runtime_checkable


@runtime_checkable
class PipelineServiceProtocol(Protocol):
    """Protocol defining the pipeline service interface used by this executor.

    Any service that can load and execute pipelines can be injected here.
    This keeps the executor decoupled from specific service implementations.
    """

    def execute_pipeline(
        self,
        pipeline_id: str,
        state_variables: list[dict[str, str]] | None = None,
        state_tables: list[dict[str, Any]] | None = None,
    ) -> dict[str, Any]:
        """Load and execute a pipeline by its ID, optionally with injected state.

        Args:
            pipeline_id: The UUID string of the pipeline to execute.
            state_variables: Optional list of key-value dicts representing state
                variables to inject into the nested pipeline execution context.
                Each dict should have 'key' and 'value' string fields.
                Defaults to None (treated as empty list by the executor).
            state_tables: Optional list of table dicts representing structured
                tabular data to inject into the nested pipeline execution context.
                Each dict should have 'columns' (list of str) and 'rows'
                (list of list of str) fields.
                Defaults to None (treated as empty list by the executor).

        Returns:
            A result dict containing at minimum:
                - run_id (str): The unique identifier of the pipeline run.
                - status (str): The execution status (e.g., "completed", "failed").
        """
        ...


class RunTransformationExecutor:
    """Executes run-transformation nodes by triggering nested pipeline execution.

    This executor is used within orchestration pipelines to trigger execution
    of a referenced transformation pipeline. It reads the
    `transformationPipelineId` from the node config, validates it, and
    delegates execution to the injected pipeline_service.

    The pipeline_service is injected via the constructor — this executor does
    not import or depend on any specific service implementation. Any object
    satisfying the PipelineServiceProtocol can be used.

    Args:
        runtime_provider: An object implementing the RuntimeProvider protocol.
            Accepted for interface consistency with other executors.
        runtime_config: Workspace runtime configuration dict. Accepted for
            interface consistency with other executors.
        pipeline_service: An optional object implementing PipelineServiceProtocol
            for loading and executing nested pipelines. When None, execution
            (non-dry-run) will raise a RuntimeError.

    Example:
        >>> executor = RunTransformationExecutor(
        ...     runtime_provider=runtime,
        ...     runtime_config=config,
        ...     pipeline_service=pipeline_svc,
        ... )
        >>> result = executor.execute(
        ...     config={"transformationPipelineId": "abc-123"},
        ...     dry_run=False,
        ... )
    """

    def __init__(
        self,
        runtime_provider: Any = None,
        runtime_config: dict[str, Any] | None = None,
        pipeline_service: Any | None = None,
    ) -> None:
        self.runtime = runtime_provider
        self.runtime_config = runtime_config or {}
        self.pipeline_service = pipeline_service

    def execute(self, config: dict[str, Any], dry_run: bool = False) -> dict[str, Any]:
        """Execute a run-transformation node.

        Reads the `transformationPipelineId` from the node config and either
        validates it (dry_run) or triggers nested pipeline execution. Also
        extracts `stateVariables` and `stateTables` from the config to forward
        as execution context to the nested pipeline.

        Args:
            config: Node configuration dict. Must contain:
                - transformationPipelineId (str): UUID of the transformation
                  pipeline to execute.
                May optionally contain:
                - stateVariables (list[dict]): Key-value pairs to inject as
                  state variables into the nested pipeline execution context.
                - stateTables (list[dict]): Structured table data to inject
                  into the nested pipeline execution context.
            dry_run: When True, validate the configuration without triggering
                execution. Returns a validation result.

        Returns:
            A result dict containing:
                - pipeline_id (str): The referenced transformation pipeline ID.
                - executed (bool): Whether the nested pipeline was executed.
                - status (str): "validated" for dry_run, or the nested run status.
                - run_id (str | None): The nested run ID if executed, else None.
                - stateVariables (list): Extracted state variables (dry_run only).
                - stateTables (list): Extracted state tables (dry_run only).

        Raises:
            ValueError: If `transformationPipelineId` is missing or empty in config.
            RuntimeError: If pipeline_service is not available for non-dry-run execution.
        """
        pipeline_id = config.get("transformationPipelineId")
        if not pipeline_id:
            raise ValueError("Run Transformation node requires a transformationPipelineId")

        # Extract state injection data from config
        state_variables = config.get("stateVariables") or []
        state_tables = config.get("stateTables") or []

        if dry_run:
            return {
                "pipeline_id": pipeline_id,
                "executed": False,
                "status": "validated",
                "stateVariables": state_variables,
                "stateTables": state_tables,
            }

        # Non-dry-run: trigger nested pipeline execution with state
        if self.pipeline_service is None:
            raise RuntimeError(
                "RunTransformationExecutor requires a pipeline_service to execute "
                "nested pipelines. Ensure pipeline_service is injected at construction time."
            )

        result = self.pipeline_service.execute_pipeline(
            pipeline_id,
            state_variables=state_variables,
            state_tables=state_tables,
        )
        return {
            "pipeline_id": pipeline_id,
            "executed": True,
            "run_id": result.get("run_id"),
            "status": result.get("status", "unknown"),
        }
