"""
MappingNodeHandler — resolves a mapping node's source/target tables and column mappings.

prepare():
    Builds MappingNodeConfig with fully-qualified source_table, target_table,
    and the list of column_mappings from mappingConfig.

execute():
    Raises NotImplementedError — mapping execution is driven by the Temporal
    workflow via load_to_target (COPY INTO) or direct INSERT INTO … SELECT.
    The workflow already handles mapping nodes specially (it needs the stage_name
    from source extraction results, which is only available at workflow runtime).
"""
from __future__ import annotations

import logging
from typing import Any, Optional

from app.pipeline.node_handlers import BaseNodeHandler, MappingNodeConfig

logger = logging.getLogger(__name__)


def _quote_id(name: str) -> str:
    """Quote an identifier that contains spaces or special characters."""
    if not name:
        return name
    if " " in name or any(c in name for c in ".-!@#$%"):
        return f'"{name}"'
    return name


class MappingNodeHandler(BaseNodeHandler):
    """
    Resolves mapping node config (source table, target table, column mappings).

    Detection: node_type == "mapping" OR component.config has "mappingConfig".
    """

    node_types = ["mapping"]

    # ── prepare ───────────────────────────────────────────────────────────────

    def prepare(
        self, node: dict, component: Any, context: Any
    ) -> Optional[MappingNodeConfig]:
        """Build MappingNodeConfig from draft node + component config."""
        node_def    = node
        node_id     = node_def.get("id", "")
        node_data   = node_def.get("data", {})
        node_type   = node_data.get("node_type", "") or node_def.get("type", "")
        comp_cfg    = (component.config or {}) if component else {}
        nd_cfg      = node_def.get("config", {}) or node_data.get("config", {})
        cfg         = {**comp_cfg, **nd_cfg}

        # Detect by mappingConfig in component even if type differs
        is_mapping = (node_type == "mapping") or bool(comp_cfg.get("mappingConfig"))
        if not is_mapping:
            return None

        mapping_config = cfg.get("mappingConfig", {}) or {}
        mappings       = mapping_config.get("mappings", [])

        # ── Target table ──────────────────────────────────────────────────────
        target_db     = cfg.get("targetDatabase", "") or cfg.get("target_database", "")
        target_schema = cfg.get("targetSchema", "")    or cfg.get("target_schema", "")
        target_tbl    = cfg.get("targetTable", "")     or cfg.get("target_table", "")
        if target_db and target_schema and target_tbl:
            full_target = f"{target_db}.{target_schema}.{target_tbl}"
        elif target_schema and target_tbl:
            full_target = f"{target_schema}.{target_tbl}"
        else:
            full_target = target_tbl

        # ── Source table ──────────────────────────────────────────────────────
        source_db     = cfg.get("sourceDatabase", "") or cfg.get("source_database", "")
        source_schema = (
            cfg.get("sourceSchemaName", "")
            or cfg.get("sourceSchema", "")
            or mapping_config.get("sourceSchema", "")
        )
        source_tbl = cfg.get("sourceTableName", "") or cfg.get("sourceTable", "")

        # If no explicit source database, fall back to runtime database
        runtime_cfg = getattr(context, "runtime_config", {}) or {}
        if not source_db and runtime_cfg:
            source_db = runtime_cfg.get("database", "")

        q_schema = _quote_id(source_schema)
        q_tbl    = _quote_id(source_tbl)
        if source_db and source_schema and source_tbl:
            full_source = f"{source_db}.{q_schema}.{q_tbl}"
        elif source_schema and source_tbl:
            full_source = f"{q_schema}.{q_tbl}"
        elif source_tbl:
            full_source = q_tbl
        else:
            # Fallback: resolve from upstream table-input node via connections
            full_source = _resolve_source_from_upstream(
                node_id=node_id,
                nodes=getattr(context, "nodes", []),
                connections=getattr(context, "connections", []),
                component_map=getattr(context, "component_map", {}),
            )

        logger.info(
            "MappingNodeHandler: node %s source=%s target=%s mappings=%d",
            node_id[:8], full_source, full_target, len(mappings),
        )

        from app.temporal.pipeline_service import TemporalPipelineService  # noqa: PLC0415
        svc = TemporalPipelineService()
        node_name = svc._resolve_node_name(node_def, node_type)

        return MappingNodeConfig(
            node_id=node_id,
            node_name=node_name,
            node_type=node_type,
            is_dry_run=context.is_dry_run,
            source_table=full_source,
            target_table=full_target,
            column_mappings=mappings,
        )

    # ── execute ───────────────────────────────────────────────────────────────

    def execute(self, config: Any, context: Any) -> Any:
        """
        Mapping execution requires the stage_name from a completed source extraction,
        which is only known at workflow runtime.  The workflow handles mapping nodes
        via the load_to_target (COPY INTO) or INSERT INTO … SELECT path.
        """
        raise NotImplementedError(
            "MappingNodeHandler.execute() is not used. "
            "Mapping execution is orchestrated by the Temporal workflow."
        )


# ── Helpers ───────────────────────────────────────────────────────────────────

def _resolve_source_from_upstream(
    node_id: str,
    nodes: list,
    connections: list,
    component_map: dict,
) -> str:
    """
    Walk connections backwards from `node_id` to find a connected table-input
    node and return its fully-qualified table reference.
    """
    for conn in connections:
        conn_target = conn.get("target") or conn.get("target_node") or conn.get("targetNodeId", "")
        conn_source = conn.get("source") or conn.get("source_node") or conn.get("sourceNodeId", "")
        if conn_target != node_id or not conn_source:
            continue
        upstream = next((n for n in nodes if n["id"] == conn_source), {})
        if upstream.get("type", "") not in ("table-input", "multi-table-input"):
            continue
        u_cfg  = upstream.get("config", {})
        u_comp = component_map.get(conn_source)
        if u_comp and u_comp.config:
            u_cfg = {**u_comp.config, **u_cfg}
        u_db, u_sc, u_tbl = (
            u_cfg.get("database", ""),
            u_cfg.get("schema", ""),
            u_cfg.get("table", ""),
        )
        if u_db and u_sc and u_tbl:
            return f"{u_db}.{u_sc}.{u_tbl}"
        if u_sc and u_tbl:
            return f"{u_sc}.{u_tbl}"
        if u_tbl:
            return u_tbl
        break
    return ""
