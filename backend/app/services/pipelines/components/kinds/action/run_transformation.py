# backend/app/services/pipelines/components/kinds/action/run_transformation.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("action:run-transformation")
class RunTransformationComponent(BasePipelineComponent):
    """Run Transformation — invokes a transformation pipeline by pipeline_id."""

    def get_component_type(self) -> str:
        return "action:run-transformation"

    def get_execution_role(self) -> str:
        return "sub_pipeline"

    def get_category(self) -> str:
        return "action"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Run Transformation"

    def get_description(self) -> str:
        return "Invoke a transformation pipeline by pipeline ID"

    def get_icon(self) -> str:
        return "run-transformation"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "transformationPipelineId", "type": "select", "label": "Transformation Pipeline", "description": "Transformation pipeline to execute", "options": [], "validation": {"required": True}, "order": 1},
                {"name": "waitForCompletion", "type": "boolean", "label": "Wait For Completion", "description": "Wait for the transformation to finish", "defaultValue": True, "order": 2},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"action": "run-transformation", "transformationPipelineId": "", "waitForCompletion": True}

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=False,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["orchestration"],
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "sql": "-- Run Transformation: {{transformationPipelineId}}\nCALL run_pipeline('{{transformationPipelineId}}');",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "transformationPipelineId": config.get("transformationPipelineId") or config.get("transformation_pipeline_id", ""),
            "waitForCompletion": str(config.get("waitForCompletion", True)),
        }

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
        import re

        config: dict[str, Any] = {"action": "run-transformation"}
        match = re.search(r"run_pipeline\('(.*)'\)", code)
        if match:
            config["transformationPipelineId"] = match.group(1)
        return config

    # ─── Component Execution ──────────────────────────────────────────────

    def get_input_contract(self) -> dict[str, Any]:
        return {"requires_parquet": False, "min_inputs": 0}

    def get_output_contract(self) -> dict[str, Any]:
        return {"produces_parquet": False, "produces_table_ref": True}

    async def execute(self, config: dict[str, Any], context: "Any") -> "Any":
        """
        Execute a referenced transformation pipeline as a sub-pipeline.

        Fully runtime-agnostic — delegates to ComponentOrchestrator recursively.
        The sub-pipeline's components handle their own execution using the same
        provider methods as top-level components.

        Flow:
        1. Resolve the referenced pipeline ID from config
        2. Execute it via ComponentOrchestrator.execute_pipeline()
        3. The sub-pipeline receives the current input artifacts as its source
        4. Return the sub-pipeline's final output artifacts

        Config keys expected:
        - transformationPipelineId: UUID of the pipeline to execute
        - pipelineId: alternative key
        """
        from app.pipeline.component_context import ComponentResult
        from app.services.pipelines.component_orchestrator import ComponentOrchestrator
        from uuid import UUID
        import logging
        import time

        logger = logging.getLogger(__name__)
        start_time = time.perf_counter()
        node_id = config.get("node_id", context.node_id)

        # ── 1. Resolve referenced pipeline ID ─────────────────────────────
        pipeline_id = (
            config.get("transformationPipelineId")
            or config.get("transformation_pipeline_id")
            or config.get("pipelineId")
            or config.get("pipeline_id", "")
        )

        if not pipeline_id:
            return ComponentResult.failed(
                "Run Transformation requires 'transformationPipelineId' in config"
            )

        try:
            pipeline_uuid = UUID(pipeline_id)
        except (ValueError, AttributeError):
            return ComponentResult.failed(
                f"Invalid pipeline ID: {pipeline_id}"
            )

        logger.info(
            "[run-transformation] node=%s — executing sub-pipeline %s",
            node_id[:8], pipeline_id[:8],
        )

        # ── 2. Execute sub-pipeline via ComponentOrchestrator ─────────────
        orchestrator = ComponentOrchestrator()

        # Collect sub-pipeline logs for streaming
        sub_logs: list[dict[str, Any]] = []

        def on_sub_node_start(sub_node_id: str, sub_node_name: str):
            sub_logs.append({
                "stage": "component_start",
                "message": f'  ↳ "{sub_node_name}" — Running...',
                "level": "info",
                "node_name": sub_node_name,
                "node_id": sub_node_id,
            })

        def on_sub_node_complete(sub_node_id: str, sub_node_name: str, sub_result):
            if sub_result.is_failed:
                sub_logs.append({
                    "stage": "component_failed",
                    "message": f'  ↳ "{sub_node_name}" — Failed: {sub_result.error[:200]}',
                    "level": "error",
                    "node_name": sub_node_name,
                    "node_id": sub_node_id,
                })
            else:
                metrics = sub_result.metrics or {}
                row_count = metrics.get("row_count", "")
                duration_ms = metrics.get("duration_ms", "")
                details = []
                if row_count != "":
                    details.append(f"{row_count:,} rows" if isinstance(row_count, int) else f"{row_count} rows")
                if duration_ms:
                    details.append(f"{duration_ms}ms")
                detail_str = f" ({', '.join(details)})" if details else ""
                sub_logs.append({
                    "stage": "component_complete",
                    "message": f'  ↳ "{sub_node_name}" — Completed{detail_str}',
                    "level": "info",
                    "node_name": sub_node_name,
                    "node_id": sub_node_id,
                })

        try:
            result = await orchestrator.execute_pipeline(
                db=context.db,
                pipeline_id=pipeline_uuid,
                workspace_id=UUID(context.workspace_id),
                run_id=f"{context.run_id}_sub_{node_id[:8]}",
                runtime_type=context.runtime_type,
                runtime_config=context.runtime_config,
                is_dry_run=context.is_dry_run,
                dry_run_row_limit=context.dry_run_row_limit,
                stage_name=context.stage_name,
                on_node_start=on_sub_node_start,
                on_node_complete=on_sub_node_complete,
            )
        except Exception as e:
            return ComponentResult.failed(f"Sub-pipeline execution failed: {e}")

        # ── 3. Handle result ──────────────────────────────────────────────
        duration_ms = int((time.perf_counter() - start_time) * 1000)

        if not result.is_success:
            return ComponentResult.failed(
                f"Sub-pipeline {pipeline_id[:8]} failed: {result.error}"
            )

        # Collect output artifacts from the last node that produced output
        output_artifacts = []
        for node_result in reversed(list(result.node_results.values())):
            if node_result.output_artifacts:
                output_artifacts = node_result.output_artifacts
                break

        # If no output from sub-pipeline, pass through input artifacts
        if not output_artifacts:
            output_artifacts = context.input_artifacts or []

        logger.info(
            "[run-transformation] node=%s — sub-pipeline %s completed (%d nodes, %dms)",
            node_id[:8], pipeline_id[:8], len(result.node_results), duration_ms,
        )

        return ComponentResult.success(
            output_artifacts=output_artifacts,
            metrics={
                "duration_ms": duration_ms,
                "sub_pipeline_id": pipeline_id,
                "sub_pipeline_nodes": len(result.node_results),
                "mode": "recursive_orchestration",
            },
            metadata={
                "sub_logs": sub_logs,
            },
        )
