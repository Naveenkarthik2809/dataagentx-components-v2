"""
Property-based tests for Runtime Factory and Registry.

Tests that the factory correctly instantiates registered providers and raises
ValueError with supported types for unknown runtime types.

**Validates: Requirements 3.5, 3.6**
"""

from typing import Any, AsyncGenerator

import pytest
from hypothesis import given, settings, assume
from hypothesis import strategies as st

from app.services.runtimes.base import RuntimeProviderBase
from app.services.runtimes.factory import (
    RUNTIME_PROVIDER_REGISTRY,
    get_runtime_provider,
    register_runtime_provider,
)


# ─── Test Providers ──────────────────────────────────────────────────────────


class FakeProviderA(RuntimeProviderBase):
    """Concrete test provider A."""

    def __init__(self, config: dict):
        self.config = config

    def validate_query(self, query: str) -> dict:
        return {}

    def execute_query(self, query: str, parameters: dict | None = None) -> dict:
        return {}

    def get_status(self) -> dict:
        return {}

    def preview_results(self, query_id: str, node_id: str, limit: int = 100) -> dict:
        return {}

    def get_execution_metrics(self, query_id: str) -> dict:
        return {}

    def get_query_status(self, query_id: str) -> dict:
        return {}

    def cancel_query(self, query_id: str) -> bool:
        return True

    def validate_connection(self) -> bool:
        return True

    def discover_schema(
        self, level: str, database: str | None = None,
        schema: str | None = None, table: str | None = None,
    ) -> dict:
        return {}

    def execute_ddl(self, operation: str, target: str, definition: dict) -> dict:
        return {}

    async def stream_execution_logs(self, query_ids: dict) -> AsyncGenerator:
        yield {}

    def retry_query(self, query_id: str, node_id: str) -> dict:
        return {}

    def create_session(self, config: dict) -> Any:
        return None

    def close_session(self) -> None:
        pass

    def classify_error(self, error: Exception) -> str:
        return "transient"


class FakeProviderB(RuntimeProviderBase):
    """Concrete test provider B."""

    def __init__(self, config: dict):
        self.config = config

    def validate_query(self, query: str) -> dict:
        return {}

    def execute_query(self, query: str, parameters: dict | None = None) -> dict:
        return {}

    def get_status(self) -> dict:
        return {}

    def preview_results(self, query_id: str, node_id: str, limit: int = 100) -> dict:
        return {}

    def get_execution_metrics(self, query_id: str) -> dict:
        return {}

    def get_query_status(self, query_id: str) -> dict:
        return {}

    def cancel_query(self, query_id: str) -> bool:
        return True

    def validate_connection(self) -> bool:
        return True

    def discover_schema(
        self, level: str, database: str | None = None,
        schema: str | None = None, table: str | None = None,
    ) -> dict:
        return {}

    def execute_ddl(self, operation: str, target: str, definition: dict) -> dict:
        return {}

    async def stream_execution_logs(self, query_ids: dict) -> AsyncGenerator:
        yield {}

    def retry_query(self, query_id: str, node_id: str) -> dict:
        return {}

    def create_session(self, config: dict) -> Any:
        return None

    def close_session(self) -> None:
        pass

    def classify_error(self, error: Exception) -> str:
        return "transient"


# ─── Fixture: Isolated Registry ──────────────────────────────────────────────

# We register test providers in a controlled set of known types
KNOWN_TEST_TYPES = {"test_alpha", "test_beta"}


@pytest.fixture(autouse=True)
def isolated_registry():
    """Save and restore the global registry around each test."""
    original = RUNTIME_PROVIDER_REGISTRY.copy()
    RUNTIME_PROVIDER_REGISTRY.clear()
    # Register our test providers
    RUNTIME_PROVIDER_REGISTRY["test_alpha"] = FakeProviderA
    RUNTIME_PROVIDER_REGISTRY["test_beta"] = FakeProviderB
    yield
    RUNTIME_PROVIDER_REGISTRY.clear()
    RUNTIME_PROVIDER_REGISTRY.update(original)


# ─── Strategies ───────────────────────────────────────────────────────────────

