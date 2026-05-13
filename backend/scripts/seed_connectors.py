"""
Seed script — populates connector_catalog table from frontend mock definitions.

Usage:
    python -m scripts.seed_connectors
    # or from backend/ directory:
    python scripts/seed_connectors.py
"""

import sys
import os

# Allow running from the backend/ directory
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.config.settings import settings
from app.models import Base
from app.models.data import ConnectorCatalog


# ─── Load type definitions ────────────────────────────────────────────────────

LOAD_TYPE_FULL = {
    "id": "full-load",
    "name": "Full Load",
    "description": "Extract all records from the source table on each run.",
    "icon": "download",
}
LOAD_TYPE_INCREMENTAL = {
    "id": "incremental-load",
    "name": "Incremental Load",
    "description": "Extract only new or changed records since the last run.",
    "icon": "refresh-cw",
}
LOAD_TYPE_CDC = {
    "id": "cdc",
    "name": "CDC (Change Data Capture)",
    "description": "Capture row-level insert, update, and delete events in real time.",
    "icon": "activity",
}
LOAD_TYPE_CDC_BINLOG = {
    "id": "cdc-binlog",
    "name": "CDC (Binlog)",
    "description": "Capture row-level changes via MySQL binary log replication.",
    "icon": "activity",
}
LOAD_TYPE_TIME_TRAVEL = {
    "id": "time-travel-query",
    "name": "Time Travel Query",
    "description": "Query historical data at a specific point in time.",
    "icon": "clock",
}
LOAD_TYPE_DELTA_CHANGE_FEED = {
    "id": "delta-change-feed",
    "name": "Delta Change Feed",
    "description": "Read row-level changes from Delta Lake change data feed.",
    "icon": "git-branch",
}
LOAD_TYPE_STRUCTURED_STREAMING = {
    "id": "structured-streaming",
    "name": "Structured Streaming",
    "description": "Continuous incremental processing using Spark Structured Streaming.",
    "icon": "radio",
}
LOAD_TYPE_CHANGE_STREAMS = {
    "id": "change-streams",
    "name": "Change Streams",
    "description": "Subscribe to real-time data changes via MongoDB change streams.",
    "icon": "activity",
}
LOAD_TYPE_FULL_SYNC = {
    "id": "full-sync",
    "name": "Full Sync",
    "description": "Synchronize all objects from the source on each run.",
    "icon": "download",
}
LOAD_TYPE_NEW_FILES_ONLY = {
    "id": "new-files-only",
    "name": "New Files Only",
    "description": "Process only files added since the last sync.",
    "icon": "file-plus",
}
LOAD_TYPE_REALTIME_STREAM = {
    "id": "realtime-stream",
    "name": "Real-time Stream",
    "description": "Consume messages continuously in real time.",
    "icon": "radio",
}
LOAD_TYPE_BATCH_READ = {
    "id": "batch-read",
    "name": "Batch Read",
    "description": "Read a batch of records from the stream at scheduled intervals.",
    "icon": "layers",
}
LOAD_TYPE_INCREMENTAL_SYNC = {
    "id": "incremental-sync",
    "name": "Incremental Sync",
    "description": "Sync only records modified since the last run.",
    "icon": "refresh-cw",
}
LOAD_TYPE_BATCH_CONSUME = {
    "id": "batch-consume",
    "name": "Batch Consume",
    "description": "Consume a batch of messages from the topic at scheduled intervals.",
    "icon": "layers",
}
LOAD_TYPE_FULL_FETCH = {
    "id": "full-fetch",
    "name": "Full Fetch",
    "description": "Fetch all records from the API endpoint on each run.",
    "icon": "download",
}
LOAD_TYPE_PAGINATED_FETCH = {
    "id": "paginated-fetch",
    "name": "Paginated Fetch",
    "description": "Fetch records page by page following API pagination.",
    "icon": "book-open",
}
LOAD_TYPE_FULL_QUERY = {
    "id": "full-query",
    "name": "Full Query",
    "description": "Execute the full GraphQL query on each run.",
    "icon": "download",
}
LOAD_TYPE_CURSOR_PAGINATION = {
    "id": "cursor-based-pagination",
    "name": "Cursor-based Pagination",
    "description": "Paginate through results using cursor-based pagination.",
    "icon": "book-open",
}
LOAD_TYPE_REALTIME_SUBSCRIPTION = {
    "id": "realtime-subscription",
    "name": "Real-time Subscription",
    "description": "Subscribe to topics and consume messages in real time.",
    "icon": "radio",
}


