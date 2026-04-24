# Feature: django-migration, Property 14: Validation Errors Produce Envelope-Wrapped 400
import uuid

import pytest
from hypothesis import given, assume, settings as hypothesis_settings
from hypothesis import strategies as st
from rest_framework.test import APIRequestFactory

from personas.serializers import PersonaSerializer
from workspaces.serializers import WorkspaceConnectorSerializer
from subscriptions.serializers import SubscriptionSerializer
from infrastructure.serializers import InstanceProvisionSerializer
from api_keys.serializers import ApiKeyCreateSerializer


# ---------------------------------------------------------------------------
# Custom strategies generating invalid payloads per serializer
# ---------------------------------------------------------------------------

def _invalid_persona_payloads():
    """Generate payloads that violate at least one Persona validation rule.

    Invalid conditions:
    - temperature out of [0.0, 2.0]
    - max_tokens < 1
    - missing required fields (name, slug, model, created_by)
    """
    return st.one_of(
        # temperature too high
        st.fixed_dictionaries({
            "slug": st.just("valid-slug"),
            "name": st.just("Valid Name"),
            "model": st.just("gpt-4o"),
            "created_by": st.uuids().map(str),
            "temperature": st.floats(min_value=2.01, max_value=100.0, allow_nan=False, allow_infinity=False),
            "max_tokens": st.just(1024),
        }),
        # temperature too low
        st.fixed_dictionaries({
            "slug": st.just("valid-slug"),
            "name": st.just("Valid Name"),
            "model": st.just("gpt-4o"),
            "created_by": st.uuids().map(str),
            "temperature": st.floats(min_value=-100.0, max_value=-0.01, allow_nan=False, allow_infinity=False),
            "max_tokens": st.just(1024),
        }),
        # max_tokens < 1
        st.fixed_dictionaries({
            "slug": st.just("valid-slug"),
            "name": st.just("Valid Name"),
            "model": st.just("gpt-4o"),
            "created_by": st.uuids().map(str),
            "temperature": st.just(0.7),
            "max_tokens": st.integers(min_value=-1000, max_value=0),
        }),
        # missing required field 'name'
        st.fixed_dictionaries({
            "slug": st.just("valid-slug"),
            "model": st.just("gpt-4o"),
            "created_by": st.uuids().map(str),
            "temperature": st.just(0.7),
            "max_tokens": st.just(1024),
        }),
    )


def _invalid_workspace_connector_payloads():
    """Generate payloads that violate WorkspaceConnector validation rules.

    Invalid conditions:
    - missing required fields (workspace_id, name, api_type, auth_type)
    - workspace_id not a valid UUID
    """
    return st.one_of(
        # missing required 'name'
        st.fixed_dictionaries({
            "workspace_id": st.uuids().map(str),
            "api_type": st.just("rest"),
            "auth_type": st.just("oauth2"),
        }),
        # missing required 'workspace_id'
        st.fixed_dictionaries({
            "name": st.just("my-connector"),
            "api_type": st.just("rest"),
            "auth_type": st.just("oauth2"),
        }),
        # invalid workspace_id (not a UUID)
        st.fixed_dictionaries({
            "workspace_id": st.just("not-a-uuid"),
            "name": st.just("my-connector"),
            "api_type": st.just("rest"),
            "auth_type": st.just("oauth2"),
        }),
    )


def _invalid_subscription_payloads():
    """Generate payloads that violate Subscription validation rules.

    Invalid conditions:
    - invalid status value
    - missing required workspace_connector_id
    - workspace_connector_id not a valid UUID
    """
    return st.one_of(
        # invalid status
        st.fixed_dictionaries({
            "workspace_connector_id": st.uuids().map(str),
            "status": st.text(min_size=1, max_size=10, alphabet=st.characters(whitelist_categories=("L",))).filter(
                lambda s: s not in ("active", "paused", "inactive")
            ),
        }),
        # missing workspace_connector_id
        st.fixed_dictionaries({
            "status": st.just("active"),
        }),
        # invalid workspace_connector_id
        st.fixed_dictionaries({
            "workspace_connector_id": st.just("not-a-uuid"),
            "status": st.just("active"),
        }),
    )


def _invalid_instance_provision_payloads():
    """Generate payloads that violate InstanceProvision validation rules.

    Invalid conditions:
    - invalid cloud_provider
    - missing required fields (workspace_id, user_id, cluster_name, temporal_namespace)
    - cost_per_hour out of range
    """
    return st.one_of(
        # invalid cloud_provider
        st.fixed_dictionaries({
            "workspace_id": st.uuids().map(str),
            "user_id": st.uuids().map(str),
            "cloud_provider": st.just("azure"),  # not in CLOUD_CHOICES
            "cluster_name": st.just("my-cluster"),
            "temporal_namespace": st.just("my-ns"),
        }),
        # missing required cluster_name
        st.fixed_dictionaries({
            "workspace_id": st.uuids().map(str),
            "user_id": st.uuids().map(str),
            "cloud_provider": st.just("digitalocean"),
            "temporal_namespace": st.just("my-ns"),
        }),
        # missing required workspace_id
        st.fixed_dictionaries({
            "user_id": st.uuids().map(str),
            "cloud_provider": st.just("digitalocean"),
            "cluster_name": st.just("my-cluster"),
            "temporal_namespace": st.just("my-ns"),
        }),
    )


