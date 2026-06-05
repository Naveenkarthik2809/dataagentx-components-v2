"""Unit tests for PipelineGraph.build_execution_tree() — parallel branch support."""

import pytest

from app.services.pipelines.graph import PipelineGraph


def _make_nodes(ids: list[str]) -> list[dict]:
    """Helper to create node dicts from a list of IDs."""
    return [{"id": nid, "type": "sql"} for nid in ids]


def _make_connections(edges: list[tuple[str, str]]) -> list[dict]:
    """Helper to create connection dicts from edge tuples."""
    return [{"source": src, "target": tgt} for src, tgt in edges]


class TestBuildExecutionTreeLinear:
    """Test linear (no fork) pipelines produce a sequential tree."""

    def test_single_node(self):
        nodes = _make_nodes(["A"])
        graph = PipelineGraph(nodes, [])
        tree = graph.build_execution_tree(exclude_types=set())

        assert tree["type"] == "sequential"
        assert len(tree["steps"]) == 1
        assert tree["steps"][0] == {"type": "step", "node_id": "A"}

    def test_linear_chain(self):
        """A → B → C should produce sequential [A, B, C]."""
        nodes = _make_nodes(["A", "B", "C"])
        connections = _make_connections([("A", "B"), ("B", "C")])
        graph = PipelineGraph(nodes, connections)
        tree = graph.build_execution_tree(exclude_types=set())

        assert tree["type"] == "sequential"
        assert len(tree["steps"]) == 3
        assert tree["steps"][0] == {"type": "step", "node_id": "A"}
        assert tree["steps"][1] == {"type": "step", "node_id": "B"}
        assert tree["steps"][2] == {"type": "step", "node_id": "C"}


class TestBuildExecutionTreeFork:
    """Test forking pipelines produce parallel branches."""

    def test_simple_fork(self):
        """
        A → B
        A → C

        Should produce: sequential [A, parallel [[B], [C]]]
        """
        nodes = _make_nodes(["A", "B", "C"])
        connections = _make_connections([("A", "B"), ("A", "C")])
        graph = PipelineGraph(nodes, connections)
        tree = graph.build_execution_tree(exclude_types=set())

        assert tree["type"] == "sequential"
        assert tree["steps"][0] == {"type": "step", "node_id": "A"}
        parallel = tree["steps"][1]
        assert parallel["type"] == "parallel"
        assert len(parallel["branches"]) == 2

        # Each branch should be a sequential with one step
        branch_node_ids = set()
        for branch in parallel["branches"]:
            assert branch["type"] == "sequential"
            assert len(branch["steps"]) >= 1
            branch_node_ids.add(branch["steps"][0]["node_id"])
        assert branch_node_ids == {"B", "C"}

    def test_three_way_fork(self):
        """
        A → B
        A → C
        A → D

        Should produce: sequential [A, parallel [[B], [C], [D]]]
        """
        nodes = _make_nodes(["A", "B", "C", "D"])
        connections = _make_connections([("A", "B"), ("A", "C"), ("A", "D")])
        graph = PipelineGraph(nodes, connections)
        tree = graph.build_execution_tree(exclude_types=set())

        assert tree["type"] == "sequential"
        assert tree["steps"][0] == {"type": "step", "node_id": "A"}
        parallel = tree["steps"][1]
        assert parallel["type"] == "parallel"
        assert len(parallel["branches"]) == 3

    def test_nested_fork(self):
        """
        A → B → D
        A → B → E
        A → C

        Actually: A → [B, C] where B → [D, E]
        """
        nodes = _make_nodes(["A", "B", "C", "D", "E"])
        connections = _make_connections([
            ("A", "B"), ("A", "C"),
            ("B", "D"), ("B", "E"),
        ])
        graph = PipelineGraph(nodes, connections)
        tree = graph.build_execution_tree(exclude_types=set())

        assert tree["type"] == "sequential"
        assert tree["steps"][0] == {"type": "step", "node_id": "A"}

        # First level fork
        parallel = tree["steps"][1]
        assert parallel["type"] == "parallel"
        assert len(parallel["branches"]) == 2

        # Find the B-branch (which has sub-fork)
        b_branch = None
        c_branch = None
        for branch in parallel["branches"]:
            if branch["steps"][0]["node_id"] == "B":
                b_branch = branch
            elif branch["steps"][0]["node_id"] == "C":
                c_branch = branch

        assert b_branch is not None
        assert c_branch is not None

        # B branch should have: B → parallel [[D], [E]]
        assert b_branch["steps"][0] == {"type": "step", "node_id": "B"}
        sub_parallel = b_branch["steps"][1]
        assert sub_parallel["type"] == "parallel"
        assert len(sub_parallel["branches"]) == 2

        sub_node_ids = set()
        for branch in sub_parallel["branches"]:
            sub_node_ids.add(branch["steps"][0]["node_id"])
        assert sub_node_ids == {"D", "E"}


class TestBuildExecutionTreeWithStartNode:
    """Test that start nodes are excluded by default."""

    def test_excludes_start_node(self):
        """start → A → B should produce sequential [A, B] (start excluded)."""
        nodes = [
            {"id": "start-1", "type": "start"},
            {"id": "A", "type": "sql"},
            {"id": "B", "type": "sql"},
        ]
        connections = _make_connections([("start-1", "A"), ("A", "B")])
        graph = PipelineGraph(nodes, connections)
        tree = graph.build_execution_tree()  # default excludes "start"

        assert tree["type"] == "sequential"
        node_ids = [s["node_id"] for s in tree["steps"] if s["type"] == "step"]
        assert "start-1" not in node_ids
        assert "A" in node_ids
        assert "B" in node_ids


class TestBuildExecutionTreeMultipleRoots:
    """Test pipelines with multiple root nodes (parallel from the start)."""

    def test_two_independent_chains(self):
        """
        A → B (chain 1)
        C → D (chain 2, independent)

        Should produce: parallel [[A, B], [C, D]]
        """
        nodes = _make_nodes(["A", "B", "C", "D"])
        connections = _make_connections([("A", "B"), ("C", "D")])
        graph = PipelineGraph(nodes, connections)
        tree = graph.build_execution_tree(exclude_types=set())

        # Should have a parallel at the top
        # It might be wrapped in a sequential with a single parallel element
        if tree["type"] == "sequential" and len(tree["steps"]) == 1:
            parallel = tree["steps"][0]
        elif tree["type"] == "parallel":
            parallel = tree
        else:
            # Multiple roots → parallel branches
            parallel = tree["steps"][0] if tree["steps"][0].get("type") == "parallel" else None

        assert parallel is not None
        assert parallel["type"] == "parallel"
        assert len(parallel["branches"]) == 2
