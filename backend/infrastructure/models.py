import uuid
from django.db import models


class InstanceProvision(models.Model):
    STATUS_CHOICES = [
        ("pending",      "Pending"),
        ("provisioning", "Provisioning"),
        ("running",      "Running"),
        ("failed",       "Failed"),
        ("destroyed",    "Destroyed"),
    ]

    CLOUD_CHOICES = [
        ("digitalocean", "DigitalOcean"),
        ("aws",          "AWS"),
        ("gcp",          "GCP"),
    ]

    id                 = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace_id       = models.UUIDField(null=False, blank=False)
    user_id            = models.UUIDField(null=False, blank=False)
    cloud_provider     = models.CharField(max_length=50, choices=CLOUD_CHOICES, default="digitalocean")
    region             = models.CharField(max_length=100, default="blr1")
    instance_size      = models.CharField(max_length=100, default="s-2vcpu-4gb")
    cluster_name       = models.CharField(max_length=255)
    temporal_namespace = models.CharField(max_length=255)
    status             = models.CharField(max_length=50, choices=STATUS_CHOICES, default="pending")
    terraform_state    = models.JSONField(null=True, blank=True)
    droplet_id         = models.CharField(max_length=255, null=True, blank=True)
    droplet_ip         = models.CharField(max_length=100, null=True, blank=True)
    temporal_host      = models.CharField(max_length=255, null=True, blank=True)
    error_message      = models.TextField(null=True, blank=True)
    cost_per_hour      = models.DecimalField(max_digits=10, decimal_places=4, null=True, blank=True)
    created_at         = models.DateTimeField(auto_now_add=True)
    updated_at         = models.DateTimeField(auto_now=True)
    destroyed_at       = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "instance_provisions"
