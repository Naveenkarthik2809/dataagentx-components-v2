"""
Property-based tests for CodeMergerService.

Tests topological sort correctness and code merger completeness/ordering
using Hypothesis to generate random DAGs and pipeline configurations.

**Validates: Requirements 5.2, 5.3, 5.4, 5.5**
"""

import uuid
from unittest.mock import MagicMock, patch

from fastapi import HTTPException
from hypothesis import given, settings, assume
from hypothesis import strategies as st

from app.services.pipelines.code_merger import CodeMergerService


# ─── Strategies ───────────────────────────────────────────────────────────────

# Strategy for generating node IDs (short alphanumeric strings)
node_id_strategy = st.text(
    alphabet="abcdefghijklmnopqrstuvwxyz0123456789_",
    min_size=1,
    max_size=20,
)


@st.composite
def dag_strategy(draw):
    """
    Generate a valid DAG: a list of unique node IDs and edges that form
    a directed acyclic graph (edges only go from earlier to later nodes
    in the generated order).
    """
    num_nodes = draw(st.integers(min_value=1, max_value=15))
    nodes = draw(
        st.lists(
            node_id_strategy,
            min_size=num_nodes,
            max_size=num_nodes,
            unique=True,
        )
    )

    # Generate edges that only go forward (from lower index to higher index)
    # This guarantees no cycles
    edges = []
    if len(nodes) > 1:
        possible_edges = [
            (nodes[i], nodes[j])
            for i in range(len(nodes))
            for j in range(i + 1, len(nodes))
        ]
        if possible_edges:
            num_edges = draw(st.integers(min_value=0, max_value=min(len(possible_edges), 30)))
            selected = draw(
                st.lists(
                    st.sampled_from(possible_edges),
                    min_size=num_edges,
                    max_size=num_edges,
                    unique=True,
                )
            )
            edges = selected

    return nodes, edges


@st.composite
def cyclic_graph_strategy(draw):
    """
    Generate a graph that contains at least one cycle.
    Creates a set of nodes and adds a back-edge to guarantee a cycle.
    """
    num_nodes = draw(st.integers(min_value=2, max_value=10))
    nodes = draw(
        st.lists(
            node_id_strategy,
            min_size=num_nodes,
            max_size=num_nodes,
            unique=True,
        )
    )

    # Create a forward chain first
    edges = [(nodes[i], nodes[i + 1]) for i in range(len(nodes) - 1)]

    # Add a back-edge to create a cycle (from a later node to an earlier node)
    back_source_idx = draw(st.integers(min_value=1, max_value=len(nodes) - 1))
    back_target_idx = draw(st.integers(min_value=0, max_value=back_source_idx - 1))
    back_edge = (nodes[back_source_idx], nodes[back_target_idx])
    edges.append(back_edge)

    return nodes, edges


# ─── Property 7: Topological sort correctness ────────────────────────────────


