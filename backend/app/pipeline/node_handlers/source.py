"""
SourceNodeHandler — builds SourceNodeConfig from pipeline draft node + component config.

Handles:
- Source connection resolution (connection_id → credentials)
- Table / schema / target_table resolution (camelCase + snake_case)
- Extraction SQL building (basic vs advanced mode)
- Dry-run row limiting (wraps query in SELECT * FROM (...) LIMIT 1)

execute() is NOT implemented here — source extraction is multi-step orchestration
(ensure_stage → extract_and_stage_batch loop → load_to_target → cleanup_stage)
and must be driven by the Temporal workflow, not a single activity.
"""
from __future__ import annotations

import logging
from typing import Any, Optional
from uuid import UUID

from app.pipeline.node_handlers import BaseNodeHandler, SourceNodeConfig

logger = logging.getLogger(__name__)

# ── Dry-run helper ────────────────────────────────────────────────────────────

def apply_row_limit(sql: str, limit: int) -> str:
    """
    Wrap an arbitrary SQL query to return at most `limit` rows.

    Uses the subquery-wrap approach so any existing ORDER BY / GROUP BY
    in the original SQL is preserved:

        SELECT * FROM (<original_sql>) AS __dry_run_limit LIMIT <limit>

    This works on Snowflake, PostgreSQL, Redshift, BigQuery and Databricks.
    """
    clean = sql.strip().rstrip(";")
    return f"SELECT * FROM ({clean}) AS __dry_run_limit LIMIT {limit}"


