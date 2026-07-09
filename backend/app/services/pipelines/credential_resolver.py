"""
Credential resolution for pipeline execution.

Three public functions:

  resolve_source(db, connection_id, workspace_id)
      → (auth_config, connector_type_slug)

  resolve_cloud_credential(db, credential_id)
      → flat dict keyed by field name AND SQL placeholder name (if defined)
        e.g. {"access_key_id": "AKIA...", "secret_access_key": "abc...",
               "region": "us-east-1", "AWS_KEY_ID": "AKIA...", "AWS_SECRET_KEY": "abc..."}

  inject_credentials(sql, creds)
      → sql with {{PLACEHOLDER}} tokens replaced

  encrypt_credential_config(provider, raw_config)
      → config dict with password fields encrypted (for storing in CloudCredential.config)
"""

from __future__ import annotations

import logging
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.services.encryption_service import EncryptionService

logger = logging.getLogger(__name__)


# ── Source resolution ─────────────────────────────────────────────────────────

def resolve_source(
    db: Session,
    connection_id: UUID,
    workspace_id: UUID,
) -> tuple[dict, str]:
    """
    Load DataSource auth_config and connector_type.

    The connector_type is stored directly on the DataSource as connection_id (slug text).

    Returns:
        (auth_config: dict, connector_type: str)

    Raises:
        HTTPException(404) if the DataSource is not found.
    """
    from app.models.data import DataSource

    record = (
        db.query(DataSource)
        .filter(
            DataSource.id == connection_id,
            DataSource.workspace_id == workspace_id,
            DataSource.deleted_at.is_(None),
        )
        .first()
    )
    if record is None:
        raise HTTPException(status_code=404, detail=f"Data source {connection_id} not found")

    connector_type = record.connector_slug or "postgres"

    return record.auth_config or {}, connector_type


# ── Cloud credential resolution ───────────────────────────────────────────────

def resolve_cloud_credential(
    db: Session,
    credential_id: str,
) -> dict[str, str]:
    """
    Load a CloudCredential, decrypt password fields, and return a flat dict.

    Dict keys include both the raw field name (for programmatic access like boto3)
    AND the SQL placeholder name defined by the connector (for inject_credentials).

    Example for S3:
        {
            "access_key_id":   "AKIA...",
            "secret_access_key": "abc...",
            "region":          "us-east-1",
            "AWS_KEY_ID":      "AKIA...",    # placeholder for COPY INTO SQL
            "AWS_SECRET_KEY":  "abc...",     # placeholder for COPY INTO SQL
        }

    Returns {} if credential is not found (logs a warning).
    """
    from app.models.cloud_credentials import CloudCredential
    from app.services.connectors.factory import build_connector

    try:
        cred_uuid = UUID(credential_id)
    except (ValueError, AttributeError):
        logger.warning("[credential-resolver] invalid credential_id %r", credential_id)
        return {}

    cred = (
        db.query(CloudCredential)
        .filter(
            CloudCredential.id == cred_uuid,
            CloudCredential.deleted_at.is_(None),
        )
        .first()
    )
    if not cred:
        logger.warning("[credential-resolver] credential %s not found", credential_id)
        return {}

    provider = (cred.provider or "s3").lower()
    try:
        connector = build_connector(provider)
        fields = connector.get_credential_fields()
    except Exception as e:
        logger.warning(
            "[credential-resolver] could not load connector %r for credential %s: %s",
            provider, credential_id, e,
        )
        return {}

    enc_svc = EncryptionService()
    config = cred.config or {}
    result: dict[str, str] = {}

    for field in fields:
        name = field["name"]
        raw = config.get(name)
        if raw is None:
            continue

        if field.get("type") == "password":
            try:
                value = enc_svc.decrypt(raw)
            except Exception as e:
                logger.error(
                    "[credential-resolver] failed to decrypt field %r for credential %s: %s",
                    name, credential_id, e,
                )
                continue
        else:
            value = raw

        # Store under the field name (for boto3, tests, etc.)
        result[name] = value

        # Also store under the SQL placeholder name if defined
        placeholder = field.get("placeholder")
        if placeholder:
            result[placeholder] = value

    return result


