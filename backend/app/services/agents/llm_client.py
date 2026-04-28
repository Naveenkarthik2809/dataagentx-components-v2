import json
import logging
from uuid import UUID

import httpx
from sqlalchemy.orm import Session

from app.config.settings import settings
from app.models.api_key import ApiKey
from app.services.encryption import FernetEncryption

logger = logging.getLogger(__name__)


class LLMClientError(Exception):
    pass


class MissingApiKeyError(LLMClientError):
    pass


class InvalidApiKeyError(LLMClientError):
    pass


class ProviderError(LLMClientError):
    pass


class LLMClient:
    """Dispatches LLM requests to configured providers with synchronous streaming."""

    SUPPORTED_PROVIDERS = ("openai", "anthropic", "google")

    def stream_completion(
        self,
        db: Session,
        provider: str,
        workspace_id: UUID,
        messages: list[dict],
        model: str,
        temperature: float = 0.7,
        max_tokens: int = 1024,
    ):
        api_key = self._resolve_api_key(db, provider, workspace_id)
        base_url = settings.get_llm_base_url(provider)
        if not base_url:
            raise LLMClientError(f"No LLM configuration found for provider '{provider}'.")

        if provider == "openai":
            yield from self._stream_openai(base_url, api_key, messages, model, temperature, max_tokens)
        elif provider == "anthropic":
            yield from self._stream_anthropic(base_url, api_key, messages, model, temperature, max_tokens)
        elif provider == "google":
            yield from self._stream_google(base_url, api_key, messages, model, temperature, max_tokens)
        else:
            raise LLMClientError(f"Unsupported LLM provider: {provider}")

    def _resolve_api_key(self, db: Session, provider: str, workspace_id: UUID) -> str:
        try:
            api_key_record = (
                db.query(ApiKey)
                .filter(
                    ApiKey.provider == provider,
                    ApiKey.workspace_id == workspace_id,
                    ApiKey.is_active == True,  # noqa: E712
                )
                .first()
            )
        except Exception as exc:
            raise LLMClientError(f"Failed to query API keys: {exc}") from exc

        if api_key_record is None:
            raise MissingApiKeyError(
                f"No active API key found for provider '{provider}' "
                f"in workspace '{workspace_id}'. "
                f"Please add an API key via the API Keys settings."
            )

        try:
            return FernetEncryption.decrypt(api_key_record.api_key_encrypted)
        except Exception as exc:
            raise InvalidApiKeyError(f"Failed to decrypt API key for provider '{provider}': {exc}") from exc

    def _stream_openai(self, base_url, api_key, messages, model, temperature, max_tokens):
        url = f"{base_url.rstrip('/')}/chat/completions"
        headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
        payload = {
            "model": model,
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
            "stream": True,
        }
        with httpx.Client(timeout=120.0) as client:
            with client.stream("POST", url, json=payload, headers=headers) as response:
                if response.status_code == 401:
                    raise InvalidApiKeyError("OpenAI returned 401: Invalid API key")
                if response.status_code != 200:
                    body = response.read().decode()
                    raise ProviderError(f"OpenAI returned {response.status_code}: {body}")
                for line in response.iter_lines():
                    if not line or not line.startswith("data: "):
                        continue
                    data_str = line[len("data: "):]
                    if data_str.strip() == "[DONE]":
                        return
                    try:
                        chunk = json.loads(data_str)
                        delta = chunk.get("choices", [{}])[0].get("delta", {})
                        content = delta.get("content")
                        if content:
                            yield content
                    except (json.JSONDecodeError, IndexError, KeyError):
                        continue

    def _stream_anthropic(self, base_url, api_key, messages, model, temperature, max_tokens):
        url = f"{base_url.rstrip('/')}/v1/messages"
        headers = {
            "x-api-key": api_key,
            "anthropic-version": "2023-06-01",
            "Content-Type": "application/json",
        }
        system_text = ""
        user_messages = []
        for msg in messages:
            if msg.get("role") == "system":
                system_text = msg.get("content", "")
            else:
                user_messages.append(msg)

        payload = {
            "model": model,
            "messages": user_messages or messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
            "stream": True,
        }
        if system_text:
            payload["system"] = system_text

        with httpx.Client(timeout=120.0) as client:
            with client.stream("POST", url, json=payload, headers=headers) as response:
                if response.status_code == 401:
                    raise InvalidApiKeyError("Anthropic returned 401: Invalid API key")
                if response.status_code != 200:
                    body = response.read().decode()
                    raise ProviderError(f"Anthropic returned {response.status_code}: {body}")
                for line in response.iter_lines():
                    if not line or not line.startswith("data: "):
                        continue
                    data_str = line[len("data: "):]
                    try:
                        chunk = json.loads(data_str)
                        if chunk.get("type") == "content_block_delta":
                            text = chunk.get("delta", {}).get("text")
                            if text:
                                yield text
                        elif chunk.get("type") == "message_stop":
                            return
                    except (json.JSONDecodeError, KeyError):
                        continue

    def _stream_google(self, base_url, api_key, messages, model, temperature, max_tokens):
        url = (
            f"{base_url.rstrip('/')}/v1beta/models/{model}"
            f":streamGenerateContent?alt=sse&key={api_key}"
        )
        headers = {"Content-Type": "application/json"}
        contents = []
        for msg in messages:
            role = msg.get("role", "user")
            if role == "system":
                role = "user"
            elif role == "assistant":
                role = "model"
            contents.append({"role": role, "parts": [{"text": msg.get("content", "")}]})

        payload = {
            "contents": contents,
            "generationConfig": {"temperature": temperature, "maxOutputTokens": max_tokens},
        }
        with httpx.Client(timeout=120.0) as client:
            with client.stream("POST", url, json=payload, headers=headers) as response:
                if response.status_code in (401, 403):
                    raise InvalidApiKeyError(f"Google returned {response.status_code}: Invalid API key")
                if response.status_code != 200:
                    body = response.read().decode()
                    raise ProviderError(f"Google returned {response.status_code}: {body}")
                for line in response.iter_lines():
                    if not line or not line.startswith("data: "):
                        continue
                    data_str = line[len("data: "):]
                    try:
                        chunk = json.loads(data_str)
                        candidates = chunk.get("candidates", [])
                        if candidates:
                            parts = candidates[0].get("content", {}).get("parts", [])
                            for part in parts:
                                text = part.get("text")
                                if text:
                                    yield text
                    except (json.JSONDecodeError, IndexError, KeyError):
                        continue
