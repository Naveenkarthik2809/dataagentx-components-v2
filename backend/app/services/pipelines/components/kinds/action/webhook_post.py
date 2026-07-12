# backend/app/services/pipelines/components/kinds/action/webhook_post.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("action:webhook-post")
class WebhookPostComponent(BasePipelineComponent):
    """Webhook Post — sends an HTTP POST request to a webhook URL."""

    def get_component_type(self) -> str:
        return "action:webhook-post"

    def get_execution_role(self) -> str:
        return "action"

    def get_category(self) -> str:
        return "action"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Webhook Post"

    def get_description(self) -> str:
        return "Send an HTTP POST request to a webhook URL"

    def get_icon(self) -> str:
        return "webhook-post"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "url", "type": "text", "label": "URL", "description": "Webhook endpoint URL", "validation": {"required": True}, "order": 1},
                {"name": "httpMethod", "type": "select", "label": "HTTP Method", "description": "HTTP method to use", "options": [{"label": "POST", "value": "POST"}, {"label": "PUT", "value": "PUT"}, {"label": "PATCH", "value": "PATCH"}], "defaultValue": "POST", "validation": {"required": True}, "order": 2},
                {"name": "payloadTemplate", "type": "select", "label": "Payload Template", "description": "Pre-built payload format or custom", "options": [{"label": "Custom", "value": "custom"}, {"label": "Slack", "value": "slack"}, {"label": "Microsoft Teams", "value": "teams"}, {"label": "Discord", "value": "discord"}, {"label": "PagerDuty", "value": "pagerduty"}], "defaultValue": "custom", "order": 3},
                {"name": "headers", "type": "textarea", "label": "Headers", "description": "Request headers in JSON format", "order": 4},
                {"name": "body", "type": "textarea", "label": "Body", "description": "Request body content", "order": 5},
                {"name": "timeout", "type": "number", "label": "Timeout (seconds)", "description": "Request timeout", "defaultValue": 30, "order": 6},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"action": "webhook-post", "url": "", "httpMethod": "POST", "payloadTemplate": "custom", "headers": {}, "body": "", "timeout": 30}

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=False,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["orchestration"],
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "sql": "-- Webhook {{httpMethod}}: {{url}}\nCALL SYSTEM$HTTP_REQUEST('{{httpMethod}}', '{{url}}', '{{body}}');",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "url": config.get("url", ""),
            "httpMethod": config.get("httpMethod", "POST"),
            "body": config.get("body", ""),
            "timeout": str(config.get("timeout", 30)),
        }

    def config_to_code(self, config: dict[str, Any], language: str) -> str:
        if language not in self.get_supported_languages():
            raise ValueError(
                f"Language '{language}' not supported by {self.get_component_type()}. "
                f"Supported: {self.get_supported_languages()}"
            )
        templates = self.get_templates()
        placeholders = self.build_placeholders(config, language)
        return self.interpolate_template(templates[language], placeholders)

    def code_to_config(self, code: str, language: str) -> dict[str, Any]:
        import re

        config: dict[str, Any] = {"action": "webhook-post"}
        match = re.search(r"HTTP_REQUEST\('([^']*)',\s*'([^']*)',\s*'([^']*)'\)", code)
        if match:
            config["httpMethod"] = match.group(1)
            config["url"] = match.group(2)
            config["body"] = match.group(3)
        return config

    # ── Input/Output Contracts ────────────────────────────────────────────────

    def get_input_contract(self) -> dict[str, Any]:
        return {
            "requires_upstream": False,
            "accepts_artifacts": False,
            "description": "No upstream data required — webhook fires independently.",
        }

    def get_output_contract(self) -> dict[str, Any]:
        return {
            "produces_artifacts": False,
            "output_type": "side_effect",
            "description": "Sends an HTTP request; result is logged but not passed downstream.",
        }

    # ── Payload Templates ─────────────────────────────────────────────────────

    PAYLOAD_TEMPLATES: dict[str, str] = {
        "slack": '{"text": "{{message}}"}',
        "teams": '{"@type": "MessageCard", "summary": "{{message}}", "sections": [{"activityTitle": "Pipeline Notification", "text": "{{message}}"}]}',
        "discord": '{"content": "{{message}}"}',
        "pagerduty": '{"routing_key": "{{routing_key}}", "event_action": "trigger", "payload": {"summary": "{{message}}", "severity": "info", "source": "dataagentx"}}',
    }

    def _resolve_payload_template(self, config: dict[str, Any]) -> str:
        """Resolve the body payload: use template if selected, otherwise raw body."""
        template_key = config.get("payloadTemplate", "custom")
        if template_key == "custom" or template_key not in self.PAYLOAD_TEMPLATES:
            return config.get("body", "")
        template = self.PAYLOAD_TEMPLATES[template_key]
        # Interpolate variables from config
        placeholders = {
            "message": config.get("body", ""),
            "routing_key": config.get("routingKey", ""),
        }
        result = template
        for key, val in placeholders.items():
            result = result.replace("{{" + key + "}}", str(val))
        return result

    # ── Execution ─────────────────────────────────────────────────────────────

    async def execute(self, config: dict[str, Any], context: Any) -> Any:
        """Execute the webhook POST request.

        Supports:
        - Variable interpolation from pipeline context
        - Payload templates (Slack, Teams, Discord, PagerDuty)
        - Dry-run mode (skips actual HTTP call)
        - Delivery logging with status code and timing
        """
        import time
        import httpx
        from app.pipeline.component_context import ComponentResult

        url = config.get("url", "")
        if not url:
            return ComponentResult.failed("Webhook URL is required")

        method = config.get("httpMethod", "POST").upper()
        timeout_sec = int(config.get("timeout", 30))

        # Resolve headers
        raw_headers = config.get("headers", {})
        if isinstance(raw_headers, str):
            import json as _json
            try:
                headers = _json.loads(raw_headers) if raw_headers.strip() else {}
            except Exception:
                headers = {}
        else:
            headers = dict(raw_headers)

        # Ensure Content-Type
        if "Content-Type" not in headers and "content-type" not in headers:
            headers["Content-Type"] = "application/json"

        # Resolve body via template
        body = self._resolve_payload_template(config)

        # Variable interpolation from context
        if hasattr(context, "variables") and context.variables:
            for var_name, var_value in context.variables.items():
                body = body.replace("{{" + var_name + "}}", str(var_value))
                url = url.replace("{{" + var_name + "}}", str(var_value))

        # Dry-run: skip actual request
        if getattr(context, "is_dry_run", False):
            return ComponentResult.success(
                metrics={"dry_run": True, "url": url, "method": method},
                metadata={"resolved_body": body[:500]},
            )

        # Execute HTTP request
        start_time = time.time()
        try:
            async with httpx.AsyncClient(timeout=timeout_sec) as client:
                response = await client.request(
                    method=method,
                    url=url,
                    headers=headers,
                    content=body,
                )
            elapsed_ms = int((time.time() - start_time) * 1000)

            self._log_delivery(url, method, response.status_code, elapsed_ms)

            if response.status_code >= 400:
                return ComponentResult.failed(
                    f"Webhook returned HTTP {response.status_code}: {response.text[:200]}"
                )

            return ComponentResult.success(
                metrics={
                    "status_code": response.status_code,
                    "elapsed_ms": elapsed_ms,
                    "url": url,
                    "method": method,
                },
                metadata={"response_body": response.text[:500]},
            )

        except httpx.TimeoutException:
            elapsed_ms = int((time.time() - start_time) * 1000)
            return ComponentResult.failed(
                f"Webhook request timed out after {timeout_sec}s ({elapsed_ms}ms elapsed)"
            )
        except Exception as e:
            return ComponentResult.failed(f"Webhook request failed: {str(e)}")

    def _log_delivery(self, url: str, method: str, status_code: int, elapsed_ms: int) -> None:
        """Log webhook delivery details for observability."""
        import logging
        logger = logging.getLogger(__name__)
        logger.info(
            "Webhook delivered: %s %s → %d (%dms)",
            method, url, status_code, elapsed_ms,
        )
