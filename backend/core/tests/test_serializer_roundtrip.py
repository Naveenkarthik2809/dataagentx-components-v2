# Feature: django-migration, Property 13: Serializer Round-Trip
import uuid
from decimal import Decimal

import pytest
from hypothesis import given, settings as hypothesis_settings
from hypothesis import strategies as st

from api_keys.models import ApiKey
from api_keys.serializers import ApiKeyResponseSerializer
from personas.models import Persona
from personas.serializers import PersonaSerializer
from workspaces.models import WorkspaceConnector
from workspaces.serializers import WorkspaceConnectorSerializer
from subscriptions.models import Subscription
from subscriptions.serializers import SubscriptionSerializer
from infrastructure.models import InstanceProvision
from infrastructure.serializers import InstanceProvisionSerializer


# ---------------------------------------------------------------------------
# Custom Hypothesis strategies per model
# ---------------------------------------------------------------------------

def _uuid_str():
    """Generate a valid UUID string."""
    return st.uuids().map(str)


def _provider_strategy():
    return st.sampled_from([c[0] for c in ApiKey.PROVIDER_CHOICES])


def _api_key_strategy():
    """Strategy producing kwargs suitable for ApiKey construction."""
    return st.fixed_dictionaries({
        "id": st.uuids(),
        "user_id": st.uuids(),
        "workspace_id": st.uuids(),
        "provider": _provider_strategy(),
        "model": st.text(min_size=1, max_size=100, alphabet=st.characters(whitelist_categories=("L", "N", "P"))),
        "label": st.text(min_size=1, max_size=100, alphabet=st.characters(whitelist_categories=("L", "N", "P"))),
        "api_key_encrypted": st.text(min_size=1, max_size=200),
        "is_active": st.booleans(),
    })


def _persona_strategy():
    """Strategy producing kwargs suitable for Persona construction."""
    return st.fixed_dictionaries({
        "id": st.uuids(),
        "slug": st.from_regex(r"[a-z][a-z0-9\-]{0,49}", fullmatch=True),
        "name": st.text(min_size=1, max_size=100, alphabet=st.characters(whitelist_categories=("L", "N", "Zs"))),
        "description": st.text(max_size=200),
        "system_prompt": st.text(max_size=200),
        "model": st.text(min_size=1, max_size=100, alphabet=st.characters(whitelist_categories=("L", "N", "P"))),
        "temperature": st.floats(min_value=0.0, max_value=2.0, allow_nan=False, allow_infinity=False),
        "max_tokens": st.integers(min_value=1, max_value=100000),
        "tags": st.lists(st.text(min_size=1, max_size=20), max_size=5),
        "created_by": st.uuids(),
        "workspace_id": st.uuids(),
        "is_system": st.booleans(),
        "is_active": st.booleans(),
    })


def _workspace_connector_strategy():
    """Strategy producing kwargs suitable for WorkspaceConnector construction."""
    return st.fixed_dictionaries({
        "id": st.uuids(),
        "workspace_id": st.uuids(),
        "connector_id": st.text(min_size=1, max_size=100, alphabet=st.characters(whitelist_categories=("L", "N"))),
        "data_source_id": st.text(min_size=1, max_size=100, alphabet=st.characters(whitelist_categories=("L", "N"))),
        "name": st.text(min_size=1, max_size=100, alphabet=st.characters(whitelist_categories=("L", "N", "Zs"))),
        "display_name": st.text(min_size=1, max_size=100, alphabet=st.characters(whitelist_categories=("L", "N", "Zs"))),
        "api_type": st.sampled_from(["rest", "graphql", "jdbc", "grpc"]),
        "auth_type": st.sampled_from(["oauth2", "api_key", "basic", "none"]),
        "tenant_support": st.just({"enabled": True}),
        "credentials": st.just({"token": "abc"}),
        "account_info": st.just({"name": "test"}),
        "region": st.sampled_from(["us-east-1", "eu-west-1", "ap-south-1"]),
        "field_mapping": st.just({"source": "dest"}),
    })


def _subscription_strategy():
    """Strategy producing kwargs suitable for Subscription construction."""
    return st.fixed_dictionaries({
        "id": st.uuids(),
        "workspace_connector_id": st.uuids(),
        "status": st.sampled_from([c[0] for c in Subscription.STATUS_CHOICES]),
        "config": st.just({"topic": "cdc-events"}),
    })


def _instance_provision_strategy():
    """Strategy producing kwargs suitable for InstanceProvision construction."""
    return st.fixed_dictionaries({
        "id": st.uuids(),
        "workspace_id": st.uuids(),
        "user_id": st.uuids(),
        "cloud_provider": st.sampled_from([c[0] for c in InstanceProvision.CLOUD_CHOICES]),
        "region": st.sampled_from(["blr1", "nyc1", "sfo1", "lon1"]),
        "instance_size": st.sampled_from(["s-1vcpu-1gb", "s-2vcpu-4gb", "s-4vcpu-8gb"]),
        "cluster_name": st.text(min_size=1, max_size=100, alphabet=st.characters(whitelist_categories=("L", "N", "Pd"))),
        "temporal_namespace": st.text(min_size=1, max_size=100, alphabet=st.characters(whitelist_categories=("L", "N", "Pd"))),
        "terraform_state": st.just({"version": 4}),
        "droplet_id": st.text(min_size=1, max_size=50, alphabet=st.characters(whitelist_categories=("N",))),
        "droplet_ip": st.from_regex(r"\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}", fullmatch=True),
        "temporal_host": st.text(min_size=1, max_size=100, alphabet=st.characters(whitelist_categories=("L", "N", "P"))),
        "error_message": st.text(max_size=200),
        "cost_per_hour": st.decimals(min_value=Decimal("0.0001"), max_value=Decimal("99.9999"), places=4, allow_nan=False, allow_infinity=False),
    })