# Strategy for registered runtime types
registered_type_strategy = st.sampled_from(sorted(KNOWN_TEST_TYPES))

# Strategy for unregistered runtime types (strings that are NOT in our known set)
unregistered_type_strategy = st.text(
    alphabet=st.characters(
        whitelist_categories=("L", "N", "P"),
        blacklist_characters="\x00",
    ),
    min_size=1,
    max_size=50,
).filter(lambda s: s not in KNOWN_TEST_TYPES)

# Strategy for config dictionaries
config_strategy = st.dictionaries(
    keys=st.text(min_size=1, max_size=20, alphabet=st.characters(whitelist_categories=("L",))),
    values=st.one_of(st.text(max_size=50), st.integers(), st.booleans()),
    max_size=5,
)


# ─── Property 3: Runtime factory correctness ─────────────────────────────────


class TestRuntimeFactoryCorrectness:
    """
    **Validates: Requirements 3.5, 3.6**

    Property 3: For any string runtime_type, if it is in the set of registered
    runtime types then get_runtime_provider(runtime_type, config) SHALL return
    an instance of the corresponding provider class; if it is NOT in the
    registered set, the factory SHALL raise a ValueError whose message contains
    all supported runtime type names.
    """

    @given(runtime_type=registered_type_strategy, config=config_strategy)
    @settings(max_examples=100)
    def test_registered_type_returns_correct_instance(self, runtime_type, config):
        """Registered runtime types produce instances of the correct provider class."""
        expected_cls = RUNTIME_PROVIDER_REGISTRY[runtime_type]
        provider = get_runtime_provider(runtime_type, config)
        assert isinstance(provider, expected_cls), (
            f"Expected instance of {expected_cls.__name__}, "
            f"got {type(provider).__name__}"
        )

    @given(runtime_type=registered_type_strategy, config=config_strategy)
    @settings(max_examples=100)
    def test_registered_type_returns_runtime_provider_base_instance(self, runtime_type, config):
        """Registered runtime types produce instances that are RuntimeProviderBase subclasses."""
        provider = get_runtime_provider(runtime_type, config)
        assert isinstance(provider, RuntimeProviderBase), (
            f"Provider should be a RuntimeProviderBase instance, "
            f"got {type(provider).__name__}"
        )

    @given(runtime_type=registered_type_strategy, config=config_strategy)
    @settings(max_examples=100)
    def test_registered_type_passes_config(self, runtime_type, config):
        """The factory passes the config dict to the provider constructor."""
        provider = get_runtime_provider(runtime_type, config)
        assert provider.config == config, (
            f"Provider config should be {config}, got {provider.config}"
        )

    @given(runtime_type=unregistered_type_strategy, config=config_strategy)
    @settings(max_examples=100)
    def test_unregistered_type_raises_value_error(self, runtime_type, config):
        """Unregistered runtime types raise ValueError."""
        with pytest.raises(ValueError):
            get_runtime_provider(runtime_type, config)

    @given(runtime_type=unregistered_type_strategy, config=config_strategy)
    @settings(max_examples=100)
    def test_unregistered_type_error_contains_supported_types(self, runtime_type, config):
        """ValueError message contains all supported runtime type names."""
        with pytest.raises(ValueError) as exc_info:
            get_runtime_provider(runtime_type, config)

        error_message = str(exc_info.value)
        # All registered types should appear in the error message
        for registered_type in RUNTIME_PROVIDER_REGISTRY.keys():
            assert registered_type in error_message, (
                f"Error message should contain '{registered_type}', "
                f"got: {error_message}"
            )

    @given(runtime_type=unregistered_type_strategy, config=config_strategy)
    @settings(max_examples=100)
    def test_unregistered_type_error_contains_requested_type(self, runtime_type, config):
        """ValueError message contains the requested runtime type."""
        with pytest.raises(ValueError) as exc_info:
            get_runtime_provider(runtime_type, config)

        error_message = str(exc_info.value)
        assert runtime_type in error_message, (
            f"Error message should contain the requested type '{runtime_type}', "
            f"got: {error_message}"
        )
