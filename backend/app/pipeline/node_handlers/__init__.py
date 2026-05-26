"""
Base classes for the pipeline node handler registry.
"""
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any, Optional, Union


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


class BaseNodeHandler(ABC):
    node_types: list[str] = []

    @property
    def activity_label(self) -> str:
        return self.node_types[0] if self.node_types else "unknown"

    @abstractmethod
    def prepare(
        self,
        node: dict,
        component: Any,
        context: Any,
    ) -> Optional[Union[NodeConfigUnion, list[NodeConfigUnion]]]:
        """
        Build one (or more) NodeConfig objects from the draft node + component.

        Returns:
            - A single NodeConfig subclass instance
            - A list of NodeConfig instances (e.g. transform-pipeline inlining)
            - None to skip this node entirely
        """
        ...

    def execute(self, config: Any, context: Any) -> Any:
        """
        Execute the node at Temporal activity time.

        Handlers that support standalone execution (SQL, Python) override this.
        Handlers that are orchestrated by the workflow (source, bridge, mapping)
        raise NotImplementedError.
        """
        raise NotImplementedError(
            f"{self.__class__.__name__}.execute() is not implemented. "
            "This node type is executed by the Temporal workflow directly."
        )


class NodeHandlerRegistry:
    _registry: dict[str, "BaseNodeHandler"] = {}

    @classmethod
    def register(cls, handler: "BaseNodeHandler"):
        for t in handler.node_types:
            cls._registry[t] = handler

    @classmethod
    def get(cls, node_type: str) -> Optional["BaseNodeHandler"]:
        return cls._registry.get(node_type)

    @classmethod
    def registered_types(cls) -> list[str]:
        return list(cls._registry.keys())
