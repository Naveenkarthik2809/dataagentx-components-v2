import uuid
from django.db import models


class Subscription(models.Model):
    STATUS_CHOICES = [
        ("active", "Active"),
        ("paused", "Paused"),
        ("inactive", "Inactive"),
    ]

    id                     = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace_connector_id = models.UUIDField(null=False, blank=False)
    status                 = models.CharField(max_length=20, choices=STATUS_CHOICES, default="inactive")
    last_event_at          = models.DateTimeField(null=True, blank=True)
    config                 = models.JSONField(default=dict, blank=True)
    created_at             = models.DateTimeField(auto_now_add=True)
    updated_at             = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "subscriptions"
        managed  = False
