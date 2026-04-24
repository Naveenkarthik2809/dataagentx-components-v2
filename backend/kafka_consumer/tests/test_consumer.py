"""Property tests for Kafka offset commit logic.

Feature: django-migration, Property 10: Kafka Offset Commit After Success Only
"""

import json
from dataclasses import dataclass
from unittest.mock import MagicMock

import pytest
from hypothesis import given, settings as hypothesis_settings
from hypothesis import strategies as st

from kafka_consumer.consumer import KafkaConsumerService
from kafka_consumer.handlers import CDCEvent, CDCHandlerRegistry


# ---------------------------------------------------------------------------
# Helpers — lightweight Kafka message stub
# ---------------------------------------------------------------------------

@dataclass
class FakeKafkaMessage:
    """Mimics the confluent_kafka Message interface for testing."""

    _topic: str
    _offset: int
    _value: bytes | None
    _error: object = None

    def topic(self) -> str:
        return self._topic

    def offset(self) -> int:
        return self._offset

    def value(self) -> bytes | None:
        return self._value

    def error(self) -> object:
        return self._error


# ---------------------------------------------------------------------------
# Strategies
# ---------------------------------------------------------------------------

source_type_st = st.sampled_from(["generic", "salesforce", "quickbooks"])


@st.composite
def event_sequence(draw):
    """Generate a list of (source_type, should_succeed) pairs representing
    a sequence of CDC events where each handler either succeeds or fails."""
    items = draw(
        st.lists(
            st.tuples(source_type_st, st.booleans()),
            min_size=1,
            max_size=20,
        )
    )
    return items


# ---------------------------------------------------------------------------
# Property 10: Kafka Offset Commit After Success Only
# ---------------------------------------------------------------------------

# Feature: django-migration, Property 10: Kafka Offset Commit After Success Only
@pytest.mark.django_db
class TestKafkaOffsetCommitAfterSuccessOnly:
    """**Validates: Requirements 15.5**"""

    @given(events=event_sequence())
    @hypothesis_settings(max_examples=100)
    def test_offsets_committed_only_for_successful_events(self, events):
        """Property 10: For any sequence of events where some handlers
        succeed and some raise exceptions, offsets are committed only
        for events whose handlers completed successfully.
        """
        # Build registry with handlers that succeed or fail based on the plan
        registry = CDCHandlerRegistry()
        # We'll use a side-effect list to control success/failure per call
        call_index = {"i": 0}
        handler_outcomes = [succeed for _, succeed in events]

        def controlled_handler(event: CDCEvent):
            idx = call_index["i"]
            call_index["i"] += 1
            if not handler_outcomes[idx]:
                raise RuntimeError(f"Simulated failure at index {idx}")

        for stype in ("generic", "salesforce", "quickbooks"):
            registry.register(stype, controlled_handler)

        service = KafkaConsumerService(registry=registry)

        # Build fake messages
        messages = []
        for i, (source_type, _) in enumerate(events):
            payload = json.dumps({
                "source_type": source_type,
                "payload": {"idx": i},
            }).encode()
            messages.append(FakeKafkaMessage(
                _topic="cdc-events",
                _offset=i,
                _value=payload,
            ))

        # Track which offsets get committed
        committed_offsets: list[int] = []

        # Mock the consumer so we don't need a real Kafka broker
        mock_consumer = MagicMock()
        mock_consumer.commit = MagicMock(
            side_effect=lambda message, asynchronous=False: committed_offsets.append(
                message.offset()
            )
        )
        service._consumer = mock_consumer

        # Process each message through the service's internal methods
        for msg in messages:
            success = service._process_message(msg)
            if success:
                service._commit_offset(msg)

        # Verify: offsets committed only for successful events
        expected_committed = [
            i for i, (_, succeed) in enumerate(events) if succeed
        ]
        assert committed_offsets == expected_committed
