# backend/app/services/pipelines/components/kinds/action/send_email.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("action:send-email")
class SendEmailComponent(BasePipelineComponent):
    """Send Email — sends an email notification as a pipeline action."""

    def get_component_type(self) -> str:
        return "action:send-email"

    def get_execution_role(self) -> str:
        return "action"

    def get_category(self) -> str:
        return "action"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Send Email"

    def get_description(self) -> str:
        return "Send an email notification"

    def get_icon(self) -> str:
        return "send-email"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "smtpConnectionId", "type": "text", "label": "SMTP Connection", "description": "ID of the saved SMTP data source", "optional": True, "order": 1},
                {"name": "smtpAuthConfig", "type": "object", "label": "SMTP Auth Config", "description": "Inline SMTP credentials", "optional": True, "order": 2},
                {"name": "emailTo", "type": "email-tags", "label": "To", "description": "Recipient email addresses", "validation": {"required": True}, "order": 3},
                {"name": "emailCc", "type": "email-tags", "label": "Cc", "description": "Carbon copy recipients", "optional": True, "order": 4},
                {"name": "emailBcc", "type": "email-tags", "label": "Bcc", "description": "Blind carbon copy recipients", "optional": True, "order": 5},
                {"name": "emailSubject", "type": "text", "label": "Subject", "description": "Email subject (supports {{column}} placeholders)", "validation": {"required": True}, "order": 6},
                {"name": "emailBody", "type": "html-textarea", "label": "Body", "description": "Email body (supports {{column}} placeholders)", "validation": {"required": True}, "order": 7},
                {"name": "emailUseCustomHtml", "type": "boolean", "label": "Custom HTML", "description": "Treat body as raw HTML", "defaultValue": False, "order": 8},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "action": "send-email",
            "smtpConnectionId": "",
            "smtpAuthConfig": {},
            "emailTo": [],
            "emailCc": [],
            "emailBcc": [],
            "emailSubject": "",
            "emailBody": "",
            "emailUseCustomHtml": False,
        }

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=False,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["orchestration"],
        )

    async def execute(self, config: dict[str, Any], context: "Any") -> "Any":
        import time
        import logging
        import smtplib
        import ssl
        from email.mime.multipart import MIMEMultipart
        from email.mime.text import MIMEText
        from app.pipeline.component_context import ComponentResult

        logger = logging.getLogger(__name__)
        start = time.time()
        node_id = getattr(context, "node_id", config.get("node_id", "send-email"))

        logger.info("[SendEmail:%s] execute() started", node_id)

        # ── Resolve SMTP credentials ────────────────────────────────────────
        smtp_cfg: dict[str, Any] = {}

        connection_id = config.get("smtpConnectionId", "")
        if connection_id and context.db:
            try:
                from app.models.data import DataSource
                ds = context.db.query(DataSource).filter(
                    DataSource.id == connection_id,
                    DataSource.workspace_id == context.workspace_id,
                ).first()
                if ds and ds.auth_config:
                    smtp_cfg = dict(ds.auth_config)
                    logger.info("[SendEmail:%s] Loaded SMTP config from DataSource id=%s", node_id, connection_id)
            except Exception as db_err:
                logger.warning("[SendEmail:%s] DB lookup failed: %s", node_id, db_err)

        if not smtp_cfg:
            smtp_cfg = dict(config.get("smtpAuthConfig") or {})

        if not smtp_cfg.get("host"):
            return ComponentResult.failed(
                "SMTP host not configured. Open the Send Email node, go to Stage 1 (Connect), "
                "select or configure an SMTP connection, then Save."
            )

        host = str(smtp_cfg.get("host", ""))
        port = int(smtp_cfg.get("port", 587))
        username = str(smtp_cfg.get("username", ""))
        password = str(smtp_cfg.get("password", ""))
        from_email = str(smtp_cfg.get("from_email", username))
        from_name = str(smtp_cfg.get("from_name", "DataAgentX"))
        use_tls = smtp_cfg.get("use_tls", True)

        # ── Build recipient lists ───────────────────────────────────────────
        def _to_list(val: Any) -> list[str]:
            if isinstance(val, list):
                return [str(v).strip() for v in val if v]
            if isinstance(val, str) and val.strip():
                return [v.strip() for v in val.split(",") if v.strip()]
            return []

        to_list = _to_list(config.get("emailTo", []))
        cc_list = _to_list(config.get("emailCc", []))
        bcc_list = _to_list(config.get("emailBcc", []))
        all_recipients = to_list + cc_list + bcc_list

        if not all_recipients:
            return ComponentResult.failed(
                "No recipients configured. Open the Send Email node, go to Stage 2 (Compose), "
                "add at least one recipient in the To field, then Save."
            )

        subject = str(config.get("emailSubject", "(No Subject)"))
        body = str(config.get("emailBody", ""))
        use_html = bool(config.get("emailUseCustomHtml", False))

        logger.info("[SendEmail:%s] Sending to %d recipients, subject=%r", node_id, len(all_recipients), subject)

        # ── Build the email message ─────────────────────────────────────────
        msg = MIMEMultipart()
        msg["From"] = f"{from_name} <{from_email}>" if from_name else from_email
        msg["To"] = ", ".join(to_list)
        if cc_list:
            msg["Cc"] = ", ".join(cc_list)
        msg["Subject"] = subject
        msg.attach(MIMEText(body, "html" if use_html else "plain", "utf-8"))

        # ── Send via SMTP ───────────────────────────────────────────────────
        try:
            if port == 465:
                ctx = ssl.create_default_context()
                with smtplib.SMTP_SSL(host, port, context=ctx, timeout=30) as server:
                    server.ehlo()
                    if username and password:
                        server.login(username, password)
                    server.sendmail(from_email, all_recipients, msg.as_string())
            else:
                with smtplib.SMTP(host, port, timeout=30) as server:
                    server.ehlo()
                    if use_tls:
                        server.starttls()
                        server.ehlo()
                    if username and password:
                        server.login(username, password)
                    server.sendmail(from_email, all_recipients, msg.as_string())
        except Exception as smtp_err:
            logger.error("[SendEmail:%s] SMTP send FAILED: %s", node_id, smtp_err, exc_info=True)
            return ComponentResult.failed(f"SMTP send failed: {smtp_err}")

        duration_ms = int((time.time() - start) * 1000)
        logger.info("[SendEmail:%s] Email sent in %dms to %d recipients", node_id, duration_ms, len(all_recipients))
        return ComponentResult.success(
            output_artifacts=context.input_artifacts,
            metrics={
                "email_sent": True,
                "recipients": len(all_recipients),
                "duration_ms": duration_ms,
            },
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "sql": "-- Send Email: {{emailSubject}}\nCALL SYSTEM$SEND_EMAIL('{{emailTo}}', '{{emailSubject}}', '{{emailBody}}');",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        email_to = config.get("emailTo", [])
        return {
            "emailTo": ",".join(email_to) if isinstance(email_to, list) else str(email_to),
            "emailSubject": config.get("emailSubject", ""),
            "emailBody": config.get("emailBody", ""),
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

        config: dict[str, Any] = {"action": "send-email"}
        match = re.search(r"SEND_EMAIL\('([^']*)',\s*'([^']*)',\s*'([^']*)'\)", code)
        if match:
            config["emailTo"] = [r.strip() for r in match.group(1).split(",") if r.strip()]
            config["emailSubject"] = match.group(2)
            config["emailBody"] = match.group(3)
        return config
