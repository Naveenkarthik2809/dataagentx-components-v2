# backend/app/services/pipelines/components/kinds/action/alter_warehouse.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("action:alter-warehouse")
class AlterWarehouseComponent(BasePipelineComponent):
    """Alter Warehouse — modifies warehouse configuration settings."""

    def get_component_type(self) -> str:
        return "action:alter-warehouse"

    def get_execution_role(self) -> str:
        return "action"

    def get_category(self) -> str:
        return "action"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Alter Warehouse"

    def get_description(self) -> str:
        return "Modify warehouse configuration settings such as size, auto-suspend, and scaling"

    def get_icon(self) -> str:
        return "alter-warehouse"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "warehouseName", "type": "select", "label": "Warehouse Name", "description": "Name of the warehouse to alter", "options": [], "validation": {"required": True}, "order": 1},
                {"name": "operation", "type": "select", "label": "Operation", "description": "Operation to perform on the warehouse", "options": [{"label": "Resize", "value": "resize"}, {"label": "Suspend", "value": "suspend"}, {"label": "Resume", "value": "resume"}, {"label": "Set Properties", "value": "set-properties"}], "validation": {"required": True}, "order": 2},
                {"name": "warehouseSize", "type": "select", "label": "Warehouse Size", "description": "New size for the warehouse", "options": [{"label": "X-Small", "value": "xsmall"}, {"label": "Small", "value": "small"}, {"label": "Medium", "value": "medium"}, {"label": "Large", "value": "large"}, {"label": "X-Large", "value": "xlarge"}], "visibleWhen": {"field": "operation", "operator": "eq", "value": "resize"}, "order": 3},
                {"name": "autoSuspend", "type": "number", "label": "Auto Suspend (seconds)", "description": "Seconds of inactivity before auto-suspend (0 to disable)", "visibleWhen": {"field": "operation", "operator": "eq", "value": "set-properties"}, "order": 4},
                {"name": "autoResume", "type": "select", "label": "Auto Resume", "description": "Automatically resume when a query is submitted", "options": [{"label": "True", "value": "true"}, {"label": "False", "value": "false"}], "visibleWhen": {"field": "operation", "operator": "eq", "value": "set-properties"}, "order": 5},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "action": "alter-warehouse",
            "warehouseName": "",
            "operation": "resize",
            "warehouseSize": "",
            "autoSuspend": 600,
            "autoResume": "true",
        }

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=False,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["orchestration"],
        )

    # ─── Templates ────────────────────────────────────────────────────────

    _OPERATION_TEMPLATES: dict[str, str] = {
        "resize": "ALTER WAREHOUSE {{warehouseName}} SET WAREHOUSE_SIZE = '{{warehouseSize}}';",
        "suspend": "ALTER WAREHOUSE {{warehouseName}} SUSPEND;",
        "resume": "ALTER WAREHOUSE {{warehouseName}} RESUME;",
        "set-properties": "ALTER WAREHOUSE {{warehouseName}} SET AUTO_SUSPEND = {{autoSuspend}} AUTO_RESUME = {{autoResume}};",
    }

    def get_templates(self) -> dict[str, str]:
        return {
            "sql": self._OPERATION_TEMPLATES["resize"],
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "warehouseName": config.get("warehouseName", ""),
            "warehouseSize": (config.get("warehouseSize", "") or "").upper(),
            "autoSuspend": str(config.get("autoSuspend", 600)),
            "autoResume": str(config.get("autoResume", "true")).upper(),
        }

    def config_to_code(self, config: dict[str, Any], language: str) -> str:
        if language not in self.get_supported_languages():
            raise ValueError(
                f"Language '{language}' not supported by {self.get_component_type()}. "
                f"Supported: {self.get_supported_languages()}"
            )
        operation = config.get("operation", "resize")
        template = self._OPERATION_TEMPLATES.get(operation)
        if not template:
            raise ValueError(f"No template for operation '{operation}'")
        placeholders = self.build_placeholders(config, language)
        return self.interpolate_template(template, placeholders)

    def code_to_config(self, code: str, language: str) -> dict[str, Any]:
        import re

        config: dict[str, Any] = {"action": "alter-warehouse"}

        # Extract warehouse name
        wh_match = re.search(r"ALTER WAREHOUSE\s+(\S+)", code, re.IGNORECASE)
        if wh_match:
            config["warehouseName"] = wh_match.group(1)

        # Determine operation from SQL pattern
        if re.search(r"\bSUSPEND\s*;", code, re.IGNORECASE):
            config["operation"] = "suspend"
        elif re.search(r"\bRESUME\s*;", code, re.IGNORECASE):
            config["operation"] = "resume"
        elif re.search(r"WAREHOUSE_SIZE\s*=", code, re.IGNORECASE):
            config["operation"] = "resize"
            size_match = re.search(r"WAREHOUSE_SIZE\s*=\s*'([^']*)'", code, re.IGNORECASE)
            if size_match:
                config["warehouseSize"] = size_match.group(1).lower()
        elif re.search(r"AUTO_SUSPEND|AUTO_RESUME", code, re.IGNORECASE):
            config["operation"] = "set-properties"
            suspend_match = re.search(r"AUTO_SUSPEND\s*=\s*(\d+)", code, re.IGNORECASE)
            if suspend_match:
                config["autoSuspend"] = int(suspend_match.group(1))
            resume_match = re.search(r"AUTO_RESUME\s*=\s*(\w+)", code, re.IGNORECASE)
            if resume_match:
                config["autoResume"] = resume_match.group(1).lower()

        return config

    async def execute(self, config: dict[str, Any], context: "Any") -> "Any":
        """Execute ALTER WAREHOUSE on the runtime.

        Generates the appropriate ALTER WAREHOUSE SQL from config and
        executes it against the resolved Snowflake runtime.
        """
        from app.pipeline.component_context import ComponentResult
        from app.services.runtimes.factory import get_runtime_provider
        from app.temporal.activities._session import create_provider_session
        import time
        import logging

        logger = logging.getLogger(__name__)
        start_time = time.perf_counter()
        node_id = config.get("node_id", getattr(context, "node_id", "unknown"))

        # Validate required fields before execution
        warehouse_name = config.get("warehouseName", "").strip()
        operation = config.get("operation", "").strip()

        missing = []
        if not warehouse_name:
            missing.append("Warehouse Name")
        if not operation:
            missing.append("Operation")

        # Operation-specific validation
        if operation == "resize" and not config.get("warehouseSize", "").strip():
            missing.append("Warehouse Size")

        if missing:
            return ComponentResult.failed(
                f"Alter Warehouse: required fields are missing: {', '.join(missing)}"
            )

        # Connect to runtime
        try:
            provider = get_runtime_provider(context.runtime_type, context.runtime_config)
            create_provider_session(provider, context.runtime_config)
        except Exception as e:
            return ComponentResult.failed(f"Failed to connect to runtime: {e}")

        # Generate SQL from config
        try:
            sql = self.config_to_code(config, "sql")
        except Exception as e:
            return ComponentResult.failed(f"Failed to generate ALTER WAREHOUSE SQL: {e}")

        if not sql or not sql.strip():
            return ComponentResult.failed("Alter Warehouse: no valid SQL generated from config")

        logger.info("[alter-warehouse] node=%s — executing: %s", node_id[:8], sql.strip())

        # Execute on runtime
        try:
            provider.execute_query(sql)
        except Exception as e:
            return ComponentResult.failed(f"ALTER WAREHOUSE failed: {e}")

        duration_ms = int((time.perf_counter() - start_time) * 1000)
        logger.info("[alter-warehouse] node=%s — completed in %dms", node_id[:8], duration_ms)

        # Pass through upstream artifacts (ALTER WAREHOUSE doesn't transform data)
        output_artifacts = context.input_artifacts if context.input_artifacts else []

        return ComponentResult.success(
            output_artifacts=output_artifacts,
            metrics={"duration_ms": duration_ms, "sql": sql.strip()},
        )
