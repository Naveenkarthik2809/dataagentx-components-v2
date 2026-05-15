"""
Seed system_runtimes — available execution runtime providers.

Idempotent: checks by name before inserting.
"""

from sqlalchemy import text
from sqlalchemy.orm import Session


SYSTEM_RUNTIMES = [
    {
        "name": "Snowflake",
        "runtime_type": "snowflake",
        "config": '{"warehouse":"COMPUTE_WH","database":"DATAAGENTX_DEV","schema":"PUBLIC"}',
        "status": "active",
        "is_active": True,
    },
    {
        "name": "Databricks",
        "runtime_type": "databricks",
        "config": '{"cluster_id":"","workspace_url":""}',
        "status": "inactive",
        "is_active": False,
    },
    {
        "name": "DataAgentX",
        "runtime_type": "dataagentx",
        "config": '{}',
        "status": "inactive",
        "is_active": False,
    },
]


def seed(db: Session) -> int:
    """Seed system_runtimes. Returns count of inserted records."""
    inserted = 0
    for runtime in SYSTEM_RUNTIMES:
        exists = db.execute(
            text("SELECT 1 FROM system_runtimes WHERE name = :name"),
            {"name": runtime["name"]},
        ).first()

        if not exists:
            db.execute(
                text(
                    "INSERT INTO system_runtimes (name, runtime_type, config, status, is_active) "
                    "VALUES (:name, :runtime_type, CAST(:config AS jsonb), :status, :is_active)"
                ),
                runtime,
            )
            inserted += 1

    return inserted
