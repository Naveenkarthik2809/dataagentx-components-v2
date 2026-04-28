from uuid import UUID


class ConnectorService:
    """Service layer for connector operations (stubs)."""

    def test_connection(self, params: dict) -> dict:
        return {
            "success": True,
            "message": "Connection test stub — not yet implemented",
            "details": {},
        }

    def get_schemas(self, connector_id: UUID) -> list[str]:
        return []

    def get_tables(self, connector_id: UUID, schema: str | None = None) -> list[str]:
        return []

    def get_columns(self, connector_id: UUID, table: str) -> list[dict]:
        return []

    def get_oauth_authorize_url(
        self, connector_type: str, workspace_id: str, redirect_uri: str
    ) -> str:
        return (
            f"https://oauth.example.com/authorize"
            f"?connector_type={connector_type}"
            f"&workspace_id={workspace_id}"
            f"&redirect_uri={redirect_uri}"
        )

    def handle_oauth_callback(self, connector_type: str, code: str) -> dict:
        return {
            "connector_type": connector_type,
            "status": "callback_received",
            "message": "OAuth callback stub — not yet implemented",
        }

    def refresh_oauth_tokens(self, connector_id: str) -> dict:
        return {
            "connector_id": str(connector_id),
            "status": "refreshed",
            "message": "Token refresh stub — not yet implemented",
        }


connector_service = ConnectorService()
