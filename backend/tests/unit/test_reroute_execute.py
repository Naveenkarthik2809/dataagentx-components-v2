"""Unit tests for RerouteComponent.execute() method — inclusive routing logic."""

import os
import tempfile
from dataclasses import dataclass, field
from typing import Any
from unittest.mock import patch

import pytest

import polars as pl

from app.services.pipelines.components.kinds.logic.reroute import RerouteComponent


# ─── Fixtures ─────────────────────────────────────────────────────────────────


@dataclass
class FakeExecutionContext:
    """Mimics ComponentExecutionContext for testing."""

    pipeline_id: str = "pipe-1"
    run_id: str = "run-123"
    workspace_id: str = "ws-1"
    runtime_type: str = "local"
    runtime_config: dict = field(default_factory=dict)
    intermediate_dir: str = ""
    input_artifacts: list = field(default_factory=list)
    node_id: str = "reroute-node-1"
    node_name: str = "Reroute"
    is_dry_run: bool = False
    db: Any = None

    def __post_init__(self):
        if not self.intermediate_dir:
            self.intermediate_dir = tempfile.mkdtemp()

    def output_path(self, node_id: str, suffix: str = "") -> str:
        safe_id = node_id.replace("::", "_").replace("/", "_")
        name = f"test_{safe_id}{suffix}.parquet"
        return os.path.join(self.intermediate_dir, name)


@pytest.fixture
def component():
    return RerouteComponent()


@pytest.fixture
def tmp_dir():
    return tempfile.mkdtemp()


def _write_test_parquet(path: str, data: dict) -> str:
    """Write test data to a parquet file and return the path."""
    df = pl.DataFrame(data)
    df.write_parquet(path)
    return path


def _cond(left_col: str, operator: str, right_val=None, cond_id: str = "c1"):
    """Build a condition expression dict."""
    expr = {
        "id": cond_id,
        "left_operand": {"type": "column", "value": left_col},
        "operator": operator,
    }
    if right_val is not None:
        expr["right_operand"] = {"type": "value", "value": right_val}
    else:
        expr["right_operand"] = None
    return expr


def _branch(branch_id: str, label: str, conditions: list, combinator: str = "and"):
    """Build a branch config dict."""
    return {
        "id": branch_id,
        "label": label,
        "conditions": conditions,
        "combinator": combinator,
    }


# ─── Execute Tests ────────────────────────────────────────────────────────────


