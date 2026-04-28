import json
import logging
from uuid import UUID

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.response import error_response
from app.schemas.subscription import AgentRunRequest
from app.services.agents.llm_client import (
    InvalidApiKeyError,
    LLMClient,
    LLMClientError,
    MissingApiKeyError,
)
from app.services.personas.cache import PersonaCache

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/v1/agents", tags=["agents"])


def _resolve_provider(model_name: str) -> str:
    m = model_name.lower()
    if m.startswith("gpt") or m.startswith("o1") or m.startswith("o3"):
        return "openai"
    if m.startswith("claude"):
        return "anthropic"
    if m.startswith("gemini"):
        return "google"
    return "openai"


@router.post("/run")
def agent_run(body: AgentRunRequest, db: Session = Depends(get_db)):
    if not body.persona_id:
        return error_response(message="persona_id is required", status_code=400)

    try:
        persona_uuid = UUID(body.persona_id)
    except ValueError:
        return error_response(message="Invalid persona_id format", status_code=400)

    persona = PersonaCache.get(persona_uuid, db)
    if persona is None:
        return error_response(message=f"Persona '{body.persona_id}' not found", status_code=404)

    workspace_id = persona.workspace_id
    if not workspace_id:
        return error_response(message="workspace_id could not be resolved", status_code=400)

    conversation = []
    if persona.system_prompt:
        conversation.append({"role": "system", "content": persona.system_prompt})
    conversation.extend(body.messages)
    if body.user_message:
        conversation.append({"role": "user", "content": body.user_message})

    provider = _resolve_provider(persona.model)

    def event_generator():
        client = LLMClient()
        try:
            for token in client.stream_completion(
                db=db,
                provider=provider,
                workspace_id=workspace_id,
                messages=conversation,
                model=persona.model,
                temperature=persona.temperature,
                max_tokens=persona.max_tokens,
            ):
                event = {"type": "token", "content": token, "metadata": {"model": persona.model, "provider": provider}}
                yield f"data: {json.dumps(event)}\n\n"
            yield f"data: {json.dumps({'type': 'done'})}\n\n"
        except (MissingApiKeyError, InvalidApiKeyError) as exc:
            logger.warning("Agent run key error: %s", exc)
            yield f"data: {json.dumps({'type': 'error', 'content': str(exc), 'metadata': {'provider': provider}})}\n\n"
        except LLMClientError as exc:
            logger.error("Agent run LLM error: %s", exc)
            yield f"data: {json.dumps({'type': 'error', 'content': str(exc), 'metadata': {'provider': provider}})}\n\n"
        except Exception as exc:
            logger.exception("Unexpected error during agent run")
            yield f"data: {json.dumps({'type': 'error', 'content': f'Internal error: {exc}'})}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