# ---------------------------------------------------------------------------
# Property 13 tests
# ---------------------------------------------------------------------------

class TestSerializerRoundTrip:
    """**Validates: Requirements 21.4**

    Property 13: For any valid model instance, serializing with its DRF
    serializer and then validating the serialized data with the same
    serializer produces validated data equivalent to the original instance's
    field values (excluding read-only and auto-generated fields).
    """

    @given(data=_persona_strategy())
    @hypothesis_settings(max_examples=100)
    def test_persona_serializer_round_trip(self, data):
        """Persona: serialize → validate → equivalent writable fields."""
        instance = Persona(**data)
        serialized = PersonaSerializer(instance).data

        # Feed serialized output back into the serializer for validation
        roundtrip = PersonaSerializer(data=serialized)
        assert roundtrip.is_valid(), roundtrip.errors

        validated = roundtrip.validated_data
        # Compare writable fields (exclude read-only: id, created_at, updated_at)
        for field in ["slug", "name", "description", "system_prompt", "model",
                       "max_tokens", "tags", "is_system", "is_active"]:
            assert validated[field] == getattr(instance, field), (
                f"Persona field '{field}' mismatch: {validated[field]} != {getattr(instance, field)}"
            )
        # Temperature needs approximate comparison due to float serialization
        assert abs(validated["temperature"] - instance.temperature) < 1e-6

    @given(data=_workspace_connector_strategy())
    @hypothesis_settings(max_examples=100)
    def test_workspace_connector_serializer_round_trip(self, data):
        """WorkspaceConnector: serialize → validate → equivalent writable fields."""
        instance = WorkspaceConnector(**data)
        serialized = WorkspaceConnectorSerializer(instance).data

        roundtrip = WorkspaceConnectorSerializer(data=serialized)
        assert roundtrip.is_valid(), roundtrip.errors

        validated = roundtrip.validated_data
        for field in ["workspace_id", "connector_id", "data_source_id", "name",
                       "display_name", "api_type", "auth_type", "tenant_support",
                       "credentials", "account_info", "region", "field_mapping"]:
            expected = getattr(instance, field)
            actual = validated[field]
            # UUIDs may come back as UUID objects vs strings
            if isinstance(expected, uuid.UUID):
                actual = uuid.UUID(str(actual)) if not isinstance(actual, uuid.UUID) else actual
            assert actual == expected, (
                f"WorkspaceConnector field '{field}' mismatch: {actual} != {expected}"
            )

    @given(data=_subscription_strategy())
    @hypothesis_settings(max_examples=100)
    def test_subscription_serializer_round_trip(self, data):
        """Subscription: serialize → validate → equivalent writable fields."""
        instance = Subscription(**data)
        serialized = SubscriptionSerializer(instance).data

        roundtrip = SubscriptionSerializer(data=serialized)
        assert roundtrip.is_valid(), roundtrip.errors

        validated = roundtrip.validated_data
        for field in ["workspace_connector_id", "status", "config"]:
            expected = getattr(instance, field)
            actual = validated[field]
            if isinstance(expected, uuid.UUID):
                actual = uuid.UUID(str(actual)) if not isinstance(actual, uuid.UUID) else actual
            assert actual == expected, (
                f"Subscription field '{field}' mismatch: {actual} != {expected}"
            )

    @given(data=_instance_provision_strategy())
    @hypothesis_settings(max_examples=100)
    def test_instance_provision_serializer_round_trip(self, data):
        """InstanceProvision: serialize → validate → equivalent writable fields."""
        instance = InstanceProvision(**data)
        serialized = InstanceProvisionSerializer(instance).data

        roundtrip = InstanceProvisionSerializer(data=serialized)
        assert roundtrip.is_valid(), roundtrip.errors

        validated = roundtrip.validated_data
        for field in ["workspace_id", "user_id", "cloud_provider", "region",
                       "instance_size", "cluster_name", "temporal_namespace",
                       "terraform_state", "droplet_id", "droplet_ip",
                       "temporal_host", "error_message", "cost_per_hour"]:
            expected = getattr(instance, field)
            actual = validated[field]
            if isinstance(expected, uuid.UUID):
                actual = uuid.UUID(str(actual)) if not isinstance(actual, uuid.UUID) else actual
            assert actual == expected, (
                f"InstanceProvision field '{field}' mismatch: {actual} != {expected}"
            )

    @given(data=_api_key_strategy())
    @hypothesis_settings(max_examples=100)
    def test_api_key_response_serializer_round_trip(self, data):
        """ApiKey: ApiKeyResponseSerializer serializes all metadata fields.

        ApiKeyResponseSerializer is read-only (all fields are read_only),
        so the round-trip validates that serialization produces the expected
        metadata fields without loss. ApiKeyCreateSerializer is input-only
        and accepts plaintext keys, so it is not suitable for a full
        serialize-then-validate round-trip.
        """
        instance = ApiKey(**data)
        serialized = ApiKeyResponseSerializer(instance).data

        # Verify key metadata fields are present and match
        assert serialized["provider"] == instance.provider
        assert serialized["model"] == instance.model
        assert serialized["label"] == instance.label
        assert serialized["is_active"] == instance.is_active
        assert str(serialized["id"]) == str(instance.id)
        assert str(serialized["user_id"]) == str(instance.user_id)
        assert str(serialized["workspace_id"]) == str(instance.workspace_id)
        # masked_key should be present (masking tested by Property 2)
        assert "masked_key" in serialized