def _invalid_api_key_create_payloads():
    """Generate payloads that violate ApiKeyCreateSerializer validation rules.

    Invalid conditions:
    - invalid provider
    - missing required fields (provider, model, label, api_key)
    """
    return st.one_of(
        # invalid provider
        st.fixed_dictionaries({
            "provider": st.text(min_size=1, max_size=20, alphabet=st.characters(whitelist_categories=("L",))).filter(
                lambda s: s not in ("openai", "gemini", "ollama", "localai")
            ),
            "model": st.just("gpt-4o"),
            "label": st.just("my-key"),
            "api_key": st.just("sk-test-key-12345"),
        }),
        # missing required 'api_key'
        st.fixed_dictionaries({
            "provider": st.just("openai"),
            "model": st.just("gpt-4o"),
            "label": st.just("my-key"),
        }),
        # missing required 'provider'
        st.fixed_dictionaries({
            "model": st.just("gpt-4o"),
            "label": st.just("my-key"),
            "api_key": st.just("sk-test-key-12345"),
        }),
    )


# ---------------------------------------------------------------------------
# Property 14 tests
# ---------------------------------------------------------------------------

class TestValidationErrorsProduceEnvelopeWrapped400:
    """**Validates: Requirements 23.1**

    Property 14: For any DRF serializer and any request payload that violates
    at least one field validation rule, the serializer SHALL reject the data
    (is_valid() returns False) and the errors dict SHALL contain field-level
    error details identifying the invalid fields.

    The envelope wrapping (success=false, HTTP 400) is handled by the
    custom_exception_handler + EnvelopeRenderer at the view layer. This test
    validates the serializer-level contract that invalid payloads are rejected
    with field-level errors, which is the prerequisite for the 400 envelope.
    """

    @given(payload=_invalid_persona_payloads())
    @hypothesis_settings(max_examples=100)
    def test_persona_invalid_payloads_rejected(self, payload):
        """PersonaSerializer rejects invalid payloads with field-level errors."""
        serializer = PersonaSerializer(data=payload)
        assert not serializer.is_valid(), (
            f"PersonaSerializer should reject invalid payload but accepted: {payload}"
        )
        # Errors must contain at least one field-level error
        assert len(serializer.errors) > 0
        # Each error key should be a field name (string)
        for field_name in serializer.errors:
            assert isinstance(field_name, str)
            assert len(serializer.errors[field_name]) > 0

    @given(payload=_invalid_workspace_connector_payloads())
    @hypothesis_settings(max_examples=100)
    def test_workspace_connector_invalid_payloads_rejected(self, payload):
        """WorkspaceConnectorSerializer rejects invalid payloads with field-level errors."""
        serializer = WorkspaceConnectorSerializer(data=payload)
        assert not serializer.is_valid(), (
            f"WorkspaceConnectorSerializer should reject invalid payload but accepted: {payload}"
        )
        assert len(serializer.errors) > 0
        for field_name in serializer.errors:
            assert isinstance(field_name, str)
            assert len(serializer.errors[field_name]) > 0

    @given(payload=_invalid_subscription_payloads())
    @hypothesis_settings(max_examples=100)
    def test_subscription_invalid_payloads_rejected(self, payload):
        """SubscriptionSerializer rejects invalid payloads with field-level errors."""
        serializer = SubscriptionSerializer(data=payload)
        assert not serializer.is_valid(), (
            f"SubscriptionSerializer should reject invalid payload but accepted: {payload}"
        )
        assert len(serializer.errors) > 0
        for field_name in serializer.errors:
            assert isinstance(field_name, str)
            assert len(serializer.errors[field_name]) > 0

    @given(payload=_invalid_instance_provision_payloads())
    @hypothesis_settings(max_examples=100)
    def test_instance_provision_invalid_payloads_rejected(self, payload):
        """InstanceProvisionSerializer rejects invalid payloads with field-level errors."""
        serializer = InstanceProvisionSerializer(data=payload)
        assert not serializer.is_valid(), (
            f"InstanceProvisionSerializer should reject invalid payload but accepted: {payload}"
        )
        assert len(serializer.errors) > 0
        for field_name in serializer.errors:
            assert isinstance(field_name, str)
            assert len(serializer.errors[field_name]) > 0

    @given(payload=_invalid_api_key_create_payloads())
    @hypothesis_settings(max_examples=100)
    def test_api_key_create_invalid_payloads_rejected(self, payload):
        """ApiKeyCreateSerializer rejects invalid payloads with field-level errors."""
        serializer = ApiKeyCreateSerializer(data=payload)
        assert not serializer.is_valid(), (
            f"ApiKeyCreateSerializer should reject invalid payload but accepted: {payload}"
        )
        assert len(serializer.errors) > 0
        for field_name in serializer.errors:
            assert isinstance(field_name, str)
            assert len(serializer.errors[field_name]) > 0
