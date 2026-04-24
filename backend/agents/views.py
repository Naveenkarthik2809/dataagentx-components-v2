"""Agent execution SSE view for streaming LLM responses."""

import json
import logging

from django.http import StreamingHttpResponse
from rest_framework.permissions import AllowAny
from rest_framework.views import APIView

from agents.llm_client import LLMClient, LLMClientError, MissingApiKeyError, InvalidApiKeyError
from personas.cache import PersonaCache

logger = logging.getLogger(__name__)


class AgentRunView(APIView):
    """POST /agents/run — stream LLM tokens as SSE events."""

    permission_classes = [AllowAny]

    def post(self, request):
        persona_id = request.data.get("persona_id")
        messages = request.data.get("messages", [])
        user_message = request.data.get("user_message", "")

        if not persona_id:
            return self._error_response("persona_id is required")

        # Resolve persona from cache
        persona = PersonaCache.get(persona_id)
        if persona is None:
            return self._error_response(f"Persona '{persona_id}' not found", status=404)

        # Derive workspace_id from persona or request header
        workspace_id = persona.workspace_id or request.headers.get("X-Workspace-Id")
        if not workspace_id:
            return self._error_response("workspace_id could not be resolved")

        # Build conversation messages
        conversation = []
        if persona.system_prompt:
            conversation.append({"role": "system", "content": persona.system_prompt})
        conversation.extend(messages)
        if user_message:
            conversation.append({"role": "user", "content": user_message})

        # Determine provider — map persona model prefix or use provider from API key lookup
        provider = self._resolve_provider(persona.model)

        response = StreamingHttpResponse(
            self._event_generator(
                provider=provider,
                workspace_id=workspace_id,
                messages=conversation,
                model=persona.model,
                temperature=persona.temperature,
                max_tokens=persona.max_tokens,
            ),
            content_type="text/event-stream",
        )
        response["Cache-Control"] = "no-cache"
        response["X-Accel-Buffering"] = "no"
        return response

    # ── SSE generator ─────────────────────────────────────────────────

    def _event_generator(self, provider, workspace_id, messages, model, temperature, max_tokens):
        """Yield SSE-formatted events: token, done, or error."""
        client = LLMClient()
        try:
            for token in client.stream_completion(
                provider=provider,
                workspace_id=workspace_id,
                messages=messages,
                model=model,
                temperature=temperature,
                max_tokens=max_tokens,
            ):
                event = {
                    "type": "token",
                    "content": token,
                    "metadata": {"model": model, "provider": provider},
                }
                yield f"data: {json.dumps(event)}\n\n"

            # Stream complete
            yield f"data: {json.dumps({'type': 'done'})}\n\n"

        except (MissingApiKeyError, InvalidApiKeyError) as exc:
            logger.warning("Agent run key error: %s", exc)
            error_event = {
                "type": "error",
                "content": str(exc),
                "metadata": {"provider": provider},
            }
            yield f"data: {json.dumps(error_event)}\n\n"

        except LLMClientError as exc:
            logger.error("Agent run LLM error: %s", exc)
            error_event = {
                "type": "error",
                "content": str(exc),
                "metadata": {"provider": provider},
            }
            yield f"data: {json.dumps(error_event)}\n\n"

        except Exception as exc:
            logger.exception("Unexpected error during agent run")
            error_event = {
                "type": "error",
                "content": f"Internal error: {exc}",
            }
            yield f"data: {json.dumps(error_event)}\n\n"

    # ── Helpers ────────────────────────────────────────────────────────

    @staticmethod
    def _resolve_provider(model_name: str) -> str:
        """Infer LLM provider from model name prefix."""
        model_lower = model_name.lower()
        if model_lower.startswith("gpt") or model_lower.startswith("o1") or model_lower.startswith("o3"):
            return "openai"
        if model_lower.startswith("claude"):
            return "anthropic"
        if model_lower.startswith("gemini"):
            return "google"
        # Default to openai for unknown models
        return "openai"

    @staticmethod
    def _error_response(message: str, status: int = 400):
        """Return a non-streaming JSON error wrapped in the envelope."""
        from core.api.response import ResponseEnvelope

        envelope, status_code = ResponseEnvelope.error(message=message, status_code=status)
        from rest_framework.response import Response

        return Response(envelope, status=status_code)
