from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from core.api.response import ResponseEnvelope
from personas.cache import PersonaCache
from personas.models import Persona
from personas.serializers import PersonaSerializer


class PersonaListCreateView(APIView):
    """List all personas (from cache) or create a new one."""

    permission_classes = [AllowAny]

    def get(self, request):
        """Return all personas from the in-memory cache."""
        personas = PersonaCache.get_all()
        serializer = PersonaSerializer(personas, many=True)
        body, status_code = ResponseEnvelope.success(data=serializer.data)
        return Response(body, status=status_code)

    def post(self, request):
        """Create a new persona, invalidate cache, return 201."""
        serializer = PersonaSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        PersonaCache.invalidate()
        body, status_code = ResponseEnvelope.success(
            data=serializer.data,
            message="Persona created",
            status_code=status.HTTP_201_CREATED,
        )
        return Response(body, status=status_code)


class PersonaDetailView(APIView):
    """Retrieve, update, or delete a single persona."""

    permission_classes = [AllowAny]

    def get(self, request, persona_id):
        """Return persona details from cache, 404 if not found."""
        persona = PersonaCache.get(persona_id)
        if not persona:
            body, status_code = ResponseEnvelope.error(
                message=f"Persona {persona_id} not found",
                status_code=status.HTTP_404_NOT_FOUND,
            )
            return Response(body, status=status_code)

        serializer = PersonaSerializer(persona)
        body, status_code = ResponseEnvelope.success(data=serializer.data)
        return Response(body, status=status_code)

    def put(self, request, persona_id):
        """Update persona from DB, invalidate cache, return updated resource."""
        try:
            persona = Persona.objects.get(id=persona_id)
        except Persona.DoesNotExist:
            body, status_code = ResponseEnvelope.error(
                message=f"Persona {persona_id} not found",
                status_code=status.HTTP_404_NOT_FOUND,
            )
            return Response(body, status=status_code)

        serializer = PersonaSerializer(persona, data=request.data, partial=False)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        PersonaCache.invalidate()
        body, status_code = ResponseEnvelope.success(
            data=serializer.data,
            message="Persona updated",
        )
        return Response(body, status=status_code)

    def delete(self, request, persona_id):
        """Delete persona (403 if system), invalidate cache, return 204."""
        try:
            persona = Persona.objects.get(id=persona_id)
        except Persona.DoesNotExist:
            body, status_code = ResponseEnvelope.error(
                message=f"Persona {persona_id} not found",
                status_code=status.HTTP_404_NOT_FOUND,
            )
            return Response(body, status=status_code)

        if persona.is_system:
            body, status_code = ResponseEnvelope.error(
                message="System personas cannot be deleted",
                status_code=status.HTTP_403_FORBIDDEN,
            )
            return Response(body, status=status_code)

        persona.delete()
        PersonaCache.invalidate()
        return Response(status=status.HTTP_204_NO_CONTENT)
