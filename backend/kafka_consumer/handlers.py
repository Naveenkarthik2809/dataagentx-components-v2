"""CDC Handler Registry for dispatching CDC events to source-type-specific handlers."""

import logging
from dataclasses import dataclass, field
from typing import Any, Callable

logger = logging.getLogger(__name__)


@dataclass
class CDCEvent:
    """Represents a Change Data Capture event consumed from Kafka."""

    source_type: str
    payload: dict = field(default_factory=dict)
    offset: int = 0
    topic: str = ""


class CDCHandlerRegistry:
    """Registry of CDC event handlers keyed by source type.

    Handlers are callables that accept a CDCEvent and process it.
    Dispatch routes each event to the handler registered for its source_type.
    """

    def __init__(self) -> None:
        self._handlers: dict[str, Callable[[CDCEvent], Any]] = {}

    def register(self, source_type: str, handler: Callable[[CDCEvent], Any]) -> None:
        """Register a handler for a given source type.

        Args:
            source_type: The CDC source type key (e.g. 'generic', 'salesforce').
            handler: A callable that accepts a CDCEvent.
        """
        self._handlers[source_type] = handler
        logger.info("Registered CDC handler for source_type=%s", source_type)

    def dispatch(self, event: CDCEvent) -> Any:
        """Dispatch a CDC event to the appropriate registered handler.

        Args:
            event: The CDCEvent to dispatch.

        Returns:
            The return value of the handler.

        Raises:
            KeyError: If no handler is registered for the event's source_type.
        """
        handler = self._handlers.get(event.source_type)
        if handler is None:
            raise KeyError(
                f"No CDC handler registered for source_type={event.source_type!r}"
            )
        return handler(event)

    @property
    def registered_types(self) -> list[str]:
        """Return a list of all registered source types."""
        return list(self._handlers.keys())


# ---------------------------------------------------------------------------
# Default handler stubs
# ---------------------------------------------------------------------------

def _handle_generic(event: CDCEvent) -> None:
    """Default handler for generic CDC events."""
    logger.info(
        "Processing generic CDC event: topic=%s offset=%d",
        event.topic,
        event.offset,
    )


def _handle_salesforce(event: CDCEvent) -> None:
    """Default handler for Salesforce CDC events."""
    logger.info(
        "Processing Salesforce CDC event: topic=%s offset=%d",
        event.topic,
        event.offset,
    )


def _handle_quickbooks(event: CDCEvent) -> None:
    """Default handler for QuickBooks CDC events."""
    logger.info(
        "Processing QuickBooks CDC event: topic=%s offset=%d",
        event.topic,
        event.offset,
    )


def create_default_registry() -> CDCHandlerRegistry:
    """Create a CDCHandlerRegistry pre-loaded with default handler stubs."""
    registry = CDCHandlerRegistry()
    registry.register("generic", _handle_generic)
    registry.register("salesforce", _handle_salesforce)
    registry.register("quickbooks", _handle_quickbooks)
    return registry