# ─── Connector definitions ────────────────────────────────────────────────────

CONNECTOR_DEFS = [
    {
        "slug": "postgresql",
        "name": "PostgreSQL",
        "icon": "postgresql",
        "category": "database",
        "version": "1.1.0",
        "status": "installed",
        "description": "Advanced open-source relational database with extensibility.",
        "capabilities": {
            "auth_methods": [
                {
                    "id": "pg-user-pass",
                    "name": "Username & Password",
                    "description": "Authenticate using a database username and password",
                    "fields": [
                        {"name": "host", "label": "Host", "type": "text", "required": True, "placeholder": "localhost"},
                        {"name": "port", "label": "Port", "type": "text", "required": True, "placeholder": "5432", "defaultValue": "5432"},
                        {"name": "database", "label": "Database", "type": "text", "required": True, "placeholder": "my_database"},
                        {"name": "username", "label": "Username", "type": "text", "required": True, "placeholder": "postgres"},
                        {"name": "password", "label": "Password", "type": "password", "required": True},
                        {"name": "ssl", "label": "SSL", "type": "toggle", "required": False, "defaultValue": True},
                    ],
                },
                {
                    "id": "pg-connection-string",
                    "name": "Connection String",
                    "description": "Authenticate using a full connection URI",
                    "fields": [
                        {"name": "connectionString", "label": "Connection String", "type": "password", "required": True, "placeholder": "postgresql://user:pass@host:5432/db"},
                        {"name": "ssl", "label": "SSL", "type": "toggle", "required": False, "defaultValue": True},
                    ],
                },
            ],
            "load_types": [LOAD_TYPE_FULL, LOAD_TYPE_INCREMENTAL, LOAD_TYPE_CDC],
        },
    },
    {
        "slug": "snowflake",
        "name": "Snowflake",
        "icon": "snowflake",
        "category": "warehouse",
        "version": "2.5.0",
        "status": "installed",
        "description": "Cloud-native data warehouse with elastic scaling.",
        "capabilities": {
            "auth_methods": [
                {
                    "id": "sf-user-pass",
                    "name": "Username & Password",
                    "description": "Authenticate using Snowflake username and password",
                    "fields": [
                        {"name": "account", "label": "Account", "type": "text", "required": True, "placeholder": "org-account"},
                        {"name": "warehouse", "label": "Warehouse", "type": "select", "required": True, "options": ["COMPUTE_WH", "ANALYTICS_WH", "ETL_WH"]},
                        {"name": "username", "label": "Username", "type": "text", "required": True},
                        {"name": "password", "label": "Password", "type": "password", "required": True},
                        {"name": "role", "label": "Role", "type": "select", "required": False, "options": ["ACCOUNTADMIN", "SYSADMIN", "PUBLIC"], "defaultValue": "PUBLIC"},
                    ],
                },
                {
                    "id": "sf-key-pair",
                    "name": "Key Pair Authentication",
                    "description": "Authenticate using an RSA key pair",
                    "fields": [
                        {"name": "account", "label": "Account", "type": "text", "required": True},
                        {"name": "username", "label": "Username", "type": "text", "required": True},
                        {"name": "privateKey", "label": "Private Key", "type": "password", "required": True},
                        {"name": "passphrase", "label": "Passphrase", "type": "password", "required": False},
                        {"name": "warehouse", "label": "Warehouse", "type": "select", "required": True, "options": ["COMPUTE_WH", "ANALYTICS_WH", "ETL_WH"]},
                    ],
                },
            ],
            "load_types": [LOAD_TYPE_FULL, LOAD_TYPE_INCREMENTAL, LOAD_TYPE_TIME_TRAVEL],
        },
    },
    {
        "slug": "databricks",
        "name": "Databricks",
        "icon": "databricks",
        "category": "warehouse",
        "version": "2.6.0",
        "status": "installed",
        "description": "Unified analytics platform for data engineering and data science.",
        "capabilities": {
            "auth_methods": [
                {
                    "id": "db-token",
                    "name": "Personal Access Token",
                    "description": "Authenticate using a Databricks personal access token",
                    "fields": [
                        {"name": "workspaceUrl", "label": "Workspace URL", "type": "text", "required": True, "placeholder": "https://dbc-xxxxx.cloud.databricks.com"},
                        {"name": "token", "label": "Token", "type": "password", "required": True, "placeholder": "dapi..."},
                        {"name": "cluster", "label": "Cluster", "type": "select", "required": True, "options": ["Production Cluster", "Development Cluster", "Analytics Cluster"]},
                        {"name": "httpPath", "label": "HTTP Path", "type": "text", "required": True, "placeholder": "/sql/1.0/warehouses/abc123"},
                    ],
                },
                {
                    "id": "db-oauth",
                    "name": "OAuth 2.0",
                    "description": "Authenticate using OAuth 2.0 client credentials",
                    "fields": [
                        {"name": "workspaceUrl", "label": "Workspace URL", "type": "text", "required": True},
                        {"name": "clientId", "label": "Client ID", "type": "text", "required": True},
                        {"name": "clientSecret", "label": "Client Secret", "type": "password", "required": True},
                        {"name": "autoReconnect", "label": "Auto Reconnect", "type": "toggle", "required": False, "defaultValue": True},
                    ],
                },
            ],
            "load_types": [LOAD_TYPE_FULL, LOAD_TYPE_DELTA_CHANGE_FEED, LOAD_TYPE_STRUCTURED_STREAMING],
        },
    },
    {
        "slug": "mysql",
        "name": "MySQL",
        "icon": "mysql",
        "category": "database",
        "version": "1.0.0",
        "status": "installed",
        "description": "Open-source relational database for web applications and analytics.",
        "capabilities": {
            "auth_methods": [
                {
                    "id": "mysql-user-pass",
                    "name": "Username & Password",
                    "description": "Authenticate using a database username and password",
                    "fields": [
                        {"name": "host", "label": "Host", "type": "text", "required": True},
                        {"name": "port", "label": "Port", "type": "text", "required": True, "defaultValue": "3306"},
                        {"name": "database", "label": "Database", "type": "text", "required": True},
                        {"name": "username", "label": "Username", "type": "text", "required": True, "placeholder": "root"},
                        {"name": "password", "label": "Password", "type": "password", "required": True},
                        {"name": "ssl", "label": "SSL", "type": "toggle", "required": False, "defaultValue": False},
                    ],
                },
            ],
            "load_types": [LOAD_TYPE_FULL, LOAD_TYPE_INCREMENTAL, LOAD_TYPE_CDC_BINLOG],
        },
    },
    {
        "slug": "mongodb",
        "name": "MongoDB",
        "icon": "mongodb",
        "category": "database",
        "version": "1.4.0",
        "status": "installed",
        "description": "Document-oriented NoSQL database for modern applications.",
        "capabilities": {
            "auth_methods": [
                {
                    "id": "mongo-uri",
                    "name": "Connection URI",
                    "description": "Authenticate using a MongoDB connection URI",
                    "fields": [
                        {"name": "uri", "label": "URI", "type": "password", "required": True, "placeholder": "mongodb+srv://user:pass@cluster.mongodb.net/db"},
                        {"name": "database", "label": "Database", "type": "text", "required": True},
                        {"name": "tls", "label": "TLS", "type": "toggle", "required": False, "defaultValue": True},
                    ],
                },
                {
                    "id": "mongo-user-pass",
                    "name": "Username & Password",
                    "description": "Authenticate using MongoDB username and password",
                    "fields": [
                        {"name": "host", "label": "Host", "type": "text", "required": True},
                        {"name": "port", "label": "Port", "type": "text", "required": True, "defaultValue": "27017"},
                        {"name": "database", "label": "Database", "type": "text", "required": True},
                        {"name": "username", "label": "Username", "type": "text", "required": True},
                        {"name": "password", "label": "Password", "type": "password", "required": True},
                        {"name": "authSource", "label": "Auth Source", "type": "text", "required": False, "placeholder": "admin"},
                        {"name": "tls", "label": "TLS", "type": "toggle", "required": False, "defaultValue": True},
                    ],
                },
            ],
            "load_types": [LOAD_TYPE_FULL, LOAD_TYPE_CHANGE_STREAMS],
        },
    },
    {
        "slug": "bigquery",
        "name": "Google BigQuery",
        "icon": "bigquery",
        "category": "warehouse",
        "version": "2.6.0",
        "status": "installed",
        "description": "Serverless, multi-cloud data warehouse by Google.",
        "capabilities": {
            "auth_methods": [
                {
                    "id": "bq-service-account",
                    "name": "Service Account Key",
                    "description": "Authenticate using a GCP service account JSON key",
                    "fields": [
                        {"name": "projectId", "label": "Project ID", "type": "text", "required": True},
                        {"name": "serviceAccountKey", "label": "Service Account Key", "type": "password", "required": True, "placeholder": "Paste JSON key contents"},
                        {"name": "dataset", "label": "Dataset", "type": "text", "required": False},
                        {"name": "location", "label": "Location", "type": "select", "required": True, "options": ["US", "EU", "asia-east1"]},
                    ],
                },
            ],
            "load_types": [LOAD_TYPE_FULL, LOAD_TYPE_INCREMENTAL],
        },
    },
    {
        "slug": "redshift",
        "name": "Amazon Redshift",
        "icon": "redshift",
        "category": "warehouse",
        "version": "2.7.0",
        "status": "installed",
        "description": "Fully managed petabyte-scale data warehouse on AWS.",
        "capabilities": {
            "auth_methods": [
                {
                    "id": "rs-user-pass",
                    "name": "Username & Password",
                    "description": "Authenticate using a Redshift username and password",
                    "fields": [
                        {"name": "host", "label": "Host", "type": "text", "required": True},
                        {"name": "port", "label": "Port", "type": "text", "required": True, "defaultValue": "5439"},
                        {"name": "database", "label": "Database", "type": "text", "required": True},
                        {"name": "username", "label": "Username", "type": "text", "required": True},
                        {"name": "password", "label": "Password", "type": "password", "required": True},
                        {"name": "ssl", "label": "SSL", "type": "toggle", "required": False, "defaultValue": True},
                    ],
                },
                {
                    "id": "rs-iam",
                    "name": "IAM Authentication",
                    "description": "Authenticate using AWS IAM credentials",
                    "fields": [
                        {"name": "host", "label": "Host", "type": "text", "required": True},
                        {"name": "database", "label": "Database", "type": "text", "required": True},
                        {"name": "accessKeyId", "label": "Access Key ID", "type": "text", "required": True, "placeholder": "AKIA..."},
                        {"name": "secretAccessKey", "label": "Secret Access Key", "type": "password", "required": True},
                        {"name": "region", "label": "Region", "type": "select", "required": True, "options": ["us-east-1", "us-west-2", "eu-west-1"]},
                    ],
                },
            ],
            "load_types": [LOAD_TYPE_FULL, LOAD_TYPE_INCREMENTAL],
        },
    },
    {
        "slug": "azure-blob",
        "name": "Azure Blob Storage",
        "icon": "azure-blob",
        "category": "file",
        "version": "3.1.0",
        "status": "installed",
        "description": "Massively scalable object storage for unstructured data.",
        "capabilities": {
            "auth_methods": [
                {
                    "id": "az-connection-string",
                    "name": "Connection String",
                    "description": "Authenticate using an Azure Storage connection string",
                    "fields": [
                        {"name": "connectionString", "label": "Connection String", "type": "password", "required": True},
                        {"name": "container", "label": "Container", "type": "text", "required": True},
                    ],
                },
                {
                    "id": "az-sas-token",
                    "name": "SAS Token",
                    "description": "Authenticate using a Shared Access Signature token",
                    "fields": [
                        {"name": "accountName", "label": "Account Name", "type": "text", "required": True},
                        {"name": "sasToken", "label": "SAS Token", "type": "password", "required": True},
                        {"name": "container", "label": "Container", "type": "text", "required": True},
                    ],
                },
            ],
            "load_types": [LOAD_TYPE_FULL_SYNC, LOAD_TYPE_NEW_FILES_ONLY],
        },
    },
    {
        "slug": "gcs",
        "name": "Google Cloud Storage",
        "icon": "gcs",
        "category": "file",
        "version": "3.0.0",
        "status": "available",
        "description": "Unified object storage by Google Cloud Platform.",
        "capabilities": {
            "auth_methods": [
                {
                    "id": "gcs-service-account",
                    "name": "Service Account Key",
                    "description": "Authenticate using a GCP service account JSON key",
                    "fields": [
                        {"name": "projectId", "label": "Project ID", "type": "text", "required": True},
                        {"name": "serviceAccountKey", "label": "Service Account Key", "type": "password", "required": True},
                        {"name": "bucket", "label": "Bucket", "type": "text", "required": True},
                        {"name": "prefix", "label": "Prefix", "type": "text", "required": False},
                    ],
                },
            ],
            "load_types": [LOAD_TYPE_FULL_SYNC, LOAD_TYPE_NEW_FILES_ONLY],
        },
    },
    {
        "slug": "kinesis",
        "name": "Amazon Kinesis",
        "icon": "kinesis",
        "category": "streaming",
        "version": "3.3.0",
        "status": "available",
        "description": "Real-time data streaming service on AWS.",
        "capabilities": {
            "auth_methods": [
                {
                    "id": "kinesis-iam",
                    "name": "IAM Credentials",
                    "description": "Authenticate using AWS IAM access keys",
                    "fields": [
                        {"name": "streamName", "label": "Stream Name", "type": "text", "required": True},
                        {"name": "region", "label": "Region", "type": "select", "required": True, "options": ["us-east-1", "us-west-2", "eu-west-1"]},
                        {"name": "accessKeyId", "label": "Access Key ID", "type": "text", "required": True},
                        {"name": "secretAccessKey", "label": "Secret Access Key", "type": "password", "required": True},
                    ],
                },
            ],
            "load_types": [LOAD_TYPE_REALTIME_STREAM, LOAD_TYPE_BATCH_READ],
        },
    },
    {
        "slug": "hubspot",
        "name": "HubSpot",
        "icon": "hubspot",
        "category": "saas",
        "version": "4.6.0",
        "status": "installed",
        "description": "Inbound marketing, sales, and CRM platform.",
        "capabilities": {
            "auth_methods": [
                {
                    "id": "hubspot-api-key",
                    "name": "API Key",
                    "description": "Authenticate using a HubSpot private app access token",
                    "fields": [
                        {"name": "accessToken", "label": "Access Token", "type": "password", "required": True, "placeholder": "pat-na1-..."},
                        {"name": "portalId", "label": "Portal ID", "type": "text", "required": False},
                    ],
                },
                {
                    "id": "hubspot-oauth",
                    "name": "OAuth 2.0",
                    "description": "Authenticate using OAuth 2.0 client credentials",
                    "fields": [
                        {"name": "clientId", "label": "Client ID", "type": "text", "required": True},
                        {"name": "clientSecret", "label": "Client Secret", "type": "password", "required": True},
                        {"name": "refreshToken", "label": "Refresh Token", "type": "password", "required": True},
                    ],
                },
            ],
            "load_types": [LOAD_TYPE_FULL_SYNC, LOAD_TYPE_INCREMENTAL_SYNC],
        },
    },
    {
        "slug": "stripe",
        "name": "Stripe",
        "icon": "stripe",
        "category": "saas",
        "version": "4.7.0",
        "status": "installed",
        "description": "Payment processing platform for internet businesses.",
        "capabilities": {
            "auth_methods": [
                {
                    "id": "stripe-api-key",
                    "name": "API Key",
                    "description": "Authenticate using a Stripe secret API key",
                    "fields": [
                        {"name": "apiKey", "label": "API Key", "type": "password", "required": True, "placeholder": "sk_live_..."},
                        {"name": "accountId", "label": "Account ID", "type": "text", "required": False},
                    ],
                },
            ],
            "load_types": [LOAD_TYPE_FULL_SYNC, LOAD_TYPE_INCREMENTAL_SYNC],
        },
    },
    {
        "slug": "salesforce",
        "name": "Salesforce",
        "icon": "salesforce",
        "category": "saas",
        "version": "3.4.0",
        "status": "installed",
        "description": "CRM platform for sales, service, and marketing data.",
        "capabilities": {
            "auth_methods": [
                {
                    "id": "sf-oauth",
                    "name": "OAuth 2.0",
                    "description": "Authenticate using Salesforce OAuth 2.0 credentials",
                    "fields": [
                        {"name": "instanceUrl", "label": "Instance URL", "type": "text", "required": True, "placeholder": "https://myorg.salesforce.com"},
                        {"name": "clientId", "label": "Client ID", "type": "text", "required": True},
                        {"name": "clientSecret", "label": "Client Secret", "type": "password", "required": True},
                        {"name": "username", "label": "Username", "type": "text", "required": True},
                        {"name": "password", "label": "Password", "type": "password", "required": True},
                        {"name": "sandbox", "label": "Sandbox", "type": "toggle", "required": False, "defaultValue": False},
                    ],
                },
            ],
            "load_types": [LOAD_TYPE_FULL_SYNC, LOAD_TYPE_INCREMENTAL_SYNC],
        },
    },
    {
        "slug": "kafka",
        "name": "Apache Kafka",
        "icon": "kafka",
        "category": "streaming",
        "version": "3.2.0",
        "status": "installed",
        "description": "Distributed event streaming platform for real-time pipelines.",
        "capabilities": {
            "auth_methods": [
                {
                    "id": "kafka-sasl",
                    "name": "SASL Authentication",
                    "description": "Authenticate using SASL mechanism",
                    "fields": [
                        {"name": "bootstrapServers", "label": "Bootstrap Servers", "type": "text", "required": True, "placeholder": "broker1:9092,broker2:9092"},
                        {"name": "securityProtocol", "label": "Security Protocol", "type": "select", "required": True, "options": ["SASL_SSL", "SASL_PLAINTEXT", "SSL"]},
                        {"name": "saslMechanism", "label": "SASL Mechanism", "type": "select", "required": True, "options": ["PLAIN", "SCRAM-SHA-256", "SCRAM-SHA-512"]},
                        {"name": "username", "label": "Username", "type": "text", "required": True},
                        {"name": "password", "label": "Password", "type": "password", "required": True},
                    ],
                },
            ],
            "load_types": [LOAD_TYPE_REALTIME_STREAM, LOAD_TYPE_BATCH_CONSUME],
        },
    },
    {
        "slug": "rest-api",
        "name": "REST API",
        "icon": "rest-api",
        "category": "api",
        "version": "5.0.0",
        "status": "installed",
        "description": "Generic REST API connector for custom endpoints.",
        "capabilities": {
            "auth_methods": [
                {
                    "id": "rest-bearer",
                    "name": "Bearer Token",
                    "description": "Authenticate using a Bearer token in the Authorization header",
                    "fields": [
                        {"name": "baseUrl", "label": "Base URL", "type": "text", "required": True, "placeholder": "https://api.example.com/v1"},
                        {"name": "token", "label": "Token", "type": "password", "required": True},
                        {"name": "headers", "label": "Headers", "type": "text", "required": False},
                    ],
                },
                {
                    "id": "rest-api-key",
                    "name": "API Key",
                    "description": "Authenticate using an API key in header or query parameter",
                    "fields": [
                        {"name": "baseUrl", "label": "Base URL", "type": "text", "required": True},
                        {"name": "apiKeyName", "label": "API Key Name", "type": "text", "required": True, "placeholder": "x-api-key"},
                        {"name": "apiKeyValue", "label": "API Key Value", "type": "password", "required": True},
                        {"name": "keyLocation", "label": "Key Location", "type": "select", "required": True, "options": ["header", "query"]},
                    ],
                },
            ],
            "load_types": [LOAD_TYPE_FULL_FETCH, LOAD_TYPE_PAGINATED_FETCH],
        },
    },
    {
        "slug": "sftp",
        "name": "SFTP",
        "icon": "sftp",
        "category": "file",
        "version": "5.2.0",
        "status": "installed",
        "description": "Secure file transfer protocol for encrypted data exchange.",
        "capabilities": {
            "auth_methods": [
                {
                    "id": "sftp-password",
                    "name": "Username & Password",
                    "description": "Authenticate using SFTP username and password",
                    "fields": [
                        {"name": "host", "label": "Host", "type": "text", "required": True},
                        {"name": "port", "label": "Port", "type": "text", "required": True, "defaultValue": "22"},
                        {"name": "username", "label": "Username", "type": "text", "required": True},
                        {"name": "password", "label": "Password", "type": "password", "required": True},
                        {"name": "remotePath", "label": "Remote Path", "type": "text", "required": False},
                    ],
                },
                {
                    "id": "sftp-key",
                    "name": "SSH Key",
                    "description": "Authenticate using an SSH private key",
                    "fields": [
                        {"name": "host", "label": "Host", "type": "text", "required": True},
                        {"name": "port", "label": "Port", "type": "text", "required": True, "defaultValue": "22"},
                        {"name": "username", "label": "Username", "type": "text", "required": True},
                        {"name": "privateKey", "label": "Private Key", "type": "password", "required": True},
                        {"name": "passphrase", "label": "Passphrase", "type": "password", "required": False},
                        {"name": "remotePath", "label": "Remote Path", "type": "text", "required": False},
                    ],
                },
            ],
            "load_types": [LOAD_TYPE_FULL_SYNC, LOAD_TYPE_NEW_FILES_ONLY],
        },
    },
    {
        "slug": "s3",
        "name": "Amazon S3",
        "icon": "s3",
        "category": "file",
        "version": "2.9.0",
        "status": "installed",
        "description": "Scalable object storage for data lakes and backups.",
        "capabilities": {
            "auth_methods": [
                {
                    "id": "s3-iam",
                    "name": "IAM Credentials",
                    "description": "Authenticate using AWS IAM access keys",
                    "fields": [
                        {"name": "bucket", "label": "Bucket", "type": "text", "required": True},
                        {"name": "region", "label": "Region", "type": "select", "required": True, "options": ["us-east-1", "us-west-2", "eu-west-1", "ap-southeast-1"]},
                        {"name": "accessKeyId", "label": "Access Key ID", "type": "text", "required": True},
                        {"name": "secretAccessKey", "label": "Secret Access Key", "type": "password", "required": True},
                        {"name": "prefix", "label": "Prefix", "type": "text", "required": False},
                    ],
                },
            ],
            "load_types": [LOAD_TYPE_FULL_SYNC, LOAD_TYPE_NEW_FILES_ONLY],
        },
    },
    {
        "slug": "graphql",
        "name": "GraphQL",
        "icon": "graphql",
        "category": "api",
        "version": "5.3.0",
        "status": "installed",
        "description": "Query language for APIs with a complete description of data.",
        "capabilities": {
            "auth_methods": [
                {
                    "id": "graphql-bearer",
                    "name": "Bearer Token",
                    "description": "Authenticate using a Bearer token",
                    "fields": [
                        {"name": "endpoint", "label": "Endpoint", "type": "text", "required": True, "placeholder": "https://api.example.com/graphql"},
                        {"name": "token", "label": "Token", "type": "password", "required": True},
                        {"name": "headers", "label": "Headers", "type": "text", "required": False},
                    ],
                },
                {
                    "id": "graphql-api-key",
                    "name": "API Key",
                    "description": "Authenticate using an API key header",
                    "fields": [
                        {"name": "endpoint", "label": "Endpoint", "type": "text", "required": True},
                        {"name": "apiKeyHeader", "label": "API Key Header", "type": "text", "required": True, "defaultValue": "x-api-key"},
                        {"name": "apiKeyValue", "label": "API Key Value", "type": "password", "required": True},
                    ],
                },
            ],
            "load_types": [LOAD_TYPE_FULL_QUERY, LOAD_TYPE_CURSOR_PAGINATION],
        },
    },
    {
        "slug": "pulsar",
        "name": "Apache Pulsar",
        "icon": "pulsar",
        "category": "streaming",
        "version": "5.4.0",
        "status": "installed",
        "description": "Distributed messaging and streaming platform.",
        "capabilities": {
            "auth_methods": [
                {
                    "id": "pulsar-token",
                    "name": "Token Authentication",
                    "description": "Authenticate using a Pulsar authentication token",
                    "fields": [
                        {"name": "serviceUrl", "label": "Service URL", "type": "text", "required": True, "placeholder": "pulsar://localhost:6650"},
                        {"name": "token", "label": "Token", "type": "password", "required": True},
                        {"name": "tenant", "label": "Tenant", "type": "text", "required": True, "placeholder": "public"},
                        {"name": "namespace", "label": "Namespace", "type": "text", "required": True, "placeholder": "default"},
                        {"name": "tlsEnabled", "label": "TLS Enabled", "type": "toggle", "required": False, "defaultValue": True},
                    ],
                },
            ],
            "load_types": [LOAD_TYPE_REALTIME_SUBSCRIPTION, LOAD_TYPE_BATCH_READ],
        },
    },
    # ─── Connectors without auth_methods defined ────────────────────────────────
    {
        "slug": "mssql",
        "name": "Microsoft SQL Server",
        "icon": "mssql",
        "category": "database",
        "version": "1.2.0",
        "status": "available",
        "description": "Enterprise relational database by Microsoft.",
        "capabilities": {"auth_methods": [], "load_types": []},
    },
    {
        "slug": "oracle",
        "name": "Oracle Database",
        "icon": "oracle",
        "category": "database",
        "version": "1.3.0",
        "status": "available",
        "description": "Multi-model database management system by Oracle.",
        "capabilities": {"auth_methods": [], "load_types": []},
    },
    {
        "slug": "synapse",
        "name": "Azure Synapse Analytics",
        "icon": "synapse",
        "category": "warehouse",
        "version": "2.8.0",
        "status": "available",
        "description": "Limitless analytics service by Microsoft Azure.",
        "capabilities": {"auth_methods": [], "load_types": []},
    },
    {
        "slug": "google-analytics",
        "name": "Google Analytics",
        "icon": "google-analytics",
        "category": "saas",
        "version": "4.5.0",
        "status": "available",
        "description": "Web analytics service for tracking website traffic.",
        "capabilities": {"auth_methods": [], "load_types": []},
    },
    {
        "slug": "google-sheets",
        "name": "Google Sheets",
        "icon": "google-sheets",
        "category": "file",
        "version": "4.8.0",
        "status": "available",
        "description": "Cloud-based spreadsheet for collaborative data entry.",
        "capabilities": {"auth_methods": [], "load_types": []},
    },
    {
        "slug": "excel",
        "name": "Microsoft Excel",
        "icon": "excel",
        "category": "file",
        "version": "4.9.0",
        "status": "available",
        "description": "Spreadsheet application for data analysis and reporting.",
        "capabilities": {"auth_methods": [], "load_types": []},
    },
    {
        "slug": "quickbooks",
        "name": "QuickBooks",
        "icon": "quickbooks",
        "category": "saas",
        "version": "5.1.0",
        "status": "available",
        "description": "Accounting software for small and medium businesses.",
        "capabilities": {"auth_methods": [], "load_types": []},
    },
]


