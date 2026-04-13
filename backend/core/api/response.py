# core/api/response.py
from rest_framework.renderers import JSONRenderer


class ResponseEnvelope:
    """Utility for building standardized API responses."""

    @staticmethod
    def success(data=None, message="Success", metadata=None, status_code=200):
        return {
            "success": True,
            "data": data,
            "message": message,
            "metadata": metadata,
        }, status_code

    @staticmethod
    def error(message="Error", data=None, metadata=None, status_code=400):
        return {
            "success": False,
            "data": data,
            "message": message,
            "metadata": metadata,
        }, status_code


class EnvelopeRenderer(JSONRenderer):
    """
    DRF renderer that wraps all responses in the standardized envelope.
    Applied globally via REST_FRAMEWORK settings so no per-view boilerplate.
    """

    def render(self, data, accepted_media_type=None, renderer_context=None):
        response = renderer_context.get("response") if renderer_context else None

        # If data is already enveloped, pass through
        if isinstance(data, dict) and "success" in data:
            return super().render(data, accepted_media_type, renderer_context)

        # Wrap in envelope
        status_code = response.status_code if response else 200
        envelope = {
            "success": 200 <= status_code < 400,
            "data": data,
            "message": "Success" if 200 <= status_code < 400 else "Error",
            "metadata": None,
        }
        return super().render(envelope, accepted_media_type, renderer_context)
