# workspaces/serializers.py
from rest_framework import serializers
from workspaces.models import Workspace, WorkspaceMember, WorkspaceConnector


class WorkspaceSerializer(serializers.ModelSerializer):
    class Meta:
        model = Workspace
        fields = [
            "id",
            "name",
            "slug",
            "owner_id",
            "settings",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]


class WorkspaceMemberSerializer(serializers.ModelSerializer):
    class Meta:
        model = WorkspaceMember
        fields = [
            "id",
            "workspace",
            "user_id",
            "role",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]


class WorkspaceConnectorSerializer(serializers.ModelSerializer):
    """Serializer for WorkspaceConnector with nested JSON fields."""

    class Meta:
        model = WorkspaceConnector
        fields = [
            "id",
            "workspace_id",
            "connector_id",
            "data_source_id",
            "name",
            "display_name",
            "api_type",
            "auth_type",
            "tenant_support",
            "credentials",
            "account_info",
            "region",
            "field_mapping",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]
        extra_kwargs = {
            "workspace_id": {"help_text": "UUID of the owning workspace."},
            "connector_id": {"help_text": "External connector identifier."},
            "data_source_id": {"help_text": "External data source identifier."},
            "name": {"help_text": "Internal name for this connector instance."},
            "display_name": {"help_text": "Human-readable display name."},
            "api_type": {"help_text": "API type (e.g. rest, graphql, jdbc)."},
            "auth_type": {"help_text": "Authentication method (e.g. oauth2, api_key, basic)."},
            "tenant_support": {"help_text": "JSON object describing multi-tenant configuration."},
            "credentials": {"help_text": "JSON object with encrypted connection credentials."},
            "account_info": {"help_text": "JSON object with account metadata."},
            "region": {"help_text": "Cloud region for the data source."},
            "field_mapping": {"help_text": "JSON object with source-to-destination field mapping configuration."},
        }
