# backend/app/services/pipelines/components/kinds/report/email_report.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("custom:email-report")
class EmailReportComponent(BasePipelineComponent):
    """Email Report — sends a formatted report via email using an SMTP connection."""

    def get_component_type(self) -> str:
        return "custom:email-report"

    def get_execution_role(self) -> str:
        return "action"

    def get_category(self) -> str:
        return "report"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Email Report"

    def get_description(self) -> str:
        return "Send a formatted report via email"

    def get_icon(self) -> str:
        return "email-report"

    def get_config_schema(self) -> dict[str, Any]:
        """
        Schema for Stage 2 (Compose) fields in the EmailReportConfig wizard.
        The frontend fetches this via GET /api/v1/node-types/custom:email-report/config-schema
        and renders each field based on its type. No fields are hardcoded in the frontend.
        """
        return {
            "fields": [
                {
                    "name": "emailTo",
                    "type": "email-tags",
                    "label": "To",
                    "description": "Recipient email addresses",
                    "order": 1,
                    "validation": {"required": True},
                },
                {
                    "name": "emailToUseColumn",
                    "type": "boolean",
                    "label": "Use column",
                    "description": "Read recipient addresses from a data column",
                    "order": 2,
                    "defaultValue": False,
                },
                {
                    "name": "emailCc",
                    "type": "email-tags",
                    "label": "Cc",
                    "description": "CC recipients",
                    "order": 3,
                    "optional": True,
                },
                {
                    "name": "emailBcc",
                    "type": "email-tags",
                    "label": "Bcc",
                    "description": "BCC recipients",
                    "order": 4,
                    "optional": True,
                },
                {
                    "name": "emailSubject",
                    "type": "text",
                    "label": "Subject",
                    "description": "Email subject line",
                    "order": 5,
                    "validation": {"required": True},
                    "placeholder": "Pipeline Summary: Data Quality Report",
                },
                {
                    "name": "emailSubjectUseColumn",
                    "type": "boolean",
                    "label": "Use column",
                    "description": "Read subject from a data column",
                    "order": 6,
                    "defaultValue": False,
                },
                {
                    "name": "emailBody",
                    "type": "html-textarea",
                    "label": "Body",
                    "description": "Email body content",
                    "order": 7,
                    "validation": {"required": True},
                    "placeholder": "Enter email body...",
                },
                {
                    "name": "emailUseCustomHtml",
                    "type": "boolean",
                    "label": "Use Custom HTML",
                    "description": "Write raw HTML for the email body",
                    "order": 8,
                    "defaultValue": False,
                },
                {
                    "name": "attachInput",
                    "type": "boolean",
                    "label": "Attach input data",
                    "description": "Attach the pipeline input data to the email",
                    "order": 9,
                    "defaultValue": False,
                },
                {
                    "name": "attachFormat",
                    "type": "select",
                    "label": "Format",
                    "description": "Attachment file format",
                    "order": 10,
                    "options": [
                        {"label": "XLSX", "value": "xlsx"},
                        {"label": "CSV", "value": "csv"},
                        {"label": "JSON", "value": "json"},
                    ],
                    "defaultValue": "xlsx",
                },
                {
                    "name": "attachFilename",
                    "type": "text",
                    "label": "Named",
                    "description": "Attachment filename",
                    "order": 11,
                    "placeholder": "report.xlsx",
                },
                {
                    "name": "skipIfZeroRows",
                    "type": "boolean",
                    "label": "Skip if zero input rows",
                    "description": "Do not send the email if the input dataset is empty",
                    "order": 12,
                    "defaultValue": False,
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "smtpConnectionId": "",
            "smtpAuthConfig": {},
            "emailTo": [],
            "emailToUseColumn": False,
            "emailCc": [],
            "emailBcc": [],
            "emailSubject": "",
            "emailSubjectUseColumn": False,
            "emailBody": "",
            "emailUseCustomHtml": False,
            "attachInput": False,
            "attachFormat": "xlsx",
            "attachFilename": "",
            "skipIfZeroRows": False,
        }

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=False,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["orchestration"],
            max_inputs=1,
            max_outputs=1,
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "sql": (
                "-- Email Report\n"
                "-- Connection: {{smtp_connection_id}}\n"
                "-- To: {{email_to}}\n"
                "-- Subject: {{email_subject}}\n"
                "-- Attach Results: {{attach_results}}\n"
                "CALL send_email_report(\n"
                "  '{{smtp_connection_id}}',\n"
                "  '{{email_to}}',\n"
                "  '{{email_subject}}',\n"
                "  '{{email_body}}',\n"
                "  {{attach_results}},\n"
                "  '{{attach_format}}'\n"
                ");"
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        email_to = config.get("emailTo", [])
        if isinstance(email_to, list):
            email_to_str = ", ".join(email_to)
        else:
            email_to_str = str(email_to)

        return {
            "smtp_connection_id": str(config.get("smtpConnectionId", "")),
            "email_to": email_to_str,
            "email_subject": str(config.get("emailSubject", "")),
            "email_body": str(config.get("emailBody", "")),
            "attach_results": str(config.get("attachInput", False)).lower(),
            "attach_format": str(config.get("attachFormat", "xlsx")),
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

    async def execute(self, config: dict[str, Any], context: "Any") -> "Any":
        """Send the email via SMTP. Called by the component orchestrator at runtime."""
        import time
        import logging
        import smtplib
        import ssl
        from email.mime.multipart import MIMEMultipart
        from email.mime.text import MIMEText
        from email.mime.base import MIMEBase
        from email import encoders
        from app.pipeline.component_context import ComponentResult

        logger = logging.getLogger(__name__)
        start = time.time()
        node_id = getattr(context, "node_id", config.get("node_id", "email-report"))

        logger.info("[EmailReport:%s] execute() started — full config keys: %s", node_id, list(config.keys()))

        # ── Resolve SMTP credentials ────────────────────────────────────────
        smtp_cfg: dict[str, Any] = {}

        connection_id = config.get("smtpConnectionId", "")
        logger.info("[EmailReport:%s] smtpConnectionId=%r, has smtpAuthConfig=%s",
                    node_id, connection_id, bool(config.get("smtpAuthConfig")))

        if connection_id and context.db:
            try:
                from app.models.data import DataSource
                ds = context.db.query(DataSource).filter(
                    DataSource.id == connection_id,
                    DataSource.workspace_id == context.workspace_id,
                ).first()
                if ds and ds.auth_config:
                    smtp_cfg = dict(ds.auth_config)
                    logger.info("[EmailReport:%s] Loaded SMTP config from DataSource id=%s, host=%r",
                                node_id, connection_id, smtp_cfg.get("host"))
                else:
                    logger.warning("[EmailReport:%s] DataSource id=%s not found or has no auth_config",
                                   node_id, connection_id)
            except Exception as db_err:
                logger.warning("[EmailReport:%s] DB lookup failed: %s", node_id, db_err)

        # Fall back to inline auth config stored on the node
        if not smtp_cfg:
            smtp_cfg = dict(config.get("smtpAuthConfig") or {})
            logger.info("[EmailReport:%s] Using inline smtpAuthConfig, host=%r", node_id, smtp_cfg.get("host"))

        if not smtp_cfg.get("host"):
            logger.error("[EmailReport:%s] FAILED — no SMTP host. smtpConnectionId=%r, smtpAuthConfig=%r",
                         node_id, connection_id, config.get("smtpAuthConfig"))
            return ComponentResult.failed(
                "SMTP host not configured. Open the Email Report node, go to Stage 1 (Connect), "
                "select or configure an SMTP connection, then Save."
            )

        host = str(smtp_cfg.get("host", ""))
        port = int(smtp_cfg.get("port", 587))
        username = str(smtp_cfg.get("username", ""))
        password = str(smtp_cfg.get("password", ""))
        from_email = str(smtp_cfg.get("from_email", username))
        from_name = str(smtp_cfg.get("from_name", "DataAgentX"))
        use_tls = smtp_cfg.get("use_tls", True)

        logger.info("[EmailReport:%s] SMTP resolved — host=%s port=%d from=%s use_tls=%s",
                    node_id, host, port, from_email, use_tls)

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

        logger.info("[EmailReport:%s] Recipients — to=%s cc=%s bcc=%s total=%d",
                    node_id, to_list, cc_list, bcc_list, len(all_recipients))

        if not all_recipients:
            logger.error("[EmailReport:%s] FAILED — no recipients. emailTo=%r", node_id, config.get("emailTo"))
            return ComponentResult.failed(
                "No recipients configured. Open the Email Report node, go to Stage 2 (Compose), "
                "add at least one recipient in the To field, then Save."
            )

        subject = str(config.get("emailSubject", "(No Subject)"))
        body = str(config.get("emailBody", ""))
        use_html = bool(config.get("emailUseCustomHtml", False))

        # ── Template interpolation: replace {{column_name}} placeholders ────
        # When "Use column" is enabled, the subject/body may contain {{col}}
        # placeholders that get replaced with values from the first row of input data.
        if (config.get("emailSubjectUseColumn") or config.get("emailBodyUseColumn")) and context.input_artifacts:
            try:
                import polars as pl
                import re
                df = pl.read_parquet(context.input_artifacts[0])
                if len(df) > 0:
                    first_row = df.row(0, named=True)
                    def replace_placeholder(match: re.Match) -> str:
                        col_name = match.group(1)
                        return str(first_row.get(col_name, match.group(0)))

                    if config.get("emailSubjectUseColumn"):
                        subject = re.sub(r"\{\{(\w+)\}\}", replace_placeholder, subject)
                    if config.get("emailBodyUseColumn"):
                        body = re.sub(r"\{\{(\w+)\}\}", replace_placeholder, body)
            except Exception as tpl_err:
                logger.warning(
                    "[EmailReport:%s] Template interpolation failed: %s — using raw text",
                    node_id, tpl_err,
                )

        logger.info("[EmailReport:%s] Subject=%r use_html=%s body_len=%d",
                    node_id, subject, use_html, len(body))
        attach_input = bool(config.get("attachInput", False))
        attach_format = str(config.get("attachFormat", "xlsx")).lower()
        attach_filename = str(config.get("attachFilename", f"report.{attach_format}"))
        skip_if_zero = bool(config.get("skipIfZeroRows", False))

        # ── Skip if zero rows ───────────────────────────────────────────────
        if skip_if_zero and not context.input_artifacts:
            return ComponentResult.skipped("No input rows — email skipped (skipIfZeroRows=true).")

        # ── Build the email message ─────────────────────────────────────────
        logger.info("[EmailReport:%s] Building email message (content_type=%s attach_input=%s)",
                    node_id, "html" if use_html else "plain", attach_input)

        msg = MIMEMultipart("alternative" if not attach_input else "mixed")
        msg["From"] = f"{from_name} <{from_email}>" if from_name else from_email
        msg["To"] = ", ".join(to_list)
        if cc_list:
            msg["Cc"] = ", ".join(cc_list)
        msg["Subject"] = subject

        content_type = "html" if use_html else "plain"
        msg.attach(MIMEText(body, content_type, "utf-8"))

        # ── Attach input data if requested ──────────────────────────────────
        if attach_input:
            if not context.input_artifacts:
                logger.warning("[EmailReport:%s] attach_input=True but no input_artifacts available", node_id)
            else:
                try:
                    import polars as pl
                    parquet_path = context.input_artifacts[0]
                    logger.info("[EmailReport:%s] Attaching data from %s as %s", node_id, parquet_path, attach_format)
                    df = pl.read_parquet(parquet_path)
                    logger.info("[EmailReport:%s] Attachment dataframe: %d rows x %d cols", node_id, len(df), len(df.columns))

                    if attach_format == "csv":
                        data_bytes = df.write_csv().encode("utf-8")
                    elif attach_format == "json":
                        data_bytes = df.write_json().encode("utf-8")
                    else:  # xlsx
                        import io
                        buf = io.BytesIO()
                        df.write_excel(buf)
                        data_bytes = buf.getvalue()

                    part = MIMEBase("application", "octet-stream")
                    part.set_payload(data_bytes)
                    encoders.encode_base64(part)
                    part.add_header("Content-Disposition", "attachment", filename=attach_filename)
                    msg.attach(part)
                    logger.info("[EmailReport:%s] Attachment added: %s (%d bytes)", node_id, attach_filename, len(data_bytes))
                except Exception as attach_err:
                    logger.warning("[EmailReport:%s] Attachment failed (non-fatal, sending without): %s", node_id, attach_err)

        # ── Send via SMTP ───────────────────────────────────────────────────
        logger.info("[EmailReport:%s] Connecting to SMTP %s:%d (port=465 path=%s)",
                    node_id, host, port, port == 465)
        try:
            if port == 465:
                ctx = ssl.create_default_context()
                with smtplib.SMTP_SSL(host, port, context=ctx, timeout=30) as server:
                    logger.info("[EmailReport:%s] SMTP_SSL connected, sending EHLO", node_id)
                    server.ehlo()
                    if username and password:
                        logger.info("[EmailReport:%s] Logging in as %s", node_id, username)
                        server.login(username, password)
                    logger.info("[EmailReport:%s] Calling sendmail from=%s to=%s", node_id, from_email, all_recipients)
                    server.sendmail(from_email, all_recipients, msg.as_string())
            else:
                with smtplib.SMTP(host, port, timeout=30) as server:
                    logger.info("[EmailReport:%s] SMTP connected, sending EHLO", node_id)
                    server.ehlo()
                    if use_tls:
                        logger.info("[EmailReport:%s] Starting TLS", node_id)
                        server.starttls()
                        server.ehlo()
                    if username and password:
                        logger.info("[EmailReport:%s] Logging in as %s", node_id, username)
                        server.login(username, password)
                    logger.info("[EmailReport:%s] Calling sendmail from=%s to=%s", node_id, from_email, all_recipients)
                    server.sendmail(from_email, all_recipients, msg.as_string())
        except Exception as smtp_err:
            logger.error("[EmailReport:%s] SMTP send FAILED: %s", node_id, smtp_err, exc_info=True)
            return ComponentResult.failed(f"SMTP send failed: {smtp_err}")

        duration_ms = int((time.time() - start) * 1000)
        logger.info("[EmailReport:%s] Email sent successfully in %dms to %d recipients",
                    node_id, duration_ms, len(all_recipients))
        return ComponentResult.success(
            output_artifacts=context.input_artifacts,
            metrics={
                "email_sent": True,
                "recipients": len(all_recipients),
                "duration_ms": duration_ms,
            },
        )

    def code_to_config(self, code: str, language: str) -> dict[str, Any]:
        import re

        config: dict[str, Any] = {}
        if language == "sql":
            match = re.search(
                r"send_email_report\(\s*'([^']*)'\s*,\s*'([^']*)'\s*,\s*'([^']*)'\s*,\s*'([^']*)'\s*,\s*(\w+)\s*,\s*'([^']*)'\s*\)",
                code,
            )
            if match:
                config["smtpConnectionId"] = match.group(1)
                recipients_str = match.group(2)
                config["emailTo"] = [r.strip() for r in recipients_str.split(",") if r.strip()]
                config["emailSubject"] = match.group(3)
                config["emailBody"] = match.group(4)
                config["attachInput"] = match.group(5) == "true"
                config["attachFormat"] = match.group(6)
        return config
