from rest_framework import serializers

from infrastructure.models import InstanceProvision


class InstanceProvisionSerializer(serializers.ModelSerializer):
    """Serializer for creating and reading InstanceProvision records."""

    class Meta:
        model = InstanceProvision
        fields = [
            "id",
            "workspace_id",
            "user_id",
            "cloud_provider",
            "region",
            "instance_size",
            "cluster_name",
            "temporal_namespace",
            "status",
            "terraform_state",
            "droplet_id",
            "droplet_ip",
            "temporal_host",
            "error_message",
            "cost_per_hour",
            "created_at",
            "updated_at",
            "destroyed_at",
        ]
        read_only_fields = ["id", "status", "created_at", "updated_at", "destroyed_at"]
        extra_kwargs = {
            "workspace_id": {"help_text": "UUID of the owning workspace."},
            "user_id": {"help_text": "UUID of the requesting user."},
            "cloud_provider": {"help_text": "Cloud provider (digitalocean, aws, gcp)."},
            "region": {"help_text": "Cloud region for provisioning."},
            "instance_size": {"help_text": "Instance size slug, e.g. 's-2vcpu-4gb'."},
            "cluster_name": {"help_text": "Name of the provisioned cluster."},
            "temporal_namespace": {"help_text": "Temporal namespace for the cluster."},
            "terraform_state": {"help_text": "JSON summary of Terraform state."},
            "droplet_id": {"help_text": "Cloud provider instance identifier."},
            "droplet_ip": {"help_text": "Public IP address of the instance."},
            "temporal_host": {"help_text": "Temporal server host address."},
            "error_message": {"help_text": "Error details if provisioning failed."},
            "cost_per_hour": {"help_text": "Estimated hourly cost in USD."},
        }


class InstanceProvisionStatusSerializer(serializers.Serializer):
    """Lightweight status view for an InstanceProvision."""

    id = serializers.UUIDField(
        help_text="Provision record identifier.",
    )
    status = serializers.ChoiceField(
        choices=InstanceProvision.STATUS_CHOICES,
        help_text="Current provisioning status.",
    )
    droplet_ip = serializers.CharField(
        allow_null=True,
        allow_blank=True,
        help_text="Public IP address of the instance.",
    )
    temporal_host = serializers.CharField(
        allow_null=True,
        allow_blank=True,
        help_text="Temporal server host address.",
    )
    error_message = serializers.CharField(
        allow_null=True,
        allow_blank=True,
        help_text="Error details if provisioning failed.",
    )
