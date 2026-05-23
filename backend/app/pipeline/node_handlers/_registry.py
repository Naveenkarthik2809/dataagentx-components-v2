"""
Auto-registration of all node handlers.

Import this module once at startup (e.g., in worker.py) to populate
NodeHandlerRegistry with every available handler.

Usage:
    import app.pipeline.node_handlers._registry  # noqa: F401
    # or
    from app.pipeline.node_handlers._registry import handler_activities
"""
from app.pipeline.node_handlers import NodeHandlerRegistry

from app.pipeline.node_handlers.source import SourceNodeHandler
from app.pipeline.node_handlers.sql import SqlNodeHandler
from app.pipeline.node_handlers.transform_pipeline import TransformPipelineHandler
from app.pipeline.node_handlers.bridge import BridgeInputHandler, BridgeOutputHandler
from app.pipeline.node_handlers.mapping import MappingNodeHandler
from app.pipeline.node_handlers.python_execution import PythonNodeHandler

_ALL_HANDLERS = [
    SourceNodeHandler(),
    SqlNodeHandler(),
    TransformPipelineHandler(),
    BridgeInputHandler(),
    BridgeOutputHandler(),
    MappingNodeHandler(),
    PythonNodeHandler(),
]

for _handler in _ALL_HANDLERS:
    NodeHandlerRegistry.register(_handler)

# Expose handler execute methods that carry @activity.defn so worker.py can
# append them to its activities list.  Handlers whose execute() raises
# NotImplementedError (source, bridge, mapping) are excluded.
handler_activities = [
    h.execute
    for h in _ALL_HANDLERS
    if callable(getattr(h, "execute", None))
    and not getattr(h.execute, "_not_an_activity", False)
    # Only include methods that were decorated with @activity.defn
    and hasattr(h.execute, "__temporal_activity_definition")
]

__all__ = ["NodeHandlerRegistry", "handler_activities"]