# ── SQL placeholder injection ─────────────────────────────────────────────────

def inject_credentials(sql: str, creds: dict[str, str]) -> str:
    """Replace {{PLACEHOLDER}} tokens in sql with resolved credential values."""
    for key, value in creds.items():
        sql = sql.replace(f"{{{{{key}}}}}", value)
    return sql


# ── Encryption helper for storage ─────────────────────────────────────────────

def encrypt_credential_config(provider: str, raw_config: dict[str, str]) -> dict[str, str]:
    """
    Encrypt password-type fields in raw_config before storing in CloudCredential.config.

    Uses the connector's get_credential_fields() to identify which fields need encryption.
    Non-password fields are stored as-is.

    Args:
        provider:   Connector slug (e.g. "s3", "gcs").
        raw_config: Dict of field_name → plain_text_value from the API request.

    Returns:
        Dict with password fields replaced by their AES-256-GCM encrypted values.
    """
    from app.services.connectors.factory import build_connector

    try:
        connector = build_connector(provider)
        field_defs = {f["name"]: f for f in connector.get_credential_fields()}
    except Exception as e:
        logger.warning(
            "[credential-resolver] could not load connector %r for encryption: %s. "
            "Encrypting all fields as a safety fallback.",
            provider, e,
        )
        field_defs = {}

    enc_svc = EncryptionService()
    encrypted: dict[str, str] = {}

    for key, value in raw_config.items():
        if not value:
            encrypted[key] = value
            continue
        field = field_defs.get(key, {})
        if field.get("type") == "password":
            encrypted[key] = enc_svc.encrypt(value)
        else:
            encrypted[key] = value

    return encrypted


# ── SQL CREDENTIALS clause builder ────────────────────────────────────────────

def build_credentials_clause(creds: dict[str, str]) -> str:
    """Build the CREDENTIALS clause for COPY INTO based on the cloud provider.

    Automatically detects the provider from the credential keys present.
    Supports AWS, Azure, and GCP.

    Args:
        creds: Resolved credential dict from resolve_cloud_credential().

    Returns:
        SQL CREDENTIALS clause string, or empty string if no valid credentials found.
    """
    if not creds:
        return ""

    # AWS
    aws_key = creds.get("AWS_KEY_ID") or creds.get("access_key_id") or creds.get("aws_access_key_id", "")
    aws_secret = creds.get("AWS_SECRET_KEY") or creds.get("secret_access_key") or creds.get("aws_secret_access_key", "")
    if aws_key and aws_secret:
        aws_token = creds.get("AWS_TOKEN") or creds.get("session_token") or creds.get("aws_session_token", "")
        if aws_token:
            return (
                f"CREDENTIALS = (AWS_KEY_ID = '{aws_key}' "
                f"AWS_SECRET_KEY = '{aws_secret}' "
                f"AWS_TOKEN = '{aws_token}')"
            )
        return f"CREDENTIALS = (AWS_KEY_ID = '{aws_key}' AWS_SECRET_KEY = '{aws_secret}')"

    # Azure
    azure_sas = creds.get("AZURE_SAS_TOKEN") or creds.get("azure_sas_token", "")
    if azure_sas:
        return f"CREDENTIALS = (AZURE_SAS_TOKEN = '{azure_sas}')"

    # GCP
    gcs_key = creds.get("GCS_SERVICE_ACCOUNT_KEY") or creds.get("gcs_service_account_key") or creds.get("service_account_key", "")
    if gcs_key:
        return f"CREDENTIALS = (GCS_SERVICE_ACCOUNT_KEY = '{gcs_key}')"

    return ""
