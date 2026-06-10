"""Unit tests for RerouteComponent condition compilation and evaluation."""

import pytest

from app.services.pipelines.components.kinds.logic.reroute import RerouteComponent


@pytest.fixture
def component():
    """Return a fresh RerouteComponent instance."""
    return RerouteComponent()


# ─── Helper Factories ─────────────────────────────────────────────────────────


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


# ─── _compile_conditions Tests ────────────────────────────────────────────────


class TestCompileConditions:
    """Tests for _compile_conditions method."""

    def test_compiles_single_branch(self, component):
        branches = [_branch("b1", "Branch 1", [_cond("age", "gt", "18")])]
        compiled = component._compile_conditions(branches)

        assert "b1" in compiled
        assert callable(compiled["b1"]["evaluator"])
        assert compiled["b1"]["branch"] == branches[0]

    def test_compiles_multiple_branches(self, component):
        branches = [
            _branch("b1", "High", [_cond("score", "gte", "90")]),
            _branch("b2", "Low", [_cond("score", "lt", "50")]),
        ]
        compiled = component._compile_conditions(branches)

        assert len(compiled) == 2
        assert "b1" in compiled
        assert "b2" in compiled

    def test_raises_on_missing_operator(self, component):
        bad_cond = {
            "id": "c1",
            "left_operand": {"type": "column", "value": "name"},
            "operator": "",
            "right_operand": {"type": "value", "value": "hello"},
        }
        branches = [_branch("b1", "Bad Branch", [bad_cond])]

        with pytest.raises(ValueError, match="Bad Branch"):
            component._compile_conditions(branches)

    def test_raises_on_invalid_operator(self, component):
        bad_cond = _cond("age", "invalid_op", "10")
        branches = [_branch("b1", "Bad Op", [bad_cond])]

        with pytest.raises(ValueError, match="Bad Op"):
            component._compile_conditions(branches)

    def test_raises_on_empty_conditions(self, component):
        branches = [_branch("b1", "Empty", [])]

        with pytest.raises(ValueError, match="Empty"):
            component._compile_conditions(branches)

    def test_raises_on_missing_right_operand_for_binary_op(self, component):
        bad_cond = {
            "id": "c1",
            "left_operand": {"type": "column", "value": "age"},
            "operator": "eq",
            "right_operand": None,
        }
        branches = [_branch("b1", "Missing Right", [bad_cond])]

        with pytest.raises(ValueError, match="Missing Right"):
            component._compile_conditions(branches)


# ─── _build_evaluator Tests ──────────────────────────────────────────────────


