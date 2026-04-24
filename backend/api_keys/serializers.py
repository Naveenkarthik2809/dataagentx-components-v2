from rest_framework import serializers

from api_keys.models import ApiKey


class ApiKeyCreateSerializer(serializers.Serializer):
    """Accepts a plaintext API key for encrypted storage."""

    provider = serializers.ChoiceField(
        choices=ApiKey.PROVIDER_CHOICES,
        help_text="LLM provider name (openai, gemini, ollama, localai).",
    )
    model = serializers.CharField(
        max_length=255,
        help_text="Model identifier, e.g. 'gpt-4o'.",
    )
    label = serializers.CharField(
        max_length=255,
        help_text="Human-readable label for this key.",
    )
    api_key = serializers.CharField(
        write_only=True,
        help_text="Plaintext API key. Will be Fernet-encrypted before storage.",
    )


class ApiKeyResponseSerializer(serializers.ModelSerializer):
    """Returns API key metadata with the key value masked."""

    masked_key = serializers.SerializerMethodField(
        help_text="Masked API key showing only the last 4 characters.",
    )

    class Meta:
        model = ApiKey
        fields = [
            "id",
            "user_id",
            "workspace_id",
            "provider",
            "model",
            "label",
            "masked_key",
            "is_active",
            "last_used_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_masked_key(self, obj: ApiKey) -> str:
        """Mask the encrypted key to show only the last 4 characters."""
        try:
            from api_keys.encryption import FernetEncryption

            plaintext = FernetEncryption.decrypt(obj.api_key_encrypted)
        except Exception:
            return "****"

        if len(plaintext) >= 4:
            return "*" * (len(plaintext) - 4) + plaintext[-4:]
        return "*" * len(plaintext)
