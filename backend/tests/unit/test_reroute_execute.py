"""Unit tests for RerouteComponent.execute() method — pass-through routing logic."""

import os
import tempfile
from dataclasses import dataclass, field
from typing import Any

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
    pre_filter: Any = None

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


def _cond(column: str, operator: str, value: str) -> dict:
    return {
        "id": f"c-{column}-{operator}",
        "left_operand": {"type": "column", "value": column},
        "operator": operator,
        "right_operand": {"type": "value", "value": value},
    }


def _branch(
    branch_id: str,
    label: str,
    conditions: list[dict],
    combinator: str = "and",
    target_node_id: str = "",
    is_else: bool = False,
) -> dict:
    return {
        "id": branch_id,
        "label": label,
        "conditions": conditions,
        "combinator": combinator,
        "target_node_id": target_node_id,
        "is_else": is_else,
    }


def _write_parquet(path: str, data: dict) -> str:
    df = pl.DataFrame(data)
    df.write_parquet(path)
    return path


# ─── Tests ────────────────────────────────────────────────────────────────────


class TestReroutePassThrough:
    """Test that RerouteComponent.execute() passes input through unchanged."""

    @pytest.mark.asyncio
    async def test_passes_input_artifact_through(self, component, tmp_dir):
        """Execute returns the same input artifact as output (pass-through)."""
        input_path = _write_parquet(
            os.path.join(tmp_dir, "input.parquet"),
            {"name": ["Alice", "Bob", "Charlie"], "age": [25, 35, 45]},
        )

        config = {
            "node_id": "reroute-1",
            "branches": [
                _branch("b1", "Young", [_cond("age", "lt", "30")], target_node_id="node-A"),
                _branch("b2", "Old", [_cond("age", "gte", "30")], target_node_id="node-B"),
            ],
        }
        context = FakeExecutionContext(
            input_artifacts=[input_path],
            intermediate_dir=tmp_dir,
        )

        result = await component.execute(config, context)

        assert result.status == "success"
        # Pass-through: output artifact is the SAME as input
        assert result.output_artifacts == [input_path]

    @pytest.mark.asyncio
    async def test_returns_routing_metadata(self, component, tmp_dir):
        """Execute returns branch_conditions metadata for the orchestrator."""
        input_path = _write_parquet(
            os.path.join(tmp_dir, "input.parquet"),
            {"status": ["active", "inactive"]},
        )

        config = {
            "node_id": "reroute-2",
            "branches": [
                _branch("b1", "Active", [_cond("status", "eq", "active")], target_node_id="node-A"),
                _branch("else", "Else", [], target_node_id="node-B", is_else=True),
            ],
        }
        context = FakeExecutionContext(
            input_artifacts=[input_path],
            intermediate_dir=tmp_dir,
        )

        result = await component.execute(config, context)

        assert result.status == "success"
        assert result.metadata["is_reroute_passthrough"] is True
        assert result.metadata["routing_mode"] == "inclusive"
        assert "branch_conditions" in result.metadata

        branch_conditions = result.metadata["branch_conditions"]
        # Branch for node-A should have the condition
        assert "node-A" in branch_conditions
        assert branch_conditions["node-A"]["conditions"] == [_cond("status", "eq", "active")]
        # Else branch for node-B
        assert "node-B" in branch_conditions
        assert branch_conditions["node-B"]["is_else"] is True

    @pytest.mark.asyncio
    async def test_else_branch_has_negate_branches(self, component, tmp_dir):
        """Else branch includes negate_branches for computing the negation filter."""
        input_path = _write_parquet(
            os.path.join(tmp_dir, "input.parquet"),
            {"x": [1, 2, 3]},
        )

        config = {
            "node_id": "reroute-3",
            "branches": [
                _branch("b1", "Low", [_cond("x", "lt", "2")], target_node_id="node-A"),
                _branch("b2", "High", [_cond("x", "gte", "2")], target_node_id="node-B"),
                _branch("else", "Else", [], target_node_id="node-C", is_else=True),
            ],
        }
        context = FakeExecutionContext(
            input_artifacts=[input_path],
            intermediate_dir=tmp_dir,
        )

        result = await component.execute(config, context)

        assert result.status == "success"
        else_config = result.metadata["branch_conditions"]["node-C"]
        assert else_config["is_else"] is True
        assert len(else_config["negate_branches"]) == 2

    @pytest.mark.asyncio
    async def test_empty_input_artifacts_returns_failed(self, component, tmp_dir):
        """Execute fails when no input artifacts are provided."""
        config = {"node_id": "reroute-4", "branches": []}
        context = FakeExecutionContext(
            input_artifacts=[],
            intermediate_dir=tmp_dir,
        )

        result = await component.execute(config, context)
        assert result.status == "failed"
        assert "input artifact" in result.error.lower()

    @pytest.mark.asyncio
    async def test_branch_without_target_is_skipped(self, component, tmp_dir):
        """Branches with no target_node_id are skipped in metadata."""
        input_path = _write_parquet(
            os.path.join(tmp_dir, "input.parquet"),
            {"val": [1]},
        )

        config = {
            "node_id": "reroute-5",
            "branches": [
                _branch("b1", "Assigned", [_cond("val", "eq", "1")], target_node_id="node-X"),
                _branch("b2", "Unassigned", [_cond("val", "eq", "2")], target_node_id=""),
            ],
        }
        context = FakeExecutionContext(
            input_artifacts=[input_path],
            intermediate_dir=tmp_dir,
        )

        result = await component.execute(config, context)

        assert result.status == "success"
        branch_conditions = result.metadata["branch_conditions"]
        assert "node-X" in branch_conditions
        # Empty target_node_id should be skipped
        assert "" not in branch_conditions

    @pytest.mark.asyncio
    async def test_table_ref_input_passes_through(self, component, tmp_dir):
        """Table reference inputs are passed through (runtime path)."""
        config = {
            "node_id": "reroute-6",
            "branches": [
                _branch("b1", "Active", [_cond("status", "eq", "active")], target_node_id="node-A"),
            ],
        }
        context = FakeExecutionContext(
            input_artifacts=["table_ref::my_schema.my_table"],
            intermediate_dir=tmp_dir,
        )

        result = await component.execute(config, context)

        assert result.status == "success"
        assert result.output_artifacts == ["table_ref::my_schema.my_table"]
        assert result.metadata["is_reroute_passthrough"] is True


