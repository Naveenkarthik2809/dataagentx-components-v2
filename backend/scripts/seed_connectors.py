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


CONNECTOR_DEFS = [
    # (slug, name, icon, category, version, status, description)
    ("mysql",            "MySQL",                   "mysql",            "database",  "1.0.0", "installed",  "Open-source relational database for web applications and analytics."),
    ("postgresql",       "PostgreSQL",              "postgresql",       "database",  "1.1.0", "installed",  "Advanced open-source relational database with extensibility."),
    ("mssql",            "Microsoft SQL Server",    "mssql",            "database",  "1.2.0", "available",  "Enterprise relational database by Microsoft."),
    ("oracle",           "Oracle Database",         "oracle",           "database",  "1.3.0", "available",  "Multi-model database management system by Oracle."),
    ("mongodb",          "MongoDB",                 "mongodb",          "database",  "1.4.0", "installed",  "Document-oriented NoSQL database for modern applications."),
    ("snowflake",        "Snowflake",               "snowflake",        "warehouse", "2.5.0", "installed",  "Cloud-native data warehouse with elastic scaling."),
    ("bigquery",         "Google BigQuery",         "bigquery",         "warehouse", "2.6.0", "installed",  "Serverless, multi-cloud data warehouse by Google."),
    ("redshift",         "Amazon Redshift",         "redshift",         "warehouse", "2.7.0", "installed",  "Fully managed petabyte-scale data warehouse on AWS."),
    ("synapse",          "Azure Synapse Analytics", "synapse",          "warehouse", "2.8.0", "available",  "Limitless analytics service by Microsoft Azure."),
    ("s3",               "Amazon S3",               "s3",               "file",      "2.9.0", "installed",  "Scalable object storage for data lakes and backups."),
    ("gcs",              "Google Cloud Storage",    "gcs",              "file",      "3.0.0", "available",  "Unified object storage by Google Cloud Platform."),
    ("azure-blob",       "Azure Blob Storage",      "azure-blob",       "file",      "3.1.0", "installed",  "Massively scalable object storage for unstructured data."),
    ("kafka",            "Apache Kafka",            "kafka",            "streaming", "3.2.0", "installed",  "Distributed event streaming platform for real-time pipelines."),
    ("kinesis",          "Amazon Kinesis",          "kinesis",          "streaming", "3.3.0", "available",  "Real-time data streaming service on AWS."),
    ("salesforce",       "Salesforce",              "salesforce",       "saas",      "3.4.0", "installed",  "CRM platform for sales, service, and marketing data."),
    ("google-analytics", "Google Analytics",        "google-analytics", "saas",      "4.5.0", "available",  "Web analytics service for tracking website traffic."),
    ("hubspot",          "HubSpot",                 "hubspot",          "saas",      "4.6.0", "installed",  "Inbound marketing, sales, and CRM platform."),
    ("stripe",           "Stripe",                  "stripe",           "saas",      "4.7.0", "installed",  "Payment processing platform for internet businesses."),
    ("google-sheets",    "Google Sheets",           "google-sheets",    "file",      "4.8.0", "available",  "Cloud-based spreadsheet for collaborative data entry."),
    ("excel",            "Microsoft Excel",         "excel",            "file",      "4.9.0", "available",  "Spreadsheet application for data analysis and reporting."),
    ("rest-api",         "REST API",                "rest-api",         "api",       "5.0.0", "installed",  "Generic REST API connector for custom endpoints."),
    ("quickbooks",       "QuickBooks",              "quickbooks",       "saas",      "5.1.0", "available",  "Accounting software for small and medium businesses."),
    ("sftp",             "SFTP",                    "sftp",             "file",      "5.2.0", "installed",  "Secure file transfer protocol for encrypted data exchange."),
]


def seed(db_url: str | None = None) -> None:
    url = db_url or settings.database_url
    engine = create_engine(url)

    with Session(engine) as session:
        existing_slugs = set(
            session.scalars(select(ConnectorCatalog.slug)).all()
        )

        inserted = 0
        for slug, name, icon, category, version, status, description in CONNECTOR_DEFS:
            if slug in existing_slugs:
                continue
            session.add(
                ConnectorCatalog(
                    slug=slug,
                    name=name,
                    icon=icon,
                    category=category,
                    version=version,
                    status=status,
                    description=description,
                    capabilities={},
                )
            )
            inserted += 1

        session.commit()
        print(f"Seeded {inserted} connector(s) — {len(existing_slugs)} already present.")


if __name__ == "__main__":
    seed()
