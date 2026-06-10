"""
Unit tests for ComponentOrchestrator — branch-aware routing for reroute nodes.

Tests that the orchestrator correctly:
1. Resolves bare "reroute" type to "logic:reroute"
2. Gathers branch-specific artifacts using sourceHandle from connections
3. Falls back to passing all artifacts for standard (non-reroute) upstream nodes
"""

import pytest

from app.pipeline.component_context import ComponentResult
from app.services.pipelines.component_orchestrator import ComponentOrchestrator
from app.services.pipelines.graph import PipelineGraph


def _make_nodes(id_type_pairs: list[tuple[str, str]]) -> list[dict]:
    """Helper to create node dicts from (id, type) tuples."""
    return [{"id": nid, "type": ntype} for nid, ntype in id_type_pairs]


def _make_connections(
    edges: list[tuple[str, str, str, str]],
) -> list[dict]:
    """
    Helper to create connection dicts with sourceHandle.

    Each edge is (source_id, target_id, sourceHandle, targetHandle).
    """
    return [
        {
            "source": src,
            "target": tgt,
            "sourceHandle": src_handle,
            "targetHandle": tgt_handle,
        }
        for src, tgt, src_handle, tgt_handle in edges
    ]


class TestResolveNodeType:
    """Test that _resolve_node_type handles reroute and logic nodes."""

    def test_already_qualified_logic_reroute(self):
        """A type with ':' should be returned as-is."""
        result = ComponentOrchestrator._resolve_node_type("logic:reroute", {}, None)
        assert result == "logic:reroute"

    def test_bare_reroute_resolved_to_logic_prefix(self):
        """Bare 'reroute' type should be resolved to 'logic:reroute'."""
        result = ComponentOrchestrator._resolve_node_type("reroute", {}, None)
        assert result == "logic:reroute"

    def test_bare_retry_resolved_to_logic_prefix(self):
        """Bare 'retry' type should be resolved to 'logic:retry'."""
        result = ComponentOrchestrator._resolve_node_type("retry", {}, None)
        assert result == "logic:retry"

    def test_bare_state_table_iterator_resolved(self):
        """Bare 'state-table-iterator' should be resolved to 'logic:state-table-iterator'."""
        result = ComponentOrchestrator._resolve_node_type("state-table-iterator", {}, None)
        assert result == "logic:state-table-iterator"

    def test_unknown_type_returned_as_is(self):
        """Unknown bare types should be returned as-is."""
        result = ComponentOrchestrator._resolve_node_type("some-unknown", {}, None)
        assert result == "some-unknown"


class TestGatherInputArtifactsStandard:
    """Test _gather_input_artifacts for standard (non-reroute) upstream nodes."""

    def test_standard_upstream_passes_all_artifacts(self):
        """Standard connections (sourceHandle='right') pass all artifacts."""
        nodes = _make_nodes([("A", "source"), ("B", "transform")])
        connections = _make_connections([("A", "B", "right", "left")])
        graph = PipelineGraph(nodes, connections)

        artifacts = {"A": ["/tmp/a_output.parquet"]}
        node_results = {
            "A": ComponentResult.success(
                output_artifacts=["/tmp/a_output.parquet"],
            ),
        }

        result = ComponentOrchestrator._gather_input_artifacts(
            "B", graph, artifacts, node_results
        )
        assert result == ["/tmp/a_output.parquet"]

    def test_multiple_standard_upstream_combined(self):
        """Multiple standard upstream nodes have their artifacts combined."""
        nodes = _make_nodes([("A", "source"), ("B", "source"), ("C", "transform")])
        connections = _make_connections([
            ("A", "C", "right", "left"),
            ("B", "C", "right", "left"),
        ])
        graph = PipelineGraph(nodes, connections)

        artifacts = {
            "A": ["/tmp/a_output.parquet"],
            "B": ["/tmp/b_output.parquet"],
        }
        node_results = {
            "A": ComponentResult.success(output_artifacts=["/tmp/a_output.parquet"]),
            "B": ComponentResult.success(output_artifacts=["/tmp/b_output.parquet"]),
        }

        result = ComponentOrchestrator._gather_input_artifacts(
            "C", graph, artifacts, node_results
        )
        assert set(result) == {"/tmp/a_output.parquet", "/tmp/b_output.parquet"}


