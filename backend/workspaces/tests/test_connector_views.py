# Feature: django-migration, Property 7: Workspace Connector CRUD Round-Trip
import uuid

import pytest
from hypothesis import given, settings as hypothesis_settings
from hypothesis import strategies as st
from rest_framework.test import APIClient


# Strategy for generating valid workspace connector payloads
connector_payload_strategy = st.fixed_dictionaries(
    {
        "name": st.text(
            alphabet=st.characters(whitelist_categories=("L", "N", "Zs")),
            min_size=1,
            max_size=100,
        ),
        "api_type": st.sampled_from(["rest", "graphql", "jdbc", "odbc"]),
        "auth_type": st.sampled_from(["oauth2", "api_key", "basic", "none"]),
    },
    optional={
        "connector_id": st.text(min_size=1, max_size=100),
        "data_source_id": st.text(min_size=1, max_size=100),
        "display_name": st.text(min_size=1, max_size=100),
        "region": st.sampled_from(["us-east-1", "eu-west-1", "ap-south-1"]),
        "tenant_support": st.fixed_dictionaries(
            {"enabled": st.booleans(), "mode": st.sampled_from(["single", "multi"])}
        ),
        "credentials": st.fixed_dictionaries(
            {"token": st.text(min_size=1, max_size=50)}
        ),
        "account_info": st.fixed_dictionaries(
            {"account_name": st.text(min_size=1, max_size=50)}
        ),
    },
)

# Fields that the server generates and should be excluded from comparison
SERVER_GENERATED_FIELDS = {"id", "created_at", "updated_at", "workspace_id"}


@pytest.mark.django_db(transaction=True)
class TestWorkspaceConnectorCRUDRoundTrip:
    """**Validates: Requirements 5.1, 5.3**"""

    @given(payload=connector_payload_strategy)
    @hypothesis_settings(max_examples=100)
    def test_post_then_get_produces_matching_fields(self, payload):
        """Property 7: For any valid connector config, POST then GET produces
        matching fields (excluding server-generated fields)."""
        client = APIClient()
        workspace_id = uuid.uuid4()

        # POST — create the connector
        create_url = f"/api/v1/workspaces/{workspace_id}/connectors"
        post_response = client.post(create_url, data=payload, format="json")
        assert post_response.status_code == 201, post_response.data

        created_data = post_response.data["data"]
        connector_id = created_data["id"]

        # GET — read it back
        detail_url = f"/api/v1/workspaces/{workspace_id}/connectors/{connector_id}"
        get_response = client.get(detail_url)
        assert get_response.status_code == 200, get_response.data

        retrieved_data = get_response.data["data"]

        # Compare all user-supplied fields (exclude server-generated ones)
        for key, value in payload.items():
            assert retrieved_data[key] == value, (
                f"Mismatch on field '{key}': sent {value!r}, got {retrieved_data[key]!r}"
            )