class TestExecuteInclusive:
    """Tests for execute() method with inclusive routing."""

    @pytest.mark.asyncio
    async def test_routes_matching_records_to_correct_branches(self, component, tmp_dir):
        """Records matching a branch condition are routed to that branch."""
        input_path = os.path.join(tmp_dir, "input.parquet")
        _write_test_parquet(input_path, {
            "status": ["active", "inactive", "active", "pending"],
            "age": [25, 30, 17, 40],
        })

        config = {
            "node_id": "reroute-1",
            "branches": [
                _branch("b1", "Active Users", [_cond("status", "eq", "active")]),
                _branch("b2", "Adults", [_cond("age", "gte", "18")]),
            ],
        }
        context = FakeExecutionContext(
            input_artifacts=[input_path],
            intermediate_dir=tmp_dir,
        )

        result = await component.execute(config, context)

        assert result.is_success
        assert result.metadata["routing_mode"] == "inclusive"
        # "active" + age 25 matches both b1 and b2
        # "inactive" + age 30 matches b2 only
        # "active" + age 17 matches b1 only
        # "pending" + age 40 matches b2 only
        assert result.metadata["branch_counts"]["b1"] == 2  # row 0 and 2
        assert result.metadata["branch_counts"]["b2"] == 3  # row 0, 1, and 3
        assert result.metadata["branch_counts"]["else"] == 0

    @pytest.mark.asyncio
    async def test_unmatched_records_route_to_else(self, component, tmp_dir):
        """Records matching no branch go to the default 'else' branch."""
        input_path = os.path.join(tmp_dir, "input.parquet")
        _write_test_parquet(input_path, {
            "status": ["active", "inactive", "pending"],
            "value": [100, 50, 10],
        })

        config = {
            "node_id": "reroute-2",
            "branches": [
                _branch("b1", "High Value Active", [
                    _cond("status", "eq", "active", cond_id="c1"),
                    _cond("value", "gt", "80", cond_id="c2"),
                ]),
            ],
        }
        context = FakeExecutionContext(
            input_artifacts=[input_path],
            intermediate_dir=tmp_dir,
        )

        result = await component.execute(config, context)

        assert result.is_success
        # Only first row (active, 100) matches both conditions with AND
        assert result.metadata["branch_counts"]["b1"] == 1
        assert result.metadata["branch_counts"]["else"] == 2

    @pytest.mark.asyncio
    async def test_record_matching_multiple_branches_routed_to_all(self, component, tmp_dir):
        """A record satisfying multiple branches is sent to ALL of them (inclusive)."""
        input_path = os.path.join(tmp_dir, "input.parquet")
        _write_test_parquet(input_path, {
            "score": [95, 60, 30],
        })

        config = {
            "node_id": "reroute-3",
            "branches": [
                _branch("b1", "High Score", [_cond("score", "gte", "90")]),
                _branch("b2", "Above Average", [_cond("score", "gte", "50")]),
            ],
        }
        context = FakeExecutionContext(
            input_artifacts=[input_path],
            intermediate_dir=tmp_dir,
        )

        result = await component.execute(config, context)

        assert result.is_success
        # score=95 matches both b1 and b2
        # score=60 matches b2 only
        # score=30 matches neither → else
        assert result.metadata["branch_counts"]["b1"] == 1
        assert result.metadata["branch_counts"]["b2"] == 2
        assert result.metadata["branch_counts"]["else"] == 1

    @pytest.mark.asyncio
    async def test_matched_record_not_routed_to_else(self, component, tmp_dir):
        """If a record matches at least one branch, it does NOT go to else."""
        input_path = os.path.join(tmp_dir, "input.parquet")
        _write_test_parquet(input_path, {
            "category": ["A", "B", "C"],
        })

        config = {
            "node_id": "reroute-4",
            "branches": [
                _branch("b1", "Category A", [_cond("category", "eq", "A")]),
            ],
        }
        context = FakeExecutionContext(
            input_artifacts=[input_path],
            intermediate_dir=tmp_dir,
        )

        result = await component.execute(config, context)

        assert result.is_success
        assert result.metadata["branch_counts"]["b1"] == 1
        assert result.metadata["branch_counts"]["else"] == 2

    @pytest.mark.asyncio
    async def test_missing_column_treats_condition_as_not_satisfied(self, component, tmp_dir):
        """Missing columns should treat condition as not satisfied and log a warning."""
        input_path = os.path.join(tmp_dir, "input.parquet")
        _write_test_parquet(input_path, {
            "name": ["Alice", "Bob"],
        })

        config = {
            "node_id": "reroute-5",
            "branches": [
                _branch("b1", "Age Check", [_cond("age", "gt", "18")]),
            ],
        }
        context = FakeExecutionContext(
            input_artifacts=[input_path],
            intermediate_dir=tmp_dir,
        )

        result = await component.execute(config, context)

        assert result.is_success
        # "age" column doesn't exist → condition not satisfied → all go to else
        assert result.metadata["branch_counts"]["b1"] == 0
        assert result.metadata["branch_counts"]["else"] == 2

    @pytest.mark.asyncio
    async def test_syntax_error_returns_failed_with_branch_id(self, component, tmp_dir):
        """Syntax errors in branch conditions return ComponentResult.failed()."""
        input_path = os.path.join(tmp_dir, "input.parquet")
        _write_test_parquet(input_path, {"col": [1, 2, 3]})

        config = {
            "node_id": "reroute-6",
            "branches": [
                _branch("b1", "Bad Branch", [
                    {"id": "c1", "left_operand": {"type": "column", "value": "col"},
                     "operator": "invalid_op", "right_operand": {"type": "value", "value": "1"}},
                ]),
            ],
        }
        context = FakeExecutionContext(
            input_artifacts=[input_path],
            intermediate_dir=tmp_dir,
        )

        result = await component.execute(config, context)

        assert result.is_failed
        assert "Bad Branch" in result.error

    @pytest.mark.asyncio
    async def test_writes_parquet_artifacts_per_branch(self, component, tmp_dir):
        """Each branch gets its own output parquet file."""
        input_path = os.path.join(tmp_dir, "input.parquet")
        _write_test_parquet(input_path, {
            "x": [1, 2, 3],
        })

        config = {
            "node_id": "reroute-7",
            "branches": [
                _branch("b1", "Branch 1", [_cond("x", "eq", "1")]),
                _branch("b2", "Branch 2", [_cond("x", "eq", "2")]),
            ],
        }
        context = FakeExecutionContext(
            input_artifacts=[input_path],
            intermediate_dir=tmp_dir,
        )

        result = await component.execute(config, context)

        assert result.is_success
        # 3 output artifacts: b1, b2, else
        assert len(result.output_artifacts) == 3
        for artifact_path in result.output_artifacts:
            assert os.path.exists(artifact_path)
            # Verify they're valid parquet files
            df = pl.read_parquet(artifact_path)
            assert "x" in df.columns

    @pytest.mark.asyncio
    async def test_empty_input_artifacts_returns_failed(self, component, tmp_dir):
        """Execute fails when no input artifacts are provided."""
        config = {"node_id": "reroute-8", "branches": []}
        context = FakeExecutionContext(
            input_artifacts=[],
            intermediate_dir=tmp_dir,
        )

        result = await component.execute(config, context)

        assert result.is_failed
        assert "input artifact" in result.error.lower()

    @pytest.mark.asyncio
    async def test_nonexistent_input_returns_failed(self, component, tmp_dir):
        """Execute fails when input file doesn't exist."""
        config = {"node_id": "reroute-9", "branches": []}
        context = FakeExecutionContext(
            input_artifacts=["/nonexistent/path.parquet"],
            intermediate_dir=tmp_dir,
        )

        result = await component.execute(config, context)

        assert result.is_failed
        assert "not found" in result.error.lower()

    @pytest.mark.asyncio
    async def test_metrics_contain_expected_fields(self, component, tmp_dir):
        """Result metrics include row_count, duration_ms, and branch_count."""
        input_path = os.path.join(tmp_dir, "input.parquet")
        _write_test_parquet(input_path, {"val": [1, 2, 3, 4, 5]})

        config = {
            "node_id": "reroute-10",
            "branches": [
                _branch("b1", "Branch 1", [_cond("val", "gt", "3")]),
            ],
        }
        context = FakeExecutionContext(
            input_artifacts=[input_path],
            intermediate_dir=tmp_dir,
        )

        result = await component.execute(config, context)

        assert result.is_success
        assert result.metrics["row_count"] == 5
        assert result.metrics["input_row_count"] == 5
        assert result.metrics["branch_count"] == 2  # 1 user + else
        assert "duration_ms" in result.metrics
        assert result.metrics["total_routed_records"] == 5

    @pytest.mark.asyncio
    async def test_routing_metadata_contains_branch_artifacts(self, component, tmp_dir):
        """Metadata includes mapping of branch_id to output file path."""
        input_path = os.path.join(tmp_dir, "input.parquet")
        _write_test_parquet(input_path, {"col": [1]})

        config = {
            "node_id": "reroute-11",
            "branches": [
                _branch("b1", "Only Branch", [_cond("col", "eq", "1")]),
            ],
        }
        context = FakeExecutionContext(
            input_artifacts=[input_path],
            intermediate_dir=tmp_dir,
        )

        result = await component.execute(config, context)

        assert result.is_success
        assert "branch_artifacts" in result.metadata
        assert "b1" in result.metadata["branch_artifacts"]
        assert "else" in result.metadata["branch_artifacts"]
