import os
from functools import lru_cache


class Settings:
    # App
    debug: bool = os.environ.get("DEBUG", "true").lower() == "true"

    # Database
    db_name: str = os.environ.get("DB_NAME", "dataagentx")
    db_user: str = os.environ.get("DB_USER", "dataagentx")
    db_password: str = os.environ.get("DB_PASSWORD", "dataagentx")
    db_host: str = os.environ.get("DB_HOST", "postgres")
    db_port: int = int(os.environ.get("DB_PORT", "5432"))

    @property
    def database_url(self) -> str:
        return (
            f"postgresql://{self.db_user}:{self.db_password}"
            f"@{self.db_host}:{self.db_port}/{self.db_name}"
        )

    # Auth
    auth_provider: str = os.environ.get("AUTH_PROVIDER", "keycloak")
    keycloak_server_url: str = os.environ.get("KEYCLOAK_SERVER_URL", "http://keycloak:8080")
    keycloak_realm: str = os.environ.get("KEYCLOAK_REALM", "dataagentx")
    keycloak_client_id: str = os.environ.get("KEYCLOAK_CLIENT_ID", "dataagentx-backend")
    keycloak_client_secret: str = os.environ.get("KEYCLOAK_CLIENT_SECRET", "")
    keycloak_frontend_client_id: str = os.environ.get("KEYCLOAK_FRONTEND_CLIENT_ID", "dataagentx-frontend")

    # CORS
    cors_allow_all_origins: bool = (
        os.environ.get("CORS_ALLOW_ALL_ORIGINS", "true").lower() == "true"
    )

    @property
    def cors_allowed_origins(self) -> list[str]:
        raw = os.environ.get("CORS_ALLOWED_ORIGINS", "")
        return [o.strip() for o in raw.split(",") if o.strip()]

    cors_allow_credentials: bool = True
    cors_allow_methods: list[str] = ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]
    cors_allow_headers: list[str] = [
        "accept",
        "authorization",
        "content-type",
        "x-requested-with",
        "x-workspace-id",
    ]

    # Encryption
    encryption_key: str = os.environ.get("ENCRYPTION_KEY", "")

    # Frontend URL (for OAuth redirect callbacks)
    frontend_url: str = os.environ.get("FRONTEND_URL", "http://localhost:3000")

    # OAuth — GitHub
    github_oauth_client_id: str = os.environ.get("GITHUB_OAUTH_CLIENT_ID", "")
    github_oauth_client_secret: str = os.environ.get("GITHUB_OAUTH_CLIENT_SECRET", "")

    # OAuth — Snowflake
    snowflake_oauth_client_id: str = os.environ.get("SNOWFLAKE_OAUTH_CLIENT_ID", "")
    snowflake_oauth_client_secret: str = os.environ.get("SNOWFLAKE_OAUTH_CLIENT_SECRET", "")
    snowflake_account_url: str = os.environ.get("SNOWFLAKE_ACCOUNT_URL", "")

    # LLM provider base URLs
    llm_openai_base_url: str = os.environ.get(
        "LLM_OPENAI_BASE_URL", "https://api.openai.com/v1"
    )
    llm_anthropic_base_url: str = os.environ.get(
        "LLM_ANTHROPIC_BASE_URL", "https://api.anthropic.com"
    )
    llm_google_base_url: str = os.environ.get(
        "LLM_GOOGLE_BASE_URL", "https://generativelanguage.googleapis.com"
    )

    def get_llm_base_url(self, provider: str) -> str:
        mapping = {
            "openai": self.llm_openai_base_url,
            "anthropic": self.llm_anthropic_base_url,
            "google": self.llm_google_base_url,
        }
        return mapping.get(provider, "")

    # Temporal
    temporal_host: str = os.environ.get("TEMPORAL_HOST", "temporal")
    temporal_port: int = int(os.environ.get("TEMPORAL_PORT", "7233"))
    temporal_namespace: str = os.environ.get("TEMPORAL_NAMESPACE", "dataagentx")

    # Kafka
    kafka_bootstrap_servers: str = os.environ.get("KAFKA_BOOTSTRAP_SERVERS", "kafka:9092")
    kafka_consumer_group: str = os.environ.get("KAFKA_CONSUMER_GROUP", "dataagentx-cdc")

    # Infrastructure
    terraform_working_dir: str = os.environ.get("TERRAFORM_WORKING_DIR", "/tmp/terraform")


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
