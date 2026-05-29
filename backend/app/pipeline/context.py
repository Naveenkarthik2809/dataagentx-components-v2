"""
PipelineContext — carries all resolved node configs through the execution pipeline.
"""
from dataclasses import dataclass, field
from typing import Any, Optional

from app.pipeline.schemas import (
    SourceNodeConfig, SqlNodeConfig, MappingNodeConfig, PythonNodeConfig, NodeConfigUnion
)


@dataclass
class PipelineContext:
    pipeline_id: str
    run_id: str
    runtime_type: str
    runtime_config: dict
    workspace_id: str
    is_dry_run: bool = False
    dry_run_row_limit: int = 1

    source_nodes: list = field(default_factory=list)
    sql_nodes: list = field(default_factory=list)
    mapping_nodes: list = field(default_factory=list)

    # Internal state for bridge assembly
    direct_bridge_input: dict = field(default_factory=dict)
    direct_bridge_output: dict = field(default_factory=dict)
    bridge_inlined_run_transforms: set = field(default_factory=set)
    component_map: dict = field(default_factory=dict)
    nodes: list = field(default_factory=list)
    connections: list = field(default_factory=list)
    sorted_node_ids: list = field(default_factory=list)
    runtime: Any = None
    db: Any = None

    def route(self, config: NodeConfigUnion) -> None:
        if isinstance(config, SourceNodeConfig):
            self.source_nodes.append(config)
        elif isinstance(config, MappingNodeConfig):
            self.mapping_nodes.append(config)
        elif isinstance(config, (SqlNodeConfig, PythonNodeConfig)):
            # Python nodes execute in the SQL slot — ordered with SQL transforms
            self.sql_nodes.append(config)

    def to_workflow_params(self) -> dict:
        """Serialize to the dict format the workflow already understands."""
        return {
            "pipeline_id": self.pipeline_id,
            "transfer_run_id": self.run_id,
            "runtime_type": self.runtime_type,
            "runtime_config": self.runtime_config,
            "workspace_id": self.workspace_id,
            "is_dry_run": self.is_dry_run,
            "dry_run_row_limit": self.dry_run_row_limit,
            "source_nodes": [self._source_to_dict(n) for n in self.source_nodes],
            "sql_nodes": [self._sql_to_dict(n) for n in self.sql_nodes],
            "mapping_nodes": [self._mapping_to_dict(n) for n in self.mapping_nodes],
        }

    def _source_to_dict(self, n: SourceNodeConfig) -> dict:
        return {
            "node_id": n.node_id, "node_name": n.node_name, "node_type": n.node_type,
            "connection_id": n.connection_id, "connector_type": n.connector_type,
            "source_config": n.source_config, "schema_name": n.schema_name,
            "table_name": n.table_name, "target_table": n.target_table,
            "batch_size": n.batch_size, "cursor_column": n.cursor_column,
            "file_format": n.file_format, "max_retries": n.max_retries,
            "stage_name": n.stage_name, "column_mappings": n.column_mappings,
            "custom_query": n.custom_query, "load_type": n.load_type,
            "data_selection": n.data_selection, "data_source_filter": n.data_source_filter,
            "row_limit": n.row_limit, "is_dry_run": n.is_dry_run,
            "dry_run_row_limit": n.dry_run_row_limit,
        }

    def _sql_to_dict(self, n: SqlNodeConfig) -> dict:
        return {
            "node_id": n.node_id, "node_name": n.node_name, "node_type": n.node_type,
            "code": n.code, "target_table": n.target_table,
            "post_processing": n.post_processing, "bridge_steps": n.bridge_steps,
            "is_dry_run": n.is_dry_run,
        }

    def _mapping_to_dict(self, n: MappingNodeConfig) -> dict:
        return {
            "node_id": n.node_id, "node_name": n.node_name, "node_type": n.node_type,
            "source_table": n.source_table, "target_table": n.target_table,
            "column_mappings": n.column_mappings, "is_dry_run": n.is_dry_run,
        }
