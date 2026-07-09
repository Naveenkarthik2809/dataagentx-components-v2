"""
Connector factory — registry, decorator, and builder for connector implementations.
"""

from enum import Enum
from typing import Dict, Type

from .base import BaseConnector


class ConnectorType(str, Enum):
    POSTGRES = "postgres"
    MYSQL = "mysql"
    MONGODB = "mongodb"
    API = "api"
    HTTP = "http"
    S3 = "s3"
    FILE = "file"
    BIGQUERY = "bigquery"
    SNOWFLAKE = "snowflake"
    QUICKBOOKS = "quickbooks"
    SALESFORCE = "salesforce"
    GITHUB = "github"
    SMTP = "smtp"
    DATABRICKS = "databricks"


CONNECTOR_REGISTRY: Dict[str, Type[BaseConnector]] = {}


def register_connector(connector_type: str):
    """Decorator for auto-registration of connector implementations."""
    def wrapper(cls: Type[BaseConnector]):
        CONNECTOR_REGISTRY[connector_type] = cls
        return cls
    return wrapper


CONNECTOR_ALIASES: Dict[str, str] = {
    "postgresql": "postgres",
    "smtp email": "smtp",
    "smtp_email": "smtp",
}


def build_connector(connector_type: str) -> BaseConnector:
    """Factory builder — create connector instance from registry."""
    # Resolve aliases (e.g. "postgresql" -> "postgres")
    resolved = CONNECTOR_ALIASES.get(connector_type, connector_type)
    cls = CONNECTOR_REGISTRY.get(resolved)
    if not cls:
        known = ", ".join(CONNECTOR_REGISTRY.keys()) or "None registered"
        raise ValueError(
            f"Connector type '{connector_type}' not registered. Known: {known}"
        )
    return cls()


# Import kinds to trigger registration
from .kinds import *  # noqa: F401, F403, E402