class SourceNodeHandler(BaseNodeHandler):
    """
    Resolves a source (connector) draft node into a SourceNodeConfig.

    prepare() extracts all connection / table / SQL details and applies the
    dry-run row limit when context.is_dry_run is True.
    """

    node_types = ["source", "source-table"]

    # ── prepare ───────────────────────────────────────────────────────────────

    def prepare(
        self, node: dict, component: Any, context: Any
    ) -> Optional[SourceNodeConfig]:
        """
        Build SourceNodeConfig from merged draft-node config + component config.

        Returns None (and logs a warning) if the node has no connection_id,
        so the caller can safely skip it.
        """
        from app.temporal.pipeline_service import STAGE_NAME_TEMPLATE  # avoid circular

        # Merge: draft config (latest from UI) overrides persisted component config
        draft_cfg = node.get("config") or {}
        comp_cfg  = (component.config if component and component.config else {})
        cfg       = {**comp_cfg, **draft_cfg}

        if not cfg:
            return None

        connection_id = cfg.get("connection_id") or cfg.get("connectionId")
        if not connection_id:
            return None

        # ── Resolve source credentials ────────────────────────────────────────
        db           = getattr(context, "db", None)
        workspace_id = getattr(context, "workspace_id", None)
        pipeline_id  = getattr(context, "pipeline_id", "")

        if db is None or workspace_id is None:
            logger.warning("SourceNodeHandler.prepare: context.db or workspace_id missing")
            return None

        # Import here to avoid circular imports at module level
        from app.temporal.pipeline_service import TemporalPipelineService  # noqa: PLC0415
        svc = TemporalPipelineService()
        source_config, connector_type = svc._resolve_source(
            db, UUID(connection_id), UUID(str(workspace_id))
        )

        # ── Stage name ────────────────────────────────────────────────────────
        stage_name = cfg.get("stage_name") or STAGE_NAME_TEMPLATE.format(
            pipeline_id=str(pipeline_id)[:8]
        )

        # ── Target table ──────────────────────────────────────────────────────
        target_table = cfg.get("target_table") or cfg.get("targetTable", "")
        target_db    = cfg.get("target_database") or cfg.get("targetDatabase", "")
        target_sch   = cfg.get("target_schema") or cfg.get("targetSchema", "")
        if target_db and target_sch and target_table and "." not in target_table:
            target_table = f"{target_db}.{target_sch}.{target_table}"

        if not target_table:
            nodes       = getattr(context, "nodes", [])
            connections = getattr(context, "connections", [])
            comp_map    = getattr(context, "component_map", {})
            target_table = svc._resolve_target_from_upstream(
                node_id=node["id"],
                nodes=nodes,
                connections=connections,
                component_map=comp_map,
                runtime_config=getattr(context, "runtime_config", {}),
            )

        # ── Table / schema name ───────────────────────────────────────────────
        table_name = cfg.get("table_name") or ""
        if not table_name:
            selected = cfg.get("selectedTables") or cfg.get("selected_tables") or []
            table_name = selected[0] if selected and isinstance(selected[0], str) else ""

        schema_name = cfg.get("schema_name") or cfg.get("schemaName", "public")
        if table_name and "." in table_name:
            schema_name, table_name = table_name.split(".", 1)

        # ── Extraction SQL (connector-driven) ────────────────────────────────
        # Let the connector decide how to build extraction params from UI config.
        # SQL connectors return {"custom_query": "SELECT ..."}.
        # Non-SQL connectors (API, S3, MongoDB) return their own keys.
        from app.services.connectors.factory import build_connector as _build_connector  # noqa: PLC0415

        connector = _build_connector(connector_type)
        extraction_ui_config = {
            "mode": cfg.get("mode") or cfg.get("mode", "basic"),
            "schema_name": schema_name,
            "table_name": table_name,
            "data_selection": cfg.get("dataSelection") or cfg.get("data_selection") or "",
            "data_source_filter": cfg.get("dataSourceFilter") or cfg.get("data_source_filter") or "",
            "row_limit": cfg.get("rowLimit") or cfg.get("row_limit") or "",
            "sql_query": cfg.get("sqlQuery") or cfg.get("sql_query") or "",
        }
        extraction_config = connector.build_extraction_config(extraction_ui_config)
        custom_query = extraction_config.get("custom_query", "")
        data_selection = extraction_config.get("data_selection", "")
        data_source_filter = extraction_config.get("data_source_filter", "")
        row_limit = extraction_config.get("row_limit", "")
        load_type = (cfg.get("loadType") or cfg.get("load_type") or "full_load").strip()

        # ── Dry-run: enforce row limit on every source query ──────────────────
        if context.is_dry_run:
            custom_query = apply_row_limit(custom_query, context.dry_run_row_limit)
            logger.info(
                "DRY RUN — source %s query limited to %d row(s)",
                node.get("id", "?")[:8],
                context.dry_run_row_limit,
            )

        logger.info(
            "Source node %s: connector=%s filter=%r row_limit=%r",
            str(node.get("id", ""))[:8], connector_type, data_source_filter, row_limit,
        )

        node_name = svc._resolve_node_name(node, node.get("type", ""), component)

        return SourceNodeConfig(
            node_id=node["id"],
            node_name=node_name,
            node_type=node.get("type", "source"),
            is_dry_run=context.is_dry_run,
            connection_id=connection_id,
            connector_type=connector_type,
            source_config=source_config,
            schema_name=schema_name,
            table_name=table_name,
            target_table=target_table,
            batch_size=int(cfg.get("batch_size") or cfg.get("batchSize") or 1_000_000),
            cursor_column=cfg.get("cursor_column") or cfg.get("cursorColumn") or None,
            file_format=cfg.get("file_format") or cfg.get("fileFormat") or "parquet",
            max_retries=cfg.get("max_retries") or cfg.get("maxRetries") or 3,
            stage_name=stage_name,
            column_mappings=cfg.get("column_mappings") or cfg.get("columnMappings") or [],
            custom_query=custom_query,
            load_type=load_type,
            data_selection=data_selection,
            data_source_filter=data_source_filter,
            row_limit=row_limit,
            dry_run_row_limit=context.dry_run_row_limit,
        )

    # ── execute ───────────────────────────────────────────────────────────────

    def execute(self, config: Any, context: Any) -> Any:
        """
        Source execution is multi-step orchestration, not a single activity.

        The Temporal workflow drives:
            ensure_stage → extract_and_stage_batch (loop) → load_to_target → cleanup_stage

        This method intentionally raises NotImplementedError.  The workflow
        calls _execute_source_node() directly for source nodes.
        """
        raise NotImplementedError(
            "SourceNodeHandler.execute() is not used. "
            "Source execution is orchestrated by the workflow via _execute_source_node()."
        )