class TestRerouteSqlWhereBuilder:
    """Test the static SQL WHERE clause builder."""

    def test_simple_eq_condition(self):
        """Builds correct SQL for a simple equality condition."""
        conditions = [_cond("status", "eq", "active")]
        sql = RerouteComponent.build_sql_where(conditions, "and")
        assert sql == '"status" = \'active\''

    def test_numeric_condition(self):
        """Numeric values are not quoted."""
        conditions = [_cond("age", "gt", "30")]
        sql = RerouteComponent.build_sql_where(conditions, "and")
        assert sql == '"age" > 30'

    def test_multiple_conditions_and(self):
        """Multiple conditions are joined with AND."""
        conditions = [
            _cond("age", "gt", "18"),
            _cond("status", "eq", "active"),
        ]
        sql = RerouteComponent.build_sql_where(conditions, "and")
        assert " AND " in sql
        assert '"age" > 18' in sql
        assert "\"status\" = 'active'" in sql

    def test_multiple_conditions_or(self):
        """Multiple conditions are joined with OR."""
        conditions = [
            _cond("city", "eq", "NY"),
            _cond("city", "eq", "LA"),
        ]
        sql = RerouteComponent.build_sql_where(conditions, "or")
        assert " OR " in sql

    def test_is_null_operator(self):
        """IS NULL unary operator."""
        conditions = [{"left_operand": {"type": "column", "value": "email"}, "operator": "is_null"}]
        sql = RerouteComponent.build_sql_where(conditions, "and")
        assert sql == '"email" IS NULL'

    def test_contains_operator(self):
        """CONTAINS uses LIKE pattern."""
        conditions = [_cond("name", "contains", "john")]
        sql = RerouteComponent.build_sql_where(conditions, "and")
        assert "LIKE" in sql
        assert "'john'" in sql

    def test_empty_conditions_returns_empty(self):
        """No conditions returns empty string."""
        sql = RerouteComponent.build_sql_where([], "and")
        assert sql == ""

    def test_else_where_negates_branches(self):
        """Else WHERE clause negates all branch conditions."""
        negate_branches = [
            {"conditions": [_cond("x", "eq", "1")], "combinator": "and"},
            {"conditions": [_cond("y", "gt", "10")], "combinator": "and"},
        ]
        sql = RerouteComponent.build_else_sql_where(negate_branches)
        assert "NOT" in sql
        assert '"x" = 1' in sql or '"x"' in sql
        assert '"y" > 10' in sql or '"y"' in sql


class TestReroutePolarsFilterBuilder:
    """Test the static Polars filter builder."""

    def test_simple_eq_filter(self):
        """Builds correct Polars filter for equality."""
        df = pl.DataFrame({"status": ["active", "inactive", "active"]})
        conditions = [_cond("status", "eq", "active")]
        polars_filter = RerouteComponent.build_polars_filter(conditions, "and")

        assert polars_filter is not None
        filtered = df.filter(polars_filter)
        assert len(filtered) == 2

    def test_numeric_gt_filter(self):
        """Builds correct Polars filter for greater-than."""
        df = pl.DataFrame({"age": [20, 30, 40, 50]})
        conditions = [_cond("age", "gt", "30")]
        polars_filter = RerouteComponent.build_polars_filter(conditions, "and")

        assert polars_filter is not None
        filtered = df.filter(polars_filter)
        assert len(filtered) == 2  # 40, 50

    def test_and_combinator(self):
        """AND combinator requires all conditions to match."""
        df = pl.DataFrame({"x": [1, 2, 3, 4, 5], "y": [10, 20, 30, 40, 50]})
        conditions = [_cond("x", "gt", "2"), _cond("y", "lt", "40")]
        polars_filter = RerouteComponent.build_polars_filter(conditions, "and")

        filtered = df.filter(polars_filter)
        assert len(filtered) == 1  # x=3, y=30

    def test_or_combinator(self):
        """OR combinator matches if any condition is true."""
        df = pl.DataFrame({"x": [1, 2, 3, 4, 5]})
        conditions = [_cond("x", "eq", "1"), _cond("x", "eq", "5")]
        polars_filter = RerouteComponent.build_polars_filter(conditions, "or")

        filtered = df.filter(polars_filter)
        assert len(filtered) == 2  # 1, 5

    def test_else_filter_negates(self):
        """Else filter returns records not matching any branch."""
        df = pl.DataFrame({"status": ["active", "inactive", "pending"]})

        negate_branches = [
            {"conditions": [_cond("status", "eq", "active")], "combinator": "and"},
        ]
        polars_filter = RerouteComponent.build_polars_else_filter(negate_branches)

        assert polars_filter is not None
        filtered = df.filter(polars_filter)
        assert len(filtered) == 2  # inactive, pending

    def test_empty_conditions_returns_none(self):
        """No conditions returns None (no filter)."""
        result = RerouteComponent.build_polars_filter([], "and")
        assert result is None
