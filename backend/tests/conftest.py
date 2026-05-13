"""
Test configuration — provides a PostgreSQL test database session.

Uses the same PostgreSQL instance as the application with SAVEPOINTs
for isolation between hypothesis examples.
"""

import os
import uuid

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, sessionmaker

from app.models.base import Base


def get_test_database_url() -> str:
    """Build test database URL from environment or defaults."""
    user = os.environ.get("POSTGRES_USER", "dataagentx")
    password = os.environ.get("POSTGRES_PASSWORD", "dataagentx")
    host = os.environ.get("POSTGRES_HOST", "postgres")
    port = os.environ.get("POSTGRES_PORT", "5432")
    db = os.environ.get("POSTGRES_DB", "dataagentx")
    return f"postgresql://{user}:{password}@{host}:{port}/{db}"


@pytest.fixture(scope="session")
def engine():
    """Create a test engine connected to the PostgreSQL database."""
    url = get_test_database_url()
    eng = create_engine(url, echo=False)
    return eng


GEN_UUID_V7_SQL = (
    "CREATE OR REPLACE FUNCTION gen_uuid_v7() RETURNS uuid "
    "AS $body$ BEGIN RETURN gen_random_uuid(); END; $body$ "
    "LANGUAGE plpgsql;"
)


@pytest.fixture(scope="session")
def setup_database(engine):
    """Ensure the gen_uuid_v7 function exists and all tables are created."""
    with engine.connect() as conn:
        conn.execute(text(GEN_UUID_V7_SQL))
        conn.commit()
    Base.metadata.create_all(engine)
    yield


@pytest.fixture(scope="session")
def test_workspace_and_pipeline(engine, setup_database):
    """
    Create a persistent test workspace and pipeline for the entire test session.

    These records persist across all tests (committed to DB) and are cleaned up
    at the end of the session.
    """
    wid = uuid.uuid4()
    owner_id = uuid.uuid4()
    pid = uuid.uuid4()

    with engine.connect() as conn:
        # Disable FK checks for circular workspace <-> user dependency
        conn.execute(text("SET session_replication_role = 'replica'"))

        conn.execute(text("""
            INSERT INTO workspaces (id, name, slug, plan, status, owner_id, member_count, settings)
            VALUES (:id, :name, :slug, :plan, :status, :owner_id, :member_count, :settings)
        """), {
            "id": wid, "name": "PBT Test Workspace", "slug": f"pbt-test-{wid.hex[:8]}",
            "plan": "free", "status": "active", "owner_id": owner_id,
            "member_count": 1, "settings": "{}",
        })

        conn.execute(text("""
            INSERT INTO users (id, workspace_id, email, name, status, external_id, mfa_enabled, preferences)
            VALUES (:id, :wid, :email, :name, :status, :ext_id, :mfa, :prefs)
        """), {
            "id": owner_id, "wid": wid, "email": f"pbt-{wid.hex[:8]}@test.com",
            "name": "PBT Test User", "status": "active", "ext_id": f"pbt-ext-{wid.hex[:8]}",
            "mfa": False, "prefs": "{}",
        })

        conn.execute(text("""
            INSERT INTO pipelines (id, workspace_id, name, status, environment, owner_id, drafts)
            VALUES (:id, :wid, :name, :status, :env, :owner_id, :drafts)
        """), {
            "id": pid, "wid": wid, "name": "PBT Test Pipeline",
            "status": "active", "env": "DEV", "owner_id": owner_id,
            "drafts": "[]",
        })

        # Re-enable FK checks
        conn.execute(text("SET session_replication_role = 'origin'"))
        conn.commit()

    yield {"workspace_id": wid, "pipeline_id": pid, "owner_id": owner_id}

    # Cleanup
    with engine.connect() as conn:
        conn.execute(text("SET session_replication_role = 'replica'"))
        conn.execute(text("DELETE FROM pipeline_components WHERE workspace_id = :wid"), {"wid": wid})
        conn.execute(text("DELETE FROM system_runtimes WHERE workspace_id = :wid"), {"wid": wid})
        conn.execute(text("DELETE FROM pipelines WHERE workspace_id = :wid"), {"wid": wid})
        conn.execute(text("DELETE FROM users WHERE workspace_id = :wid"), {"wid": wid})
        conn.execute(text("DELETE FROM workspaces WHERE id = :wid"), {"wid": wid})
        conn.execute(text("SET session_replication_role = 'origin'"))
        conn.commit()


@pytest.fixture()
def db_session(engine, setup_database):
    """Provide a database session for tests. Each test gets a fresh session."""
    connection = engine.connect()
    session = Session(bind=connection)
    yield session
    session.close()
    connection.close()


@pytest.fixture()
def workspace_id(test_workspace_and_pipeline):
    """Return the test workspace ID."""
    return test_workspace_and_pipeline["workspace_id"]


@pytest.fixture()
def pipeline_id(test_workspace_and_pipeline):
    """Return the test pipeline ID."""
    return test_workspace_and_pipeline["pipeline_id"]
