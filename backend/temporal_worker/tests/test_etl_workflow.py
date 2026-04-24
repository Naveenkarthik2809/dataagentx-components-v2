# temporal_worker/tests/test_etl_workflow.py
"""
Property-based tests for ETL Workflow Saga compensation.

# Feature: django-migration, Property 5: Saga Compensation Reverse Order

Tests the pure compensation logic extracted from the Temporal workflow,
verifying that on step failure, compensation runs in reverse completion order.
"""

from hypothesis import given, settings
from hypothesis import strategies as st

from temporal_worker.workflows import run_saga_with_compensation


# ---------------------------------------------------------------------------
# Property 5: Saga Compensation Reverse Order
# **Validates: Requirements 14.4**
# ---------------------------------------------------------------------------


class TestSagaCompensationReverseOrder:
    """Property 5: Saga Compensation Reverse Order

    For any sequence of N successfully completed ETL steps followed by a
    failure at step N+1, the Saga compensation SHALL execute compensation
    activities for the N completed steps in reverse order of their
    completion.
    """

    @given(
        num_steps=st.integers(min_value=1, max_value=20),
        data=st.data(),
    )
    @settings(max_examples=100)
    def test_compensation_executes_in_reverse_order(self, num_steps, data):
        """
        **Validates: Requirements 14.4**

        Generate a random number of steps and a random failure point.
        Verify that compensation is called in reverse order of completion.
        """
        # Pick a failure point: after 0..num_steps-1 successes
        fail_after = data.draw(
            st.integers(min_value=0, max_value=num_steps - 1),
            label="fail_after",
        )

        step_ids = [f"step_{i}" for i in range(num_steps)]
        execution_order = step_ids

        # Track execution count to know when to fail
        call_count = {"n": 0}

        def execute_fn(node_id: str) -> dict:
            idx = call_count["n"]
            call_count["n"] += 1
            if idx == fail_after:
                raise RuntimeError(f"Simulated failure at {node_id}")
            return {"snapshot_for": node_id}

        compensations_called: list[str] = []

        def compensate_fn(node_id: str, snapshot: dict) -> None:
            compensations_called.append(node_id)

        raised = False
        try:
            run_saga_with_compensation(execution_order, execute_fn, compensate_fn)
        except RuntimeError:
            raised = True

        assert raised, "Expected RuntimeError from simulated failure"

        # The steps that completed successfully are those before the failure point
        completed_steps = step_ids[:fail_after]

        # Compensation should be called for exactly the completed steps
        assert len(compensations_called) == len(completed_steps), (
            f"Expected {len(completed_steps)} compensations, "
            f"got {len(compensations_called)}"
        )

        # Compensation order must be the reverse of completion order
        expected_compensation_order = list(reversed(completed_steps))
        assert compensations_called == expected_compensation_order, (
            f"Compensation order {compensations_called} does not match "
            f"expected reverse order {expected_compensation_order}"
        )

    @given(num_steps=st.integers(min_value=1, max_value=20))
    @settings(max_examples=100)
    def test_no_compensation_when_all_steps_succeed(self, num_steps):
        """
        **Validates: Requirements 14.4**

        When all steps succeed, no compensation should be called.
        """
        step_ids = [f"step_{i}" for i in range(num_steps)]

        def execute_fn(node_id: str) -> dict:
            return {"snapshot_for": node_id}

        compensations_called: list[str] = []

        def compensate_fn(node_id: str, snapshot: dict) -> None:
            compensations_called.append(node_id)

        result = run_saga_with_compensation(step_ids, execute_fn, compensate_fn)

        assert result["status"] == "completed"
        assert result["steps"] == num_steps
        assert compensations_called == [], (
            "No compensation should occur when all steps succeed"
        )

    @given(num_steps=st.integers(min_value=1, max_value=20))
    @settings(max_examples=100)
    def test_failure_at_first_step_means_no_compensation(self, num_steps):
        """
        **Validates: Requirements 14.4**

        When the very first step fails, there are no completed steps to
        compensate, so compensation list should be empty.
        """
        step_ids = [f"step_{i}" for i in range(num_steps)]

        def execute_fn(node_id: str) -> dict:
            raise RuntimeError(f"Immediate failure at {node_id}")

        compensations_called: list[str] = []

        def compensate_fn(node_id: str, snapshot: dict) -> None:
            compensations_called.append(node_id)

        raised = False
        try:
            run_saga_with_compensation(step_ids, execute_fn, compensate_fn)
        except RuntimeError:
            raised = True

        assert raised
        assert compensations_called == [], (
            "No compensation should occur when the first step fails"
        )
