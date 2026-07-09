"""SMTP Email connector implementation."""

import time
from typing import Any

from ..base import BaseConnector, ConnectorCapabilities
from ..factory import register_connector


@register_connector("smtp")
class SmtpConnector(BaseConnector):
    """SMTP Email connector — send emails via any SMTP server."""

    # ─── Catalog Metadata ─────────────────────────────────────────────────

    def get_slug(self) -> str:
        return "smtp"

    def get_name(self) -> str:
        return "SMTP Email"

    def get_icon(self) -> str:
        return "smtp"

    def get_category(self) -> str:
        return "email"

    def get_description(self) -> str:
        return "Send emails via any SMTP server (Gmail, Outlook, SendGrid, etc.)"

    def get_version(self) -> str:
        return "1.0.0"

    # ─── Capabilities ─────────────────────────────────────────────────────

    def get_capabilities(self) -> ConnectorCapabilities:
        return ConnectorCapabilities(
            source=False,
            destination=True,
            schema_discovery=False,
            data_preview=False,
            incremental_sync=False,
            full_sync=False,
            batch_extraction=False,
        )

    # ─── Connection Definition (auth fields served to frontend) ───────────

    def get_connection_definition(self) -> dict[str, Any]:
        return {
            "auth_methods": [
                {
                    "id": "smtp-user-pass",
                    "name": "Username & Password",
                    "description": "Authenticate using SMTP credentials",
                    "fields": [
                        {
                            "name": "host",
                            "label": "Host",
                            "type": "text",
                            "required": True,
                            "placeholder": "smtp.gmail.com",
                        },
                        {
                            "name": "port",
                            "label": "Port",
                            "type": "text",
                            "required": True,
                            "placeholder": "587",
                            "defaultValue": "587",
                        },
                        {
                            "name": "username",
                            "label": "Username",
                            "type": "text",
                            "required": False,
                            "placeholder": "you@example.com",
                        },
                        {
                            "name": "password",
                            "label": "Password",
                            "type": "password",
                            "required": False,
                        },
                        {
                            "name": "from_email",
                            "label": "From Email",
                            "type": "text",
                            "required": True,
                            "placeholder": "you@example.com",
                        },
                        {
                            "name": "from_name",
                            "label": "From Name",
                            "type": "text",
                            "required": False,
                            "placeholder": "My App",
                        },
                        {
                            "name": "use_tls",
                            "label": "Use TLS",
                            "type": "toggle",
                            "required": False,
                            "defaultValue": True,
                        },
                    ],
                },
            ],
        }

    # ─── Test Connection ──────────────────────────────────────────────────

    def test_connection(self, config: dict[str, Any]) -> dict[str, Any]:
        """Test SMTP connectivity by opening a connection and sending EHLO — no email sent."""
        import smtplib
        import ssl

        host = config.get("host", "")
        port = int(config.get("port", 587))
        username = config.get("username", "")
        password = config.get("password", "")
        use_tls = config.get("use_tls", True)

        if not host:
            return {"success": False, "message": "Host is required", "latency_ms": 0}

        try:
            start = time.time()
            if port == 465:
                context = ssl.create_default_context()
                with smtplib.SMTP_SSL(host, port, context=context, timeout=10) as server:
                    server.ehlo()
                    if username and password:
                        server.login(username, password)
            else:
                with smtplib.SMTP(host, port, timeout=10) as server:
                    server.ehlo()
                    if use_tls:
                        server.starttls()
                        server.ehlo()
                    if username and password:
                        server.login(username, password)
            latency_ms = int((time.time() - start) * 1000)
            return {"success": True, "message": "SMTP connection successful", "latency_ms": latency_ms}
        except Exception as e:
            return {"success": False, "message": str(e), "latency_ms": 0}

    # ─── Schema Discovery (not applicable for email) ──────────────────────

    def get_full_metadata(self, config: dict[str, Any]) -> dict[str, Any]:
        """SMTP has no schema — return empty metadata."""
        return {"schemas": []}

    def fetch_schemas(self, config: dict[str, Any]) -> list[dict[str, Any]]:
        return []

    def list_tables(self, config: dict[str, Any], schema_name: str) -> list[dict[str, Any]]:
        return []

    def get_table_metadata(self, config: dict[str, Any], schema_name: str, table_name: str) -> dict[str, Any]:
        return {"schema_name": schema_name, "table_name": table_name, "columns": []}

    # ─── Read / Write (not applicable) ────────────────────────────────────

    def connect(self, config: dict[str, Any]) -> Any:
        raise NotImplementedError("Use test_connection to verify SMTP credentials")

    def disconnect(self) -> None:
        pass

    def discover_schema(self, config: dict[str, Any]) -> list[dict[str, Any]]:
        return []

    def read(self, config: dict[str, Any], schema_object: str, **kwargs: Any) -> list[dict[str, Any]]:
        raise NotImplementedError("SMTP connector does not support reading data")

    def write(self, config: dict[str, Any], schema_object: str, data: list[dict[str, Any]], **kwargs: Any) -> dict[str, Any]:
        raise NotImplementedError("Use the Email Report node to send emails")
