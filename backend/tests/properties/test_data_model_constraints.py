"""
Property-based tests for data model constraints.

Tests database-level constraints on pipeline_components and system_runtimes models
using Hypothesis to generate random inputs and verify constraint enforcement.

**Validates: Requirements 2.4, 4.2, 4.3, 4.4**
"""

import uuid

import pytest
from hypothesis import given, settings, HealthCheck, assume
from hypothesis import strategies as st
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError


# ─── Strategies ───────────────────────────────────────────────────────────────

# Strategy for valid node_id strings (printable, no NUL bytes)
node_id_strategy = st.text(
    alphabet=st.characters(
        whitelist_categories=("L", "N", "P", "S"),
        blacklist_characters="\x00",
    ),
    min_size=1,
    max_size=50,
)

# Strategy for valid runtime names (printable, no NUL bytes)
runtime_name_strategy = st.text(
    alphabet=st.characters(
        whitelist_categories=("L", "N", "P", "S"),
        blacklist_characters="\x00",
    ),
    min_size=1,
    max_size=100,
)

# Strategy for INVALID runtime_type values (anything NOT in the allowed set)
VALID_RUNTIME_TYPES = {"snowflake", "databricks", "dataagentx"}
invalid_runtime_type_strategy = st.text(
    alphabet=st.characters(
        whitelist_categories=("L", "N"),
        blacklist_characters="\x00",
    ),
    min_size=1,
    max_size=30,
).filter(lambda x: x not in VALID_RUNTIME_TYPES)

# Strategy for INVALID status values (anything NOT in the allowed set)
VALID_STATUSES = {"active", "inactive", "error"}
invalid_status_strategy = st.text(
    alphabet=st.characters(
        whitelist_categories=("L", "N"),
        blacklist_characters="\x00",
    ),
    min_size=1,
    max_size=30,
).filter(lambda x: x not in VALID_STATUSES)


# ─── Property 2: Pipeline component uniqueness ───────────────────────────────


class TestPipelineComponentUniqueness:
    """
    **Validates: Requirements 2.4**

    Property 2: For any workspace, pipeline, and node_id combination,
    attempting to create a second non-deleted component record with the same
    (workspace_id, pipeline_id, node_id) SHALL be rejected.
    """

    @given(node_id=node_id_strategy)
    @settings(max_examples=100, suppress_health_check=[HealthCheck.function_scoped_fixture])
    def test_duplicate_pipeline_component_rejected(
        self, node_id, db_session, workspace_id, pipeline_id
    ):
        """
        Generate random node_id values and verify that inserting a duplicate
        (workspace_id, pipeline_id, node_id) tuple is rejected by the database.
        """
        # Use a SAVEPOINT so each hypothesis example is isolated
        savepoint = db_session.begin_nested()
        try:
            comp_id_1 = uuid.uuid4()
            comp_id_2 = uuid.uuid4()

            # Insert first component — should succeed
            db_session.execute(text("""
                INSERT INTO pipeline_components
                    (id, workspace_id, pipeline_id, node_id, language, config)
                VALUES (:id, :wid, :pid, :nid, 'sql', '{}')
            """), {
                "id": comp_id_1, "wid": workspace_id,
                "pid": pipeline_id, "nid": node_id,
            })
            db_session.flush()

            # Insert duplicate — should raise IntegrityError
            with pytest.raises(IntegrityError) as exc_info:
                db_session.execute(text("""
                    INSERT INTO pipeline_components
                        (id, workspace_id, pipeline_id, node_id, language, config)
                    VALUES (:id, :wid, :pid, :nid, 'sql', '{}')
                """), {
                    "id": comp_id_2, "wid": workspace_id,
                    "pid": pipeline_id, "nid": node_id,
                })
                db_session.flush()

            # Verify it's the uniqueness constraint that was violated
            assert "uq_pipeline_components_node" in str(exc_info.value)
        finally:
            savepoint.rollback()


# ─── Property 5: System runtime constraint validation ─────────────────────────