class TestGatherInputArtifactsReroute:
    """Test _gather_input_artifacts for reroute (branch-aware) upstream nodes."""

    def test_reroute_branch_specific_artifact(self):
        """
        When upstream is a reroute node with branch_artifacts metadata,
        only the artifact for the specific branch (sourceHandle) is passed.
        """
        nodes = _make_nodes([
            ("reroute-1", "reroute"),
            ("downstream-1", "transform"),
        ])
        connections = _make_connections([
            ("reroute-1", "downstream-1", "branch-0", "left"),
        ])
        graph = PipelineGraph(nodes, connections)

        artifacts = {
            "reroute-1": [
                "/tmp/reroute_branch-0.parquet",
                "/tmp/reroute_branch-1.parquet",
                "/tmp/reroute_else.parquet",
            ],
        }
        node_results = {
            "reroute-1": ComponentResult.success(
                output_artifacts=[
                    "/tmp/reroute_branch-0.parquet",
                    "/tmp/reroute_branch-1.parquet",
                    "/tmp/reroute_else.parquet",
                ],
                metadata={
                    "routing_mode": "inclusive",
                    "branch_artifacts": {
                        "branch-0": "/tmp/reroute_branch-0.parquet",
                        "branch-1": "/tmp/reroute_branch-1.parquet",
                        "else": "/tmp/reroute_else.parquet",
                    },
                    "branch_counts": {"branch-0": 5, "branch-1": 3, "else": 2},
                },
            ),
        }

        result = ComponentOrchestrator._gather_input_artifacts(
            "downstream-1", graph, artifacts, node_results
        )
        assert result == ["/tmp/reroute_branch-0.parquet"]

    def test_reroute_else_branch_artifact(self):
        """The 'else' branch should receive only the else artifact."""
        nodes = _make_nodes([
            ("reroute-1", "reroute"),
            ("else-handler", "transform"),
        ])
        connections = _make_connections([
            ("reroute-1", "else-handler", "else", "left"),
        ])
        graph = PipelineGraph(nodes, connections)

        artifacts = {
            "reroute-1": [
                "/tmp/reroute_branch-0.parquet",
                "/tmp/reroute_else.parquet",
            ],
        }
        node_results = {
            "reroute-1": ComponentResult.success(
                output_artifacts=[
                    "/tmp/reroute_branch-0.parquet",
                    "/tmp/reroute_else.parquet",
                ],
                metadata={
                    "routing_mode": "inclusive",
                    "branch_artifacts": {
                        "branch-0": "/tmp/reroute_branch-0.parquet",
                        "else": "/tmp/reroute_else.parquet",
                    },
                    "branch_counts": {"branch-0": 5, "else": 2},
                },
            ),
        }

        result = ComponentOrchestrator._gather_input_artifacts(
            "else-handler", graph, artifacts, node_results
        )
        assert result == ["/tmp/reroute_else.parquet"]

    def test_reroute_multiple_downstream_nodes_get_different_artifacts(self):
        """
        Multiple downstream nodes connected to different branches of a reroute node
        each get only their branch-specific artifact.
        """
        nodes = _make_nodes([
            ("reroute-1", "reroute"),
            ("handler-a", "transform"),
            ("handler-b", "transform"),
            ("handler-else", "transform"),
        ])
        connections = _make_connections([
            ("reroute-1", "handler-a", "branch-0", "left"),
            ("reroute-1", "handler-b", "branch-1", "left"),
            ("reroute-1", "handler-else", "else", "left"),
        ])
        graph = PipelineGraph(nodes, connections)

        artifacts = {
            "reroute-1": [
                "/tmp/reroute_branch-0.parquet",
                "/tmp/reroute_branch-1.parquet",
                "/tmp/reroute_else.parquet",
            ],
        }
        node_results = {
            "reroute-1": ComponentResult.success(
                output_artifacts=[
                    "/tmp/reroute_branch-0.parquet",
                    "/tmp/reroute_branch-1.parquet",
                    "/tmp/reroute_else.parquet",
                ],
                metadata={
                    "routing_mode": "inclusive",
                    "branch_artifacts": {
                        "branch-0": "/tmp/reroute_branch-0.parquet",
                        "branch-1": "/tmp/reroute_branch-1.parquet",
                        "else": "/tmp/reroute_else.parquet",
                    },
                    "branch_counts": {"branch-0": 5, "branch-1": 3, "else": 2},
                },
            ),
        }

        result_a = ComponentOrchestrator._gather_input_artifacts(
            "handler-a", graph, artifacts, node_results
        )
        result_b = ComponentOrchestrator._gather_input_artifacts(
            "handler-b", graph, artifacts, node_results
        )
        result_else = ComponentOrchestrator._gather_input_artifacts(
            "handler-else", graph, artifacts, node_results
        )

        assert result_a == ["/tmp/reroute_branch-0.parquet"]
        assert result_b == ["/tmp/reroute_branch-1.parquet"]
        assert result_else == ["/tmp/reroute_else.parquet"]

    def test_reroute_missing_branch_handle_returns_empty_with_warning(self):
        """
        If sourceHandle references a branch that doesn't exist in branch_artifacts,
        no artifact is passed (with a warning logged).
        """
        nodes = _make_nodes([
            ("reroute-1", "reroute"),
            ("downstream", "transform"),
        ])
        connections = _make_connections([
            ("reroute-1", "downstream", "nonexistent-branch", "left"),
        ])
        graph = PipelineGraph(nodes, connections)

        artifacts = {
            "reroute-1": ["/tmp/reroute_branch-0.parquet"],
        }
        node_results = {
            "reroute-1": ComponentResult.success(
                output_artifacts=["/tmp/reroute_branch-0.parquet"],
                metadata={
                    "branch_artifacts": {
                        "branch-0": "/tmp/reroute_branch-0.parquet",
                    },
                },
            ),
        }

        result = ComponentOrchestrator._gather_input_artifacts(
            "downstream", graph, artifacts, node_results
        )
        assert result == []

    def test_mixed_upstream_reroute_and_standard(self):
        """
        A node with one reroute upstream (branch-aware) and one standard upstream
        should get the branch-specific artifact from reroute and all artifacts from standard.
        """
        nodes = _make_nodes([
            ("reroute-1", "reroute"),
            ("source-1", "source"),
            ("merge-node", "transform"),
        ])
        connections = _make_connections([
            ("reroute-1", "merge-node", "branch-0", "left"),
            ("source-1", "merge-node", "right", "left"),
        ])
        graph = PipelineGraph(nodes, connections)

        artifacts = {
            "reroute-1": [
                "/tmp/reroute_branch-0.parquet",
                "/tmp/reroute_else.parquet",
            ],
            "source-1": ["/tmp/source_output.parquet"],
        }
        node_results = {
            "reroute-1": ComponentResult.success(
                output_artifacts=[
                    "/tmp/reroute_branch-0.parquet",
                    "/tmp/reroute_else.parquet",
                ],
                metadata={
                    "branch_artifacts": {
                        "branch-0": "/tmp/reroute_branch-0.parquet",
                        "else": "/tmp/reroute_else.parquet",
                    },
                },
            ),
            "source-1": ComponentResult.success(
                output_artifacts=["/tmp/source_output.parquet"],
            ),
        }

        result = ComponentOrchestrator._gather_input_artifacts(
            "merge-node", graph, artifacts, node_results
        )
        assert "/tmp/reroute_branch-0.parquet" in result
        assert "/tmp/source_output.parquet" in result
        assert "/tmp/reroute_else.parquet" not in result