class TestBuildEvaluator:
    """Tests for _build_evaluator method."""

    def test_single_eq_condition(self, component):
        conditions = [_cond("status", "eq", "active")]
        evaluator = component._build_evaluator(conditions, "and")

        assert evaluator({"status": "active"}) is True
        assert evaluator({"status": "inactive"}) is False

    def test_single_neq_condition(self, component):
        conditions = [_cond("status", "neq", "inactive")]
        evaluator = component._build_evaluator(conditions, "and")

        assert evaluator({"status": "active"}) is True
        assert evaluator({"status": "inactive"}) is False

    def test_gt_operator(self, component):
        conditions = [_cond("age", "gt", "18")]
        evaluator = component._build_evaluator(conditions, "and")

        assert evaluator({"age": 25}) is True
        assert evaluator({"age": 18}) is False
        assert evaluator({"age": 10}) is False

    def test_lt_operator(self, component):
        conditions = [_cond("age", "lt", "18")]
        evaluator = component._build_evaluator(conditions, "and")

        assert evaluator({"age": 10}) is True
        assert evaluator({"age": 18}) is False
        assert evaluator({"age": 25}) is False

    def test_gte_operator(self, component):
        conditions = [_cond("age", "gte", "18")]
        evaluator = component._build_evaluator(conditions, "and")

        assert evaluator({"age": 18}) is True
        assert evaluator({"age": 25}) is True
        assert evaluator({"age": 17}) is False

    def test_lte_operator(self, component):
        conditions = [_cond("age", "lte", "18")]
        evaluator = component._build_evaluator(conditions, "and")

        assert evaluator({"age": 18}) is True
        assert evaluator({"age": 10}) is True
        assert evaluator({"age": 25}) is False

    def test_contains_operator(self, component):
        conditions = [_cond("name", "contains", "john")]
        evaluator = component._build_evaluator(conditions, "and")

        assert evaluator({"name": "john doe"}) is True
        assert evaluator({"name": "jane doe"}) is False

    def test_in_operator(self, component):
        conditions = [_cond("status", "in", "active,pending")]
        evaluator = component._build_evaluator(conditions, "and")

        assert evaluator({"status": "active"}) is True
        assert evaluator({"status": "pending"}) is True
        assert evaluator({"status": "inactive"}) is False

    def test_is_null_operator(self, component):
        conditions = [_cond("email", "is_null")]
        evaluator = component._build_evaluator(conditions, "and")

        assert evaluator({"email": None}) is True
        assert evaluator({"email": "test@example.com"}) is False

    def test_is_not_null_operator(self, component):
        conditions = [_cond("email", "is_not_null")]
        evaluator = component._build_evaluator(conditions, "and")

        assert evaluator({"email": "test@example.com"}) is True
        assert evaluator({"email": None}) is False

    def test_and_combinator(self, component):
        conditions = [
            _cond("age", "gte", "18", cond_id="c1"),
            _cond("status", "eq", "active", cond_id="c2"),
        ]
        evaluator = component._build_evaluator(conditions, "and")

        assert evaluator({"age": 25, "status": "active"}) is True
        assert evaluator({"age": 25, "status": "inactive"}) is False
        assert evaluator({"age": 10, "status": "active"}) is False

    def test_or_combinator(self, component):
        conditions = [
            _cond("age", "gte", "65", cond_id="c1"),
            _cond("status", "eq", "vip", cond_id="c2"),
        ]
        evaluator = component._build_evaluator(conditions, "or")

        assert evaluator({"age": 70, "status": "regular"}) is True
        assert evaluator({"age": 30, "status": "vip"}) is True
        assert evaluator({"age": 70, "status": "vip"}) is True
        assert evaluator({"age": 30, "status": "regular"}) is False

    def test_raises_on_empty_conditions(self, component):
        with pytest.raises(ValueError, match="no conditions"):
            component._build_evaluator([], "and")

    def test_raises_on_missing_left_operand(self, component):
        conditions = [{"id": "c1", "operator": "eq", "right_operand": {"type": "value", "value": "x"}}]
        with pytest.raises(ValueError, match="missing a left operand"):
            component._build_evaluator(conditions, "and")


# ─── _evaluate_record Tests ──────────────────────────────────────────────────


class TestEvaluateRecord:
    """Tests for _evaluate_record method."""

    def test_returns_true_for_matching_record(self, component):
        conditions = [_cond("status", "eq", "active")]
        evaluator = component._build_evaluator(conditions, "and")

        result = component._evaluate_record({"status": "active"}, evaluator)
        assert result is True

    def test_returns_false_for_non_matching_record(self, component):
        conditions = [_cond("status", "eq", "active")]
        evaluator = component._build_evaluator(conditions, "and")

        result = component._evaluate_record({"status": "inactive"}, evaluator)
        assert result is False

    def test_raises_key_error_for_missing_column(self, component):
        conditions = [_cond("nonexistent_col", "eq", "value")]
        evaluator = component._build_evaluator(conditions, "and")

        with pytest.raises(KeyError):
            component._evaluate_record({"other_col": "value"}, evaluator)

    def test_null_comparison_with_gt(self, component):
        """Null values should return False for comparison operators."""
        conditions = [_cond("age", "gt", "18")]
        evaluator = component._build_evaluator(conditions, "and")

        result = component._evaluate_record({"age": None}, evaluator)
        assert result is False

    def test_contains_with_null_left(self, component):
        """Contains with null left operand should return False."""
        conditions = [_cond("name", "contains", "test")]
        evaluator = component._build_evaluator(conditions, "and")

        result = component._evaluate_record({"name": None}, evaluator)
        assert result is False
