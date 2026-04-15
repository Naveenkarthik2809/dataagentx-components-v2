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
