import uuid
from django.db import models


class Persona(models.Model):
    id            = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    slug          = models.CharField(max_length=255)
    name          = models.CharField(max_length=255)
    description   = models.TextField(null=True, blank=True)
    system_prompt = models.TextField(null=True, blank=True)
    model         = models.CharField(max_length=255)
    temperature   = models.FloatField(default=0.7)    # ge=0.0, le=2.0
    max_tokens    = models.IntegerField(default=1024)  # ge=1
    tags          = models.JSONField(default=list)
    created_by    = models.UUIDField(null=False, blank=False)
    workspace_id  = models.UUIDField(null=True, blank=True)
    is_system     = models.BooleanField(default=False)
    is_active     = models.BooleanField(default=True)
    created_at    = models.DateTimeField(auto_now_add=True)
    updated_at    = models.DateTimeField(auto_now=True)

    class Meta:
        db_table        = "agent_personas"
        managed         = False
        unique_together = [("slug", "workspace_id")]