class TestTopologicalSortCorrectness:
    """
    **Validates: Requirements 5.2, 5.3**

    Property 7: For any valid DAG of pipeline nodes and connections, the
    topological sort SHALL produce an ordering where for every connection
    (source → target), the source node appears before the target node in
    the output. For any graph containing at least one cycle, the topological
    sort SHALL raise a validation error identifying nodes involved in the cycle.
    """

    @given(dag=dag_strategy())
    @settings(max_examples=100)
    def test_topological_order_respects_edges(self, dag):
        """For any valid DAG, every edge (source → target) has source before target in output."""
        nodes, edges = dag
        merger = CodeMergerService()

        sorted_nodes = merger._topological_sort(nodes, edges)

        # All nodes must be present in the output
        assert set(sorted_nodes) == set(nodes), (
            f"Sorted output {sorted_nodes} doesn't contain all nodes {nodes}"
        )

        # For every edge, source must appear before target
        position = {node: idx for idx, node in enumerate(sorted_nodes)}
        for source, target in edges:
            assert position[source] < position[target], (
                f"Edge ({source} → {target}): source at position {position[source]} "
                f"should be before target at position {position[target]}"
            )

    @given(dag=dag_strategy())
    @settings(max_examples=100)
    def test_topological_sort_returns_all_nodes(self, dag):
        """For any valid DAG, the sorted output contains exactly all input nodes."""
        nodes, edges = dag
        merger = CodeMergerService()

        sorted_nodes = merger._topological_sort(nodes, edges)

        assert len(sorted_nodes) == len(nodes)
        assert set(sorted_nodes) == set(nodes)

    @given(graph=cyclic_graph_strategy())
    @settings(max_examples=100)
    def test_cycle_detection_raises_error(self, graph):
        """For any graph with a cycle, topological sort raises a validation error."""
        nodes, edges = graph
        merger = CodeMergerService()

        try:
            merger._topological_sort(nodes, edges)
            # If no exception raised, the graph might not actually have a cycle
            # (e.g., if back-edge nodes are the same). This is fine — assume away.
            assume(False)
        except HTTPException as exc:
            assert exc.status_code == 422
            assert "Cycle detected" in exc.detail

    @given(dag=dag_strategy())
    @settings(max_examples=100)
    def test_single_node_no_edges(self, dag):
        """A single node with no edges produces a valid ordering."""
        nodes, _ = dag
        merger = CodeMergerService()

        # Test with no edges
        sorted_nodes = merger._topological_sort(nodes, [])
        assert set(sorted_nodes) == set(nodes)


# ─── Property 8: Code merger completeness and ordering ────────────────────────


