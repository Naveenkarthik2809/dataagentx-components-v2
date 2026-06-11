"""
Unit tests for ComponentOrchestrator — reroute pass-through routing.

Tests that the orchestrator correctly:
1. Resolves bare "reroute" type to "logic:reroute"
2. Passes the same artifact to all downstream nodes (pass-through mode)
3. Resolves pre_filter conditions for downstream nodes from reroute metadata
4. Falls back to passing all artifacts for standard (non-reroute) upstream nodes
5. Legacy support: still handles old-style branch_artifacts routing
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


class TestGatherInputArtifactsReroutePassthrough:
    """Test _gather_input_artifacts for reroute pass-through upstream nodes."""

    def test_reroute_passthrough_passes_same_artifact_to_all(self):
        """
        When upstream is a reroute node with is_reroute_passthrough=True,
        the SAME artifact is passed to all downstream nodes.
        """
        nodes = _make_nodes([
            ("reroute-1", "reroute"),
            ("downstream-1", "transform"),
            ("downstream-2", "transform"),
        ])
        connections = _make_connections([
            ("reroute-1", "downstream-1", "right", "left"),
            ("reroute-1", "downstream-2", "right", "left"),
        ])
        graph = PipelineGraph(nodes, connections)

        artifacts = {
            "reroute-1": ["/tmp/upstream_data.parquet"],
        }
        node_results = {
            "reroute-1": ComponentResult.success(
                output_artifacts=["/tmp/upstream_data.parquet"],
                metadata={
                    "routing_mode": "inclusive",
                    "is_reroute_passthrough": True,
                    "branch_conditions": {
                        "downstream-1": {
                            "conditions": [{"left_operand": {"type": "column", "value": "gender"}, "operator": "eq", "right_operand": {"type": "value", "value": "M"}}],
                            "combinator": "and",
                            "branch_label": "Males",
                        },
                        "downstream-2": {
                            "conditions": [],
                            "combinator": "and",
                            "branch_label": "Else",
                            "is_else": True,
                            "negate_branches": [{"conditions": [{"left_operand": {"type": "column", "value": "gender"}, "operator": "eq", "right_operand": {"type": "value", "value": "M"}}], "combinator": "and"}],
                        },
                    },
                },
            ),
        }

        # Both downstream nodes get the SAME artifact
        result_1 = ComponentOrchestrator._gather_input_artifacts(
            "downstream-1", graph, artifacts, node_results
        )
        result_2 = ComponentOrchestrator._gather_input_artifacts(
            "downstream-2", graph, artifacts, node_results
        )

        assert result_1 == ["/tmp/upstream_data.parquet"]
        assert result_2 == ["/tmp/upstream_data.parquet"]

    def test_reroute_passthrough_with_multiple_downstream(self):
        """All downstream nodes from a pass-through reroute get the same input."""
        nodes = _make_nodes([
            ("reroute-1", "reroute"),
            ("handler-a", "transform"),
            ("handler-b", "transform"),
            ("handler-else", "transform"),
        ])
        connections = _make_connections([
            ("reroute-1", "handler-a", "right", "left"),
            ("reroute-1", "handler-b", "right", "left"),
            ("reroute-1", "handler-else", "right", "left"),
        ])
        graph = PipelineGraph(nodes, connections)

        artifacts = {
            "reroute-1": ["/tmp/source.parquet"],
        }
        node_results = {
            "reroute-1": ComponentResult.success(
                output_artifacts=["/tmp/source.parquet"],
                metadata={
                    "is_reroute_passthrough": True,
                    "branch_conditions": {},
                },
            ),
        }

        for target in ["handler-a", "handler-b", "handler-else"]:
            result = ComponentOrchestrator._gather_input_artifacts(
                target, graph, artifacts, node_results
            )
            assert result == ["/tmp/source.parquet"]


class TestResolvePreFilter:
    """Test _resolve_pre_filter for downstream nodes of reroute pass-through."""

    def test_resolves_condition_for_target_node(self):
        """A downstream node gets its pre_filter resolved from reroute metadata."""
        nodes = _make_nodes([
            ("reroute-1", "reroute"),
            ("downstream-1", "transform"),
        ])
        connections = _make_connections([
            ("reroute-1", "downstream-1", "right", "left"),
        ])
        graph = PipelineGraph(nodes, connections)

        node_results = {
            "reroute-1": ComponentResult.success(
                output_artifacts=["/tmp/source.parquet"],
                metadata={
                    "is_reroute_passthrough": True,
                    "branch_conditions": {
                        "downstream-1": {
                            "conditions": [
                                {
                                    "left_operand": {"type": "column", "value": "age"},
                                    "operator": "gt",
                                    "right_operand": {"type": "value", "value": "30"},
                                }
                            ],
                            "combinator": "and",
                            "branch_label": "Adults",
                        },
                    },
                },
            ),
        }

        pre_filter = ComponentOrchestrator._resolve_pre_filter(
            "downstream-1", graph, node_results
        )

        assert pre_filter is not None
        assert pre_filter["branch_label"] == "Adults"
        assert pre_filter["combinator"] == "and"
        assert '"age" > 30' in pre_filter["sql_where"]

    def test_resolves_else_filter_for_target_node(self):
        """An else branch target gets a negated pre_filter."""
        nodes = _make_nodes([
            ("reroute-1", "reroute"),
            ("else-node", "transform"),
        ])
        connections = _make_connections([
            ("reroute-1", "else-node", "right", "left"),
        ])
        graph = PipelineGraph(nodes, connections)

        node_results = {
            "reroute-1": ComponentResult.success(
                output_artifacts=["/tmp/source.parquet"],
                metadata={
                    "is_reroute_passthrough": True,
                    "branch_conditions": {
                        "else-node": {
                            "conditions": [],
                            "combinator": "and",
                            "branch_label": "Else",
                            "is_else": True,
                            "negate_branches": [
                                {
                                    "conditions": [
                                        {
                                            "left_operand": {"type": "column", "value": "status"},
                                            "operator": "eq",
                                            "right_operand": {"type": "value", "value": "active"},
                                        }
                                    ],
                                    "combinator": "and",
                                }
                            ],
                        },
                    },
                },
            ),
        }

        pre_filter = ComponentOrchestrator._resolve_pre_filter(
            "else-node", graph, node_results
        )

        assert pre_filter is not None
        assert pre_filter["is_else"] is True
        assert "NOT" in pre_filter["sql_where"]
        assert "status" in pre_filter["sql_where"]

    def test_returns_none_for_standard_upstream(self):
        """Standard upstream (non-reroute) returns None for pre_filter."""
        nodes = _make_nodes([
            ("source-1", "source"),
            ("transform-1", "transform"),
        ])
        connections = _make_connections([
            ("source-1", "transform-1", "right", "left"),
        ])
        graph = PipelineGraph(nodes, connections)

        node_results = {
            "source-1": ComponentResult.success(
                output_artifacts=["/tmp/source.parquet"],
            ),
        }

        pre_filter = ComponentOrchestrator._resolve_pre_filter(
            "transform-1", graph, node_results
        )

        assert pre_filter is None

    def test_returns_none_when_no_condition_assigned(self):
        """Returns None if the downstream node has no branch condition mapped."""
        nodes = _make_nodes([
            ("reroute-1", "reroute"),
            ("unassigned-node", "transform"),
        ])
        connections = _make_connections([
            ("reroute-1", "unassigned-node", "right", "left"),
        ])
        graph = PipelineGraph(nodes, connections)

        node_results = {
            "reroute-1": ComponentResult.success(
                output_artifacts=["/tmp/source.parquet"],
                metadata={
                    "is_reroute_passthrough": True,
                    "branch_conditions": {
                        "other-node": {
                            "conditions": [{"left_operand": {"type": "column", "value": "x"}, "operator": "eq", "right_operand": {"type": "value", "value": "1"}}],
                            "combinator": "and",
                        },
                    },
                },
            ),
        }

        pre_filter = ComponentOrchestrator._resolve_pre_filter(
            "unassigned-node", graph, node_results
        )

        assert pre_filter is None


class TestGatherInputArtifactsLegacy:
    """Test legacy support for old-style branch_artifacts routing."""

    def test_legacy_branch_artifacts_still_works(self):
        """Old reroute nodes with branch_artifacts (no is_reroute_passthrough) still route by handle."""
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
            "downstream-1", graph, artifacts, node_results
        )
        assert result == ["/tmp/reroute_branch-0.parquet"]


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

    def test_supports_different_key_formats(self):
        """Connections can use sourceNodeId/targetNodeId format too."""
        nodes = _make_nodes([("A", "source"), ("B", "transform")])
        connections = [
            {"sourceNodeId": "A", "targetNodeId": "B", "sourceHandle": "right"},
        ]
        graph = PipelineGraph(nodes, connections)

        incoming = graph.get_incoming_connections("B")
        assert len(incoming) == 1
        assert incoming[0]["sourceHandle"] == "right"
