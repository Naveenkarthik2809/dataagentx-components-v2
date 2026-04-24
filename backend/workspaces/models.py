# workspaces/models.py
import uuid
from django.db import models


class Workspace(models.Model):
    """Multi-tenant workspace isolation boundary."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=255)
    slug = models.SlugField(unique=True)
    owner_id = models.UUIDField()
    settings = models.JSONField(default=dict, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "workspaces"

    def __str__(self):
        return self.name


ROLE_CHOICES = [
    ("admin", "Admin"),
    ("editor", "Editor"),
    ("viewer", "Viewer"),
]


class WorkspaceMember(models.Model):
    """Membership linking a user to a workspace with a role."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(
        Workspace, on_delete=models.CASCADE, related_name="members"
    )
    user_id = models.UUIDField()
    role = models.CharField(max_length=20, choices=ROLE_CHOICES)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "workspace_members"
        unique_together = ["workspace", "user_id"]

    def __str__(self):
        return f"{self.user_id} → {self.workspace.name} ({self.role})"


class WorkspaceConnector(models.Model):
    id             = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace_id   = models.UUIDField(null=False, blank=False)
    connector_id   = models.CharField(max_length=255, null=True, blank=True)
    data_source_id = models.CharField(max_length=255, null=True, blank=True)
    name           = models.CharField(max_length=255)
    display_name   = models.CharField(max_length=255, null=True, blank=True)
    api_type       = models.CharField(max_length=255)
    auth_type      = models.CharField(max_length=255)
    tenant_support = models.JSONField(null=True, blank=True)
    credentials    = models.JSONField(null=True, blank=True)
    account_info   = models.JSONField(null=True, blank=True)
    region         = models.CharField(max_length=255, null=True, blank=True)
    field_mapping  = models.JSONField(null=True, blank=True, help_text="Source-to-destination field mapping configuration.")
    created_at     = models.DateTimeField(auto_now_add=True)
    updated_at     = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "workspace_connectors"
        managed  = False