# ─── Seed function ────────────────────────────────────────────────────────────


def seed(db_url: str | None = None) -> None:
    url = db_url or settings.database_url
    engine = create_engine(url)

    with Session(engine) as session:
        upserted = 0
        for connector in CONNECTOR_DEFS:
            existing = session.scalars(
                select(ConnectorCatalog).where(ConnectorCatalog.slug == connector["slug"])
            ).first()

            if existing:
                # Update existing record with new capabilities
                existing.name = connector["name"]
                existing.icon = connector["icon"]
                existing.category = connector["category"]
                existing.version = connector["version"]
                existing.status = connector["status"]
                existing.description = connector["description"]
                existing.capabilities = connector["capabilities"]
                # Mark JSONB column as modified so SQLAlchemy detects the change
                from sqlalchemy.orm.attributes import flag_modified
                flag_modified(existing, "capabilities")
                session.add(existing)
            else:
                session.add(
                    ConnectorCatalog(
                        slug=connector["slug"],
                        name=connector["name"],
                        icon=connector["icon"],
                        category=connector["category"],
                        version=connector["version"],
                        status=connector["status"],
                        description=connector["description"],
                        capabilities=connector["capabilities"],
                    )
                )
            upserted += 1

        session.commit()
        print(f"Seeded/updated {upserted} connector(s).")


if __name__ == "__main__":
    seed()
