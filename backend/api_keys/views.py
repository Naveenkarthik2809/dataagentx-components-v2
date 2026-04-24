from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from api_keys.encryption import FernetEncryption
from api_keys.models import ApiKey
from api_keys.serializers import ApiKeyCreateSerializer, ApiKeyResponseSerializer
from core.api.response import ResponseEnvelope


class ApiKeyListCreateView(APIView):
    """List all active API keys or create a new one."""

    permission_classes = [AllowAny]

    def get(self, request):
        """List all active API keys with masked values."""
        if hasattr(request, "user_context") and request.user_context:
            keys = ApiKey.objects.filter(
                user_id=request.user_context.get("user_id"),
                is_active=True,
            )
        else:
            keys = ApiKey.objects.filter(is_active=True)

        serializer = ApiKeyResponseSerializer(keys, many=True)
        body, status_code = ResponseEnvelope.success(data=serializer.data)
        return Response(body, status=status_code)

    def post(self, request):
        """Create a new API key with Fernet encryption."""
        serializer = ApiKeyCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        validated = serializer.validated_data
        encrypted_key = FernetEncryption.encrypt(validated["api_key"])

        # Resolve user_id from auth context or fall back to request data
        user_id = None
        if hasattr(request, "user_context") and request.user_context:
            user_id = request.user_context.get("user_id")
        if not user_id:
            user_id = request.data.get("user_id")

        workspace_id = None
        if hasattr(request, "user_context") and request.user_context:
            workspace_id = request.user_context.get("workspace_id")
        if not workspace_id:
            workspace_id = request.data.get("workspace_id")

        api_key = ApiKey.objects.create(
            user_id=user_id,
            workspace_id=workspace_id,
            provider=validated["provider"],
            model=validated["model"],
            label=validated["label"],
            api_key_encrypted=encrypted_key,
        )

        response_serializer = ApiKeyResponseSerializer(api_key)
        body, status_code = ResponseEnvelope.success(
            data=response_serializer.data,
            message="API key created",
            status_code=status.HTTP_201_CREATED,
        )
        return Response(body, status=status_code)


class ApiKeyDetailView(APIView):
    """Retrieve or deactivate a single API key."""

    permission_classes = [AllowAny]

    def _get_key(self, key_id):
        try:
            return ApiKey.objects.get(id=key_id, is_active=True)
        except ApiKey.DoesNotExist:
            return None

    def get(self, request, key_id):
        """Retrieve a single API key with masked value."""
        api_key = self._get_key(key_id)
        if not api_key:
            body, status_code = ResponseEnvelope.error(
                message=f"API key {key_id} not found",
                status_code=status.HTTP_404_NOT_FOUND,
            )
            return Response(body, status=status_code)

        serializer = ApiKeyResponseSerializer(api_key)
        body, status_code = ResponseEnvelope.success(data=serializer.data)
        return Response(body, status=status_code)

    def delete(self, request, key_id):
        """Deactivate an API key (soft delete)."""
        api_key = self._get_key(key_id)
        if not api_key:
            body, status_code = ResponseEnvelope.error(
                message=f"API key {key_id} not found",
                status_code=status.HTTP_404_NOT_FOUND,
            )
            return Response(body, status=status_code)

        api_key.is_active = False
        api_key.save(update_fields=["is_active"])
        return Response(status=status.HTTP_204_NO_CONTENT)