class TestSystemRuntimeConstraintValidation:
    """
    **Validates: Requirements 4.3, 4.4**

    Property 5: For any string value not in {snowflake, databricks, dataagentx}
    used as runtime_type, or for any string value not in {active, inactive, error}
    used as status, the system SHALL reject the record creation.
    """

    @given(invalid_type=invalid_runtime_type_strategy)
    @settings(max_examples=100, suppress_health_check=[HealthCheck.function_scoped_fixture])
    def test_invalid_runtime_type_rejected(
        self, invalid_type, db_session, workspace_id
    ):
        """
        Generate random invalid runtime_type values and verify that the
        CHECK constraint rejects them.
        """
        savepoint = db_session.begin_nested()
        try:
            runtime_id = uuid.uuid4()

            with pytest.raises(IntegrityError) as exc_info:
                db_session.execute(text("""
                    INSERT INTO system_runtimes
                        (id, workspace_id, name, runtime_type, config, status)
                    VALUES (:id, :wid, :name, :rt, '{}', 'active')
                """), {
                    "id": runtime_id, "wid": workspace_id,
                    "name": f"runtime-{runtime_id.hex[:8]}",
                    "rt": invalid_type,
                })
                db_session.flush()

            # Verify it's the check constraint that was violated
            assert "ck_system_runtimes_type" in str(exc_info.value)
        finally:
            savepoint.rollback()

    @given(invalid_status=invalid_status_strategy)
    @settings(max_examples=100, suppress_health_check=[HealthCheck.function_scoped_fixture])
    def test_invalid_status_rejected(
        self, invalid_status, db_session, workspace_id
    ):
        """
        Generate random invalid status values and verify that the
        CHECK constraint rejects them.
        """
        savepoint = db_session.begin_nested()
        try:
            runtime_id = uuid.uuid4()

            with pytest.raises(IntegrityError) as exc_info:
                db_session.execute(text("""
                    INSERT INTO system_runtimes
                        (id, workspace_id, name, runtime_type, config, status)
                    VALUES (:id, :wid, :name, 'snowflake', '{}', :status)
                """), {
                    "id": runtime_id, "wid": workspace_id,
                    "name": f"runtime-{runtime_id.hex[:8]}",
                    "status": invalid_status,
                })
                db_session.flush()

            # Verify it's the check constraint that was violated
            assert "ck_system_runtimes_status" in str(exc_info.value)
        finally:
            savepoint.rollback()


# ─── Property 6: System runtime name uniqueness ──────────────────────────────


class TestSystemRuntimeNameUniqueness:
    """
    **Validates: Requirements 4.2**

    Property 6: For any workspace and runtime name combination, attempting to
    create a second non-deleted system runtime record with the same
    (workspace_id, name) SHALL be rejected.
    """

    @given(name=runtime_name_strategy)
    @settings(max_examples=100, suppress_health_check=[HealthCheck.function_scoped_fixture])
    def test_duplicate_runtime_name_rejected(
        self, name, db_session, workspace_id
    ):
        """
        Generate random (workspace_id, name) tuples and verify that
        duplicate insertion is rejected by the unique constraint.
        """
        savepoint = db_session.begin_nested()
        try:
            runtime_id_1 = uuid.uuid4()
            runtime_id_2 = uuid.uuid4()

            # Insert first runtime — should succeed
            db_session.execute(text("""
                INSERT INTO system_runtimes
                    (id, workspace_id, name, runtime_type, config, status)
                VALUES (:id, :wid, :name, 'snowflake', '{}', 'active')
            """), {
                "id": runtime_id_1, "wid": workspace_id, "name": name,
            })
            db_session.flush()

            # Insert duplicate name in same workspace — should raise IntegrityError
            with pytest.raises(IntegrityError) as exc_info:
                db_session.execute(text("""
                    INSERT INTO system_runtimes
                        (id, workspace_id, name, runtime_type, config, status)
                    VALUES (:id, :wid, :name, 'databricks', '{}', 'active')
                """), {
                    "id": runtime_id_2, "wid": workspace_id, "name": name,
                })
                db_session.flush()

            # Verify it's the uniqueness constraint that was violated
            assert "uq_system_runtimes_name" in str(exc_info.value)
        finally:
            savepoint.rollback()
