from dataclasses import dataclass, field


@dataclass(frozen=True)
class ConnectorDefinition:
    """Metadata for a supported connector type."""

    connector_type: str
    display_name: str
    category: str  # database, warehouse, saas, file
    required_fields: list[str] = field(default_factory=list)
    optional_fields: list[str] = field(default_factory=list)
    auth_methods: list[str] = field(default_factory=list)
    docs_url: str = ""


class ConnectorRegistry:
    """In-memory registry of supported connector types."""

    _connectors: dict[str, ConnectorDefinition]

    def __init__(self) -> None:
        self._connectors = {}
        self._populate_defaults()

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def list_all(self) -> list[ConnectorDefinition]:
        return list(self._connectors.values())

    def get(self, connector_type: str) -> ConnectorDefinition | None:
        return self._connectors.get(connector_type)

    # ------------------------------------------------------------------
    # Default connector definitions
    # ------------------------------------------------------------------

    def _populate_defaults(self) -> None:
        defaults: list[ConnectorDefinition] = [
            ConnectorDefinition(
                connector_type="postgresql",
                display_name="PostgreSQL",
                category="database",
                required_fields=["host", "port", "database", "username", "password"],
                optional_fields=["ssl_mode", "schema"],
                auth_methods=["credentials"],
                docs_url="https://www.postgresql.org/docs/",
            ),
            ConnectorDefinition(
                connector_type="mysql",
                display_name="MySQL",
                category="database",
                required_fields=["host", "port", "database", "username", "password"],
                optional_fields=["ssl_mode"],
                auth_methods=["credentials"],
                docs_url="https://dev.mysql.com/doc/",
            ),
            ConnectorDefinition(
                connector_type="snowflake",
                display_name="Snowflake",
                category="warehouse",
                required_fields=["account", "username", "password", "warehouse", "database"],
                optional_fields=["schema", "role"],
                auth_methods=["credentials", "oauth2"],
                docs_url="https://docs.snowflake.com/",
            ),
            ConnectorDefinition(
                connector_type="bigquery",
                display_name="BigQuery",
                category="warehouse",
                required_fields=["project_id", "credentials_json"],
                optional_fields=["dataset", "location"],
                auth_methods=["service_account", "oauth2"],
                docs_url="https://cloud.google.com/bigquery/docs",
            ),
            ConnectorDefinition(
                connector_type="salesforce",
                display_name="Salesforce",
                category="saas",
                required_fields=["instance_url"],
                optional_fields=["api_version"],
                auth_methods=["oauth2"],
                docs_url="https://developer.salesforce.com/docs/",
            ),
            ConnectorDefinition(
                connector_type="quickbooks",
                display_name="QuickBooks",
                category="saas",
                required_fields=["company_id"],
                optional_fields=["environment"],
                auth_methods=["oauth2"],
                docs_url="https://developer.intuit.com/app/developer/qbo/docs/",
            ),
            ConnectorDefinition(
                connector_type="csv",
                display_name="CSV File",
                category="file",
                required_fields=["file_path"],
                optional_fields=["delimiter", "encoding", "has_header"],
                auth_methods=[],
                docs_url="",
            ),
        ]

        for defn in defaults:
            self._connectors[defn.connector_type] = defn


# Module-level singleton
connector_registry = ConnectorRegistry()
