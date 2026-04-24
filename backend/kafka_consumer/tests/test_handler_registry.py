"""Property tests for CDCHandlerRegistry dispatch correctness.

Feature: django-migration, Property 9: CDC Handler Dispatch Correctness
"""

import pytest
from hypothesis import given, settings as hypothesis_settings
from hypothesis import strategies as st

from kafka_consumer.handlers import CDCEvent, CDCHandlerRegistry


# ---------------------------------------------------------------------------
# Strategies
# ---------------------------------------------------------------------------

# Source types that can be registered as handlers
source_type_st = st.text(min_size=1, max_size=30, alphabet=st.characters(
    whitelist_categories=("L", "N"),
    whitelist_characters="_-",
))


@st.composite
def cdc_event_with_registered_type(draw):
    """Generate a random set of registered source types and a CDCEvent whose
    source_type is one of the registered types."""
    # Generate between 1 and 10 distinct source types
    types = draw(
        st.lists(source_type_st, min_size=1, max_size=10, unique=True)
    )
    chosen = draw(st.sampled_from(types))
    payload = draw(st.dictionaries(
        keys=st.text(min_size=1, max_size=10),
        values=st.text(max_size=20),
        max_size=5,
    ))
    offset = draw(st.integers(min_value=0, max_value=10_000))
    topic = draw(st.text(min_size=1, max_size=30))
    event = CDCEvent(
        source_type=chosen,
        payload=payload,
        offset=offset,
        topic=topic,
    )
    return types, event


# ---------------------------------------------------------------------------
# Property 9: CDC Handler Dispatch Correctness
# ---------------------------------------------------------------------------

# Feature: django-migration, Property 9: CDC Handler Dispatch Correctness
@pytest.mark.django_db
class TestCDCHandlerDispatchCorrectness:
    """**Validates: Requirements 15.2**"""

    @given(data=cdc_event_with_registered_type())
    @hypothesis_settings(max_examples=100)
    def test_dispatch_routes_to_correct_handler_only(self, data):
        """Property 9: For any CDC event with a source type matching a
        registered handler, dispatch goes to the correct handler and no other.
        """
        registered_types, event = data

        # Track which handlers were called
        call_log: dict[str, list[CDCEvent]] = {t: [] for t in registered_types}

        registry = CDCHandlerRegistry()
        for stype in registered_types:
            # Capture stype in closure via default arg
            def make_handler(st=stype):
                def handler(evt: CDCEvent):
                    call_log[st].append(evt)
                return handler
            registry.register(stype, make_handler())

        # Dispatch the event
        registry.dispatch(event)

        # The correct handler must have been called exactly once
        assert len(call_log[event.source_type]) == 1
        assert call_log[event.source_type][0] is event

        # No other handler should have been called
        for stype in registered_types:
            if stype != event.source_type:
                assert len(call_log[stype]) == 0, (
                    f"Handler for {stype!r} was called but event source_type "
                    f"is {event.source_type!r}"
                )
