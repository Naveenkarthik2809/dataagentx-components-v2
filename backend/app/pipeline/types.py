"""
Pipeline node configuration schemas — dataclasses used by the pipeline
execution system (context, bridge_assembler, activities).
"""
from dataclasses import dataclass, field
from typing import Optional, Union


@dataclass
class NodeConfig:
    node_id: str
    node_type: str
    node_name: str          # human-readable label from canvas
    is_dry_run: bool = False


@dataclass
class SourceNodeConfig(NodeConfig):
    connection_id: str = ""
    connector_type: str = ""
    source_config: dict = field(default_factory=dict)
    schema_name: str = ""
    table_name: str = ""
    target_table: str = ""
    batch_size: int = 1_000_000
    cursor_column: Optional[str] = None
    file_format: str = "parquet"
    max_retries: int = 3
    stage_name: str = ""
    column_mappings: list = field(default_factory=list)
    custom_query: str = ""
    load_type: str = "full_load"
    data_selection: str = ""
    data_source_filter: str = ""
    row_limit: str = ""
    dry_run_row_limit: int = 1


@dataclass
class SqlNodeConfig(NodeConfig):
    code: str = ""
    target_table: str = ""
    post_processing: dict = field(default_factory=dict)
    bridge_steps: list = field(default_factory=list)


@dataclass
class MappingNodeConfig(NodeConfig):
    source_table: str = ""
    target_table: str = ""
    column_mappings: list = field(default_factory=list)


@dataclass
class PythonNodeConfig(NodeConfig):
    code: str = ""
    input_vars: dict = field(default_factory=dict)
    output_var: Optional[str] = None
    timeout_seconds: int = 60
    runtime_type: str = ""
    runtime_config: dict = field(default_factory=dict)


NodeConfigUnion = Union[SourceNodeConfig, SqlNodeConfig, MappingNodeConfig, PythonNodeConfig]


class NodeExecutionError(Exception):
    pass