class TestGetIncomingConnections:
    """Test PipelineGraph.get_incoming_connections helper."""

    def test_returns_connections_targeting_node(self):
        nodes = _make_nodes([("A", "source"), ("B", "transform")])
        connections = [
            {"source": "A", "target": "B", "sourceHandle": "right", "targetHandle": "left"},
        ]
        graph = PipelineGraph(nodes, connections)

        incoming = graph.get_incoming_connections("B")
        assert len(incoming) == 1
        assert incoming[0]["source"] == "A"
        assert incoming[0]["sourceHandle"] == "right"

    def test_returns_empty_for_root_node(self):
        nodes = _make_nodes([("A", "source"), ("B", "transform")])
        connections = [{"source": "A", "target": "B"}]
        graph = PipelineGraph(nodes, connections)

        incoming = graph.get_incoming_connections("A")
        assert incoming == []

    def test_multiple_incoming_connections(self):
        """A reroute node connected to multiple downstream nodes."""
        nodes = _make_nodes([
            ("reroute-1", "reroute"),
            ("handler-a", "transform"),
        ])
        connections = [
            {"source": "reroute-1", "target": "handler-a", "sourceHandle": "branch-0"},
        ]
        graph = PipelineGraph(nodes, connections)

        incoming = graph.get_incoming_connections("handler-a")
        assert len(incoming) == 1
        assert incoming[0]["sourceHandle"] == "branch-0"

    def test_supports_different_key_formats(self):
        """Connections can use sourceNodeId/targetNodeId format too."""
        nodes = _make_nodes([("A", "source"), ("B", "transform")])
        connections = [
            {"sourceNodeId": "A", "targetNodeId": "B", "sourceHandle": "branch-1"},
        ]
        graph = PipelineGraph(nodes, connections)

        incoming = graph.get_incoming_connections("B")
        assert len(incoming) == 1
        assert incoming[0]["sourceHandle"] == "branch-1"
