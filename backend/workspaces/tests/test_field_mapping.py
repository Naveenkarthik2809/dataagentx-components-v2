# Feature: django-migration, Property 8: Field Mapping CRUD Round-Trip
import uuid

import pytest
from hypothesis import given, settings as hypothesis_settings
from hypothesis import strategies as st
from rest_framework.test import APIClient

from workspaces.models import WorkspaceConnector


# Strategy for generating valid field mapping configurations
field_mapping_entry = st.fixed_dictionaries(
    {
        "source_field": st.text(
            alphabet=st.characters(whitelist_categories=("L", "N")),
            min_size=1,
            max_size=50,
        ),
        "destination_field": st.text(
            alphabet=st.characters(whitelist_categories=("L", "N")),
            min_size=1,
            max_size=50,
        ),
    },
    optional={
        "transform": st.sampled_from(["uppercase", "lowercase", "trim", "none"]),
    },
)

field_mapping_strategy = st.fixed_dictionaries(
    {
        "mappings": st.lists(field_mapping_entry, min_size=1, max_size=10),
    },
    optional={
        "version": st.integers(min_value=1, max_value=100),
        "auto_map": st.booleans(),
    },
)


@pytest.mark.django_db(transaction=True)
class TestFieldMappingCRUDRoundTrip:
    """**Validates: Requirements 6.1, 6.2**"""

    @given(mapping_payload=field_mapping_strategy)
    @hypothesis_settings(max_examples=100)
    def test_post_then_get_produces_matching_mapping(self, mapping_payload):
        """Property 8: For any valid field mapping config, POST then GET
        produces matching mapping fields."""
        client = APIClient()
        workspace_id = uuid.uuid4()

        # Create a connector to attach the field mapping to
        connector = WorkspaceConnector.objects.create(
            workspace_id=workspace_id,
            name="test-connector",
            api_type="rest",
            auth_type="api_key",
        )

        base_url = (
            f"/api/v1/workspaces/{workspace_id}"
            f"/connectors/{connector.id}/field-mapping"
        )

        # POST — create the field mapping
        post_response = client.post(base_url, data=mapping_payload, format="json")
        assert post_response.status_code == 201, post_response.data

        # GET — read it back
        get_response = client.get(base_url)
        assert get_response.status_code == 200, get_response.data

        retrieved_mapping = get_response.data["data"]

        # The retrieved mapping must match the posted payload exactly
        assert retrieved_mapping == mapping_payload, (
            f"Mismatch: sent {mapping_payload!r}, got {retrieved_mapping!r}"
        )