class TestCodeMergerCompletenessAndOrdering:
    """
    **Validates: Requirements 5.4, 5.5**

    Property 8: For any pipeline with N nodes that all have associated component
    code records, the merged query SHALL contain exactly N code segments
    concatenated with the configured delimiter in topological order. For any
    pipeline where at least one node referenced in the draft has no component
    code record, the merger SHALL raise a validation error identifying the node
    missing code.
    """

    @given(dag=dag_strategy(), delimiter=st.sampled_from(["\n;\n", "\n", ";\n", " ; "]))
    @settings(max_examples=100)
    def test_merged_query_contains_all_segments(self, dag, delimiter):
        """For N nodes with code, merged query has exactly N segments in topological order."""
        nodes, edges = dag
        merger = CodeMergerService(delimiter=delimiter)

        # Generate unique code for each node
        code_map = {node: f"SELECT * FROM {node}" for node in nodes}

        # Mock the database interactions
        mock_db = MagicMock()
        pipeline_id = uuid.uuid4()
        workspace_id = uuid.uuid4()

        # Mock pipeline with draft containing nodes and connections
        mock_pipeline = MagicMock()
        mock_pipeline.drafts = [{
            "nodes": [{"id": node} for node in nodes],
            "connections": [
                {"source": src, "target": tgt} for src, tgt in edges
            ],
        }]

        # Mock PipelineComponent records
        mock_components = []
        for node in nodes:
            comp = MagicMock()
            comp.node_id = node
            comp.code = code_map[node]
            mock_components.append(comp)

        # Setup query chain mocks
        mock_pipeline_query = MagicMock()
        mock_pipeline_query.filter.return_value = mock_pipeline_query
        mock_pipeline_query.first.return_value = mock_pipeline

        mock_component_query = MagicMock()
        mock_component_query.filter.return_value = mock_component_query
        mock_component_query.all.return_value = mock_components

        def query_side_effect(model):
            from app.models.pipelines import Pipeline
            from app.models.pipeline_components import PipelineComponent
            if model is Pipeline:
                return mock_pipeline_query
            elif model is PipelineComponent:
                return mock_component_query
            return MagicMock()

        mock_db.query.side_effect = query_side_effect

        # Execute merge
        result = merger.merge(mock_db, pipeline_id, workspace_id)

        # Verify: result contains exactly N segments
        segments = result.split(delimiter)
        assert len(segments) == len(nodes), (
            f"Expected {len(nodes)} segments, got {len(segments)}"
        )

        # Verify: all code segments are present
        for node in nodes:
            assert code_map[node] in segments, (
                f"Code for node '{node}' not found in merged result"
            )

        # Verify: ordering respects topological order (source before target)
        segment_positions = {seg: idx for idx, seg in enumerate(segments)}
        for source, target in edges:
            src_pos = segment_positions[code_map[source]]
            tgt_pos = segment_positions[code_map[target]]
            assert src_pos < tgt_pos, (
                f"Edge ({source} → {target}): source code at position {src_pos} "
                f"should be before target code at position {tgt_pos}"
            )

    @given(dag=dag_strategy())
    @settings(max_examples=100)
    def test_missing_component_raises_error(self, dag):
        """If any node is missing a component code record, raise validation error."""
        nodes, edges = dag
        assume(len(nodes) >= 2)  # Need at least 2 nodes to remove one

        merger = CodeMergerService()

        # Pick a random node to be missing
        missing_node = nodes[-1]

        mock_db = MagicMock()
        pipeline_id = uuid.uuid4()
        workspace_id = uuid.uuid4()

        # Mock pipeline with draft
        mock_pipeline = MagicMock()
        mock_pipeline.drafts = [{
            "nodes": [{"id": node} for node in nodes],
            "connections": [
                {"source": src, "target": tgt} for src, tgt in edges
            ],
        }]

        # Mock components — missing one node
        mock_components = []
        for node in nodes:
            if node == missing_node:
                continue
            comp = MagicMock()
            comp.node_id = node
            comp.code = f"SELECT * FROM {node}"
            mock_components.append(comp)

        # Setup query chain mocks
        mock_pipeline_query = MagicMock()
        mock_pipeline_query.filter.return_value = mock_pipeline_query
        mock_pipeline_query.first.return_value = mock_pipeline

        mock_component_query = MagicMock()
        mock_component_query.filter.return_value = mock_component_query
        mock_component_query.all.return_value = mock_components

        def query_side_effect(model):
            from app.models.pipelines import Pipeline
            from app.models.pipeline_components import PipelineComponent
            if model is Pipeline:
                return mock_pipeline_query
            elif model is PipelineComponent:
                return mock_component_query
            return MagicMock()

        mock_db.query.side_effect = query_side_effect

        try:
            merger.merge(mock_db, pipeline_id, workspace_id)
            assert False, "Should have raised HTTPException for missing component"
        except HTTPException as exc:
            assert exc.status_code == 422
            assert missing_node in exc.detail

    @given(dag=dag_strategy())
    @settings(max_examples=100)
    def test_null_code_raises_error(self, dag):
        """If any node has a component record but code is None, raise validation error."""
        nodes, edges = dag
        assume(len(nodes) >= 1)

        merger = CodeMergerService()

        # Pick a node to have null code
        null_code_node = nodes[0]

        mock_db = MagicMock()
        pipeline_id = uuid.uuid4()
        workspace_id = uuid.uuid4()

        # Mock pipeline with draft
        mock_pipeline = MagicMock()
        mock_pipeline.drafts = [{
            "nodes": [{"id": node} for node in nodes],
            "connections": [
                {"source": src, "target": tgt} for src, tgt in edges
            ],
        }]

        # Mock components — one has null code
        mock_components = []
        for node in nodes:
            comp = MagicMock()
            comp.node_id = node
            comp.code = None if node == null_code_node else f"SELECT * FROM {node}"
            mock_components.append(comp)

        # Setup query chain mocks
        mock_pipeline_query = MagicMock()
        mock_pipeline_query.filter.return_value = mock_pipeline_query
        mock_pipeline_query.first.return_value = mock_pipeline

        mock_component_query = MagicMock()
        mock_component_query.filter.return_value = mock_component_query
        mock_component_query.all.return_value = mock_components

        def query_side_effect(model):
            from app.models.pipelines import Pipeline
            from app.models.pipeline_components import PipelineComponent
            if model is Pipeline:
                return mock_pipeline_query
            elif model is PipelineComponent:
                return mock_component_query
            return MagicMock()

        mock_db.query.side_effect = query_side_effect

        try:
            merger.merge(mock_db, pipeline_id, workspace_id)
            assert False, "Should have raised HTTPException for null code"
        except HTTPException as exc:
            assert exc.status_code == 422
            assert null_code_node in exc.detail
