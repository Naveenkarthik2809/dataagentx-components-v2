"""LLM client that dispatches streaming requests to OpenAI, Anthropic, and Google providers."""

import json
import logging
from uuid import UUID

import httpx
from django.conf import settings

from api_keys.encryption import FernetEncryption
from api_keys.models import ApiKey

logger = logging.getLogger(__name__)


class LLMClientError(Exception):
    """Base exception for LLM client errors."""


class MissingApiKeyError(LLMClientError):
    """Raised when no API key is found for the requested provider and workspace."""


class InvalidApiKeyError(LLMClientError):
    """Raised when the resolved API key is invalid or the provider returns an auth error."""


class ProviderError(LLMClientError):
    """Raised when the LLM provider returns a non-auth error."""


class LLMClient:
    """Dispatches LLM requests to configured providers with synchronous streaming support."""

    SUPPORTED_PROVIDERS = ("openai", "anthropic", "google")

    def stream_completion(
        self,
        provider: str,
        workspace_id: UUID,
        messages: list[dict],
        model: str,
        temperature: float = 0.7,
        max_tokens: int = 1024,
    ):
        """Synchronous generator yielding tokens from the LLM provider's streaming API."""
        api_key = self._resolve_api_key(provider, workspace_id)
        base_url = self._get_provider_url(provider)

        if provider == "openai":
            yield from self._stream_openai(base_url, api_key, messages, model, temperature, max_tokens)
        elif provider == "anthropic":
            yield from self._stream_anthropic(base_url, api_key, messages, model, temperature, max_tokens)
        elif provider == "google":
            yield from self._stream_google(base_url, api_key, messages, model, temperature, max_tokens)
        else:
            raise LLMClientError(f"Unsupported LLM provider: {provider}")

    def _resolve_api_key(self, provider: str, workspace_id: UUID) -> str:
        """Query ApiKey model and decrypt with Fernet."""
        try:
            api_key_record = ApiKey.objects.filter(
                provider=provider,
                workspace_id=workspace_id,
                is_active=True,
            ).first()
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
            raise InvalidApiKeyError(
                f"Failed to decrypt API key for provider '{provider}': {exc}"
            ) from exc

    def _get_provider_url(self, provider: str) -> str:
        """Resolve base URL from PROVIDER_CONFIG['llm']."""
        llm_config = settings.PROVIDER_CONFIG.get("llm", {})
        provider_config = llm_config.get(provider)
        if not provider_config:
            raise LLMClientError(
                f"No LLM configuration found for provider '{provider}'. "
                f"Check PROVIDER_CONFIG['llm'] in settings."
            )
        return provider_config["base_url"]

    # ── OpenAI streaming ──────────────────────────────────────────────

    def _stream_openai(self, base_url, api_key, messages, model, temperature, max_tokens):
        """Stream tokens from OpenAI-compatible chat completions API."""
        url = f"{base_url.rstrip('/')}/chat/completions"
        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }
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
                    raise InvalidApiKeyError(
                        f"OpenAI returned 401: Invalid API key"
                    )
                if response.status_code != 200:
                    body = response.read().decode()
                    raise ProviderError(
                        f"OpenAI returned {response.status_code}: {body}"
                    )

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

    # ── Anthropic streaming ───────────────────────────────────────────

    def _stream_anthropic(self, base_url, api_key, messages, model, temperature, max_tokens):
        """Stream tokens from Anthropic Messages API."""
        url = f"{base_url.rstrip('/')}/v1/messages"
        headers = {
            "x-api-key": api_key,
            "anthropic-version": "2023-06-01",
            "Content-Type": "application/json",
        }

        # Anthropic expects system prompt separate from messages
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
                    raise InvalidApiKeyError(
                        f"Anthropic returned 401: Invalid API key"
                    )
                if response.status_code != 200:
                    body = response.read().decode()
                    raise ProviderError(
                        f"Anthropic returned {response.status_code}: {body}"
                    )

                for line in response.iter_lines():
                    if not line or not line.startswith("data: "):
                        continue
                    data_str = line[len("data: "):]
                    try:
                        chunk = json.loads(data_str)
                        event_type = chunk.get("type")
                        if event_type == "content_block_delta":
                            delta = chunk.get("delta", {})
                            text = delta.get("text")
                            if text:
                                yield text
                        elif event_type == "message_stop":
                            return
                    except (json.JSONDecodeError, KeyError):
                        continue

    # ── Google (Gemini) streaming ─────────────────────────────────────

    def _stream_google(self, base_url, api_key, messages, model, temperature, max_tokens):
        """Stream tokens from Google Generative Language (Gemini) API."""
        url = (
            f"{base_url.rstrip('/')}/v1beta/models/{model}"
            f":streamGenerateContent?alt=sse&key={api_key}"
        )
        headers = {"Content-Type": "application/json"}

        # Convert OpenAI-style messages to Gemini contents format
        contents = []
        for msg in messages:
            role = msg.get("role", "user")
            if role == "system":
                role = "user"  # Gemini uses 'user' for system-like prompts
            elif role == "assistant":
                role = "model"
            contents.append({
                "role": role,
                "parts": [{"text": msg.get("content", "")}],
            })

        payload = {
            "contents": contents,
            "generationConfig": {
                "temperature": temperature,
                "maxOutputTokens": max_tokens,
            },
        }

        with httpx.Client(timeout=120.0) as client:
            with client.stream("POST", url, json=payload, headers=headers) as response:
                if response.status_code == 401 or response.status_code == 403:
                    raise InvalidApiKeyError(
                        f"Google returned {response.status_code}: Invalid API key"
                    )
                if response.status_code != 200:
                    body = response.read().decode()
                    raise ProviderError(
                        f"Google returned {response.status_code}: {body}"
                    )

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
