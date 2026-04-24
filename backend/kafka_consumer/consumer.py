"""Kafka Consumer Service for CDC event ingestion.

Connects to Kafka, subscribes to CDC topics, and dispatches events
to the CDCHandlerRegistry. Commits offsets only after successful
handler execution (at-least-once semantics).
"""

import json
import logging
import time
from typing import Any

from django.conf import settings

from kafka_consumer.handlers import CDCEvent, CDCHandlerRegistry, create_default_registry

logger = logging.getLogger(__name__)

# Default configuration
DEFAULT_POLL_TIMEOUT = 1.0  # seconds
MAX_BACKOFF_SECONDS = 60
INITIAL_BACKOFF_SECONDS = 1


class KafkaConsumerService:
    """Daemon that consumes CDC events from Kafka topics.

    Attributes:
        registry: The CDCHandlerRegistry used for event dispatch.
    """

    def __init__(
        self,
        registry: CDCHandlerRegistry | None = None,
        topics: list[str] | None = None,
        poll_timeout: float = DEFAULT_POLL_TIMEOUT,
    ) -> None:
        self.registry = registry or create_default_registry()
        self._topics = topics or ["cdc-events"]
        self._poll_timeout = poll_timeout
        self._consumer: Any = None
        self._running = False

    # ------------------------------------------------------------------
    # Connection
    # ------------------------------------------------------------------

    def _create_consumer(self) -> Any:
        """Create and return a confluent_kafka Consumer instance."""
        from confluent_kafka import Consumer  # type: ignore[import-untyped]

        kafka_config = settings.PROVIDER_CONFIG.get("kafka", {})
        bootstrap_servers = kafka_config.get(
            "bootstrap_servers",
            settings.PROVIDER_CONFIG.get("kafka", {}).get(
                "bootstrap_servers", "kafka:9092"
            ),
        )
        consumer_group = kafka_config.get("consumer_group", "dataagentx-cdc")

        conf = {
            "bootstrap.servers": bootstrap_servers,
            "group.id": consumer_group,
            "auto.offset.reset": "earliest",
            "enable.auto.commit": False,  # manual commit for at-least-once
        }
        return Consumer(conf)

    def _connect_with_backoff(self) -> None:
        """Connect to Kafka with exponential backoff on failure."""
        backoff = INITIAL_BACKOFF_SECONDS
        while self._running:
            try:
                self._consumer = self._create_consumer()
                self._consumer.subscribe(self._topics)
                logger.info(
                    "Connected to Kafka and subscribed to topics: %s",
                    self._topics,
                )
                return
            except Exception as exc:
                logger.warning(
                    "Kafka broker unreachable, retrying in %ds: %s",
                    backoff,
                    exc,
                )
                time.sleep(backoff)
                backoff = min(backoff * 2, MAX_BACKOFF_SECONDS)

    # ------------------------------------------------------------------
    # Message processing
    # ------------------------------------------------------------------

    def _parse_message(self, raw_value: bytes) -> CDCEvent:
        """Parse raw Kafka message bytes into a CDCEvent."""
        data = json.loads(raw_value)
        return CDCEvent(
            source_type=data.get("source_type", "generic"),
            payload=data.get("payload", {}),
            offset=data.get("offset", 0),
            topic=data.get("topic", ""),
        )

    def _process_message(self, message: Any) -> bool:
        """Process a single Kafka message.

        Returns True if the handler executed successfully, False otherwise.
        """
        try:
            raw_value = message.value()
            if raw_value is None:
                return False

            event = self._parse_message(raw_value)
            # Enrich event with Kafka metadata
            event.offset = message.offset()
            event.topic = message.topic()

            self.registry.dispatch(event)
            return True

        except json.JSONDecodeError as exc:
            logger.error(
                "Failed to parse CDC message: topic=%s offset=%s error=%s",
                message.topic(),
                message.offset(),
                exc,
            )
            return False
        except KeyError as exc:
            logger.error(
                "No handler for CDC event: topic=%s offset=%s error=%s",
                message.topic(),
                message.offset(),
                exc,
            )
            return False
        except Exception as exc:
            logger.error(
                "Handler failed for CDC event: topic=%s offset=%s error=%s",
                message.topic(),
                message.offset(),
                exc,
            )
            return False

    def _commit_offset(self, message: Any) -> None:
        """Commit the offset for a successfully processed message."""
        try:
            self._consumer.commit(message=message, asynchronous=False)
        except Exception as exc:
            logger.error("Failed to commit offset: %s", exc)

    # ------------------------------------------------------------------
    # Consumer loop
    # ------------------------------------------------------------------

    def start(self) -> None:
        """Start the blocking consumer loop.

        Consumes messages, parses them, dispatches to the handler registry,
        and commits offsets only after successful handler execution.
        """
        self._running = True
        self._connect_with_backoff()

        if self._consumer is None:
            logger.error("Failed to connect to Kafka; consumer not started.")
            return

        logger.info("Kafka consumer loop started.")
        try:
            while self._running:
                message = self._consumer.poll(timeout=self._poll_timeout)
                if message is None:
                    continue
                if message.error():
                    logger.error("Kafka consumer error: %s", message.error())
                    continue

                success = self._process_message(message)
                if success:
                    self._commit_offset(message)
        except KeyboardInterrupt:
            logger.info("Kafka consumer interrupted.")
        finally:
            self.stop()

    def stop(self) -> None:
        """Stop the consumer loop and close the Kafka consumer."""
        self._running = False
        if self._consumer is not None:
            try:
                self._consumer.close()
            except Exception as exc:
                logger.warning("Error closing Kafka consumer: %s", exc)
            self._consumer = None
            logger.info("Kafka consumer stopped.")
