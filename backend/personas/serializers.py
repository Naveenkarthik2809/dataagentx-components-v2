from rest_framework import serializers

from personas.models import Persona


class PersonaSerializer(serializers.ModelSerializer):
    """Full CRUD serializer for Persona with temperature/max_tokens validation."""

    class Meta:
        model = Persona
        fields = [
            "id",
            "slug",
            "name",
            "description",
            "system_prompt",
            "model",
            "temperature",
            "max_tokens",
            "tags",
            "created_by",
            "workspace_id",
            "is_system",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]
        extra_kwargs = {
            "slug": {"help_text": "URL-friendly identifier for the persona."},
            "name": {"help_text": "Display name of the persona."},
            "description": {"help_text": "Optional description of the persona's purpose."},
            "system_prompt": {"help_text": "System prompt sent to the LLM."},
            "model": {"help_text": "LLM model identifier, e.g. 'gpt-4o'."},
            "temperature": {"help_text": "Sampling temperature (0.0 to 2.0)."},
            "max_tokens": {"help_text": "Maximum tokens in the LLM response (>= 1)."},
            "tags": {"help_text": "JSON array of tags for categorisation."},
            "created_by": {"help_text": "UUID of the user who created this persona."},
            "workspace_id": {"help_text": "UUID of the owning workspace (nullable)."},
            "is_system": {"help_text": "Whether this is a protected system persona."},
            "is_active": {"help_text": "Whether the persona is active."},
        }

    def validate_temperature(self, value):
        if value < 0.0 or value > 2.0:
            raise serializers.ValidationError(
                "Temperature must be between 0.0 and 2.0."
            )
        return value

    def validate_max_tokens(self, value):
        if value < 1:
            raise serializers.ValidationError("max_tokens must be >= 1.")
        return value
