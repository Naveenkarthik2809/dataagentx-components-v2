import uuid
from django.db import models


class ApiKey(models.Model):
    PROVIDER_CHOICES = [
        ("openai", "OpenAI"),
        ("gemini", "Gemini"),
        ("ollama", "Ollama"),
        ("localai", "LocalAI"),
    ]

    id                = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user_id           = models.UUIDField(null=False, blank=False)
    workspace_id      = models.UUIDField(null=True, blank=True)
    provider          = models.CharField(max_length=50, choices=PROVIDER_CHOICES)
    model             = models.CharField(max_length=255)
    label             = models.CharField(max_length=255)
    api_key_encrypted = models.TextField()   # Fernet-encrypted; never store plaintext
    is_active         = models.BooleanField(default=True)
    last_used_at      = models.DateTimeField(null=True, blank=True)
    created_at        = models.DateTimeField(auto_now_add=True)
    updated_at        = models.DateTimeField(auto_now=True)

    class Meta:
        db_table        = "user_api_keys"
        managed         = False
        unique_together = [("user_id", "workspace_id", "provider", "label")]
