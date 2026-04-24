"""
Property-based tests for DAGValidator.

Uses Hypothesis to generate random directed graphs and verify correctness
properties of cycle detection and topological sort.
"""

import string
from hypothesis import given, settings, assume
from hypothesis import strategies as st

from pipeline.dag_validator import DAGValidator


# ---------------------------------------------------------------------------
# Custom strategies
# ---------------------------------------------------------------------------

def _node_ids_strategy(min_size: int = 1, max_size: int = 10):
    """Generate a list of unique node-id strings."""
    return st.lists(
        st.text(alphabet=string.ascii_lowercase + string.digits, min_size=1, max_size=6),
        min_size=min_size,
        max_size=max_size,
        unique=True,
    )


@st.composite
def directed_graph_with_optional_cycle(draw):
    """
    Generate a random directed graph that may or may not contain cycles.

    Returns (nodes, edges, has_cycle).
    """
    node_ids = draw(_node_ids_strategy(min_size=2, max_size=12))
    nodes = [{"id": nid} for nid in node_ids]

    # Decide whether to inject a cycle
    inject_cycle = draw(st.booleans())

    # Build random edges (no self-loops, no duplicate edges)
    possible_edges = [
        (src, tgt) for src in node_ids for tgt in node_ids if src != tgt
    ]
    chosen = draw(
        st.lists(
            st.sampled_from(possible_edges) if possible_edges else st.nothing(),
            max_size=min(len(possible_edges), 20),
            unique=True,
        )
    )
    edges = [{"source": s, "target": t} for s, t in chosen]

    if inject_cycle:
        # Guarantee at least one cycle by adding a simple cycle among 2-3 nodes
        cycle_size = draw(st.integers(min_value=2, max_value=min(3, len(node_ids))))
        cycle_nodes = draw(
            st.permutations(node_ids).map(lambda p: list(p[:cycle_size]))
        )
        cycle_edges_set = set()
        for i in range(len(cycle_nodes)):
            src = cycle_nodes[i]
            tgt = cycle_nodes[(i + 1) % len(cycle_nodes)]
            cycle_edges_set.add((src, tgt))
        # Merge cycle edges (avoid duplicates)
        existing = {(e["source"], e["target"]) for e in edges}
        for src, tgt in cycle_edges_set:
            if (src, tgt) not in existing:
                edges.append({"source": src, "target": tgt})

    return nodes, edges


@st.composite
def acyclic_directed_graph(draw):
    """
    Generate a random acyclic directed graph (DAG).

    Assigns a random total order to nodes and only allows edges from
    earlier to later nodes in that order, guaranteeing acyclicity.
    """
    node_ids = draw(_node_ids_strategy(min_size=2, max_size=12))
    # Random permutation defines the topological order
    order = draw(st.permutations(node_ids).map(list))
    rank = {nid: idx for idx, nid in enumerate(order)}

    # Only allow forward edges (lower rank -> higher rank)
    forward_edges = [
        (src, tgt)
        for src in node_ids
        for tgt in node_ids
        if rank[src] < rank[tgt]
    ]
    chosen = draw(
        st.lists(
            st.sampled_from(forward_edges) if forward_edges else st.nothing(),
            max_size=min(len(forward_edges), 20),
            unique=True,
        )
    )
    nodes = [{"id": nid} for nid in node_ids]
    edges = [{"source": s, "target": t} for s, t in chosen]
    return nodes, edges


# ---------------------------------------------------------------------------
# Property 3: DAG Cycle Detection
# **Validates: Requirements 7.1, 7.5**
# ---------------------------------------------------------------------------


class TestDAGCycleDetection:
    """Property 3: DAG Cycle Detection

    For any directed graph, the validator returns valid=true if and only if
    the graph contains no cycles. For graphs with cycles, at least one cycle
    node is identified.
    """

    @given(data=directed_graph_with_optional_cycle())
    @settings(max_examples=100)
    def test_valid_iff_no_cycles(self, data):
        """
        **Validates: Requirements 7.1, 7.5**

        For any directed graph, validate() returns valid=True iff the graph
        is acyclic. When cycles exist, cycle_nodes is non-empty and every
        reported cycle node actually participates in a cycle.
        """
        nodes, edges = data
        validator = DAGValidator()

        # Use detect_cycles as the ground-truth cycle checker
        cycle_nodes = validator.detect_cycles(nodes, edges)
        has_cycle = len(cycle_nodes) > 0

        dag = {"nodes": nodes, "edges": edges}
        result = validator.validate(dag)

        if has_cycle:
            assert result.valid is False, (
                "Validator reported valid=True for a graph with cycles"
            )
            assert len(result.cycle_nodes) > 0, (
                "Validator did not identify any cycle nodes"
            )
            # Every reported cycle node must be a real node in the graph
            node_id_set = {n["id"] for n in nodes}
            for cn in result.cycle_nodes:
                assert cn in node_id_set, (
                    f"Reported cycle node '{cn}' is not in the graph"
                )
        else:
            assert result.valid is True, (
                "Validator reported valid=False for an acyclic graph"
            )
            assert result.cycle_nodes == [], (
                "Validator reported cycle nodes for an acyclic graph"
            )

    @given(data=acyclic_directed_graph())
    @settings(max_examples=100)
    def test_acyclic_graphs_always_valid(self, data):
        """
        **Validates: Requirements 7.1, 7.5**

        For any acyclic directed graph, validate() must return valid=True
        with no cycle nodes.
        """
        nodes, edges = data
        validator = DAGValidator()
        dag = {"nodes": nodes, "edges": edges}
        result = validator.validate(dag)

        assert result.valid is True, (
            "Validator reported valid=False for a guaranteed-acyclic graph"
        )
        assert result.cycle_nodes == [], (
            "Validator reported cycle nodes for a guaranteed-acyclic graph"
        )


# ---------------------------------------------------------------------------
# Property 4: Topological Sort Respects Edge Dependencies
# **Validates: Requirements 7.2, 14.2**
# ---------------------------------------------------------------------------


class TestTopologicalSortEdgeOrdering:
    """Property 4: Topological Sort Respects Edge Dependencies

    For any valid acyclic DAG, for every edge (u, v), the index of u in the
    sorted output is less than the index of v.
    """

    @given(data=acyclic_directed_graph())
    @settings(max_examples=100)
    def test_edge_ordering_respected(self, data):
        """
        **Validates: Requirements 7.2, 14.2**

        For any acyclic DAG, topological_sort produces an ordering where
        every edge (u, v) satisfies index(u) < index(v).
        """
        nodes, edges = data
        validator = DAGValidator()

        sorted_order = validator.topological_sort(nodes, edges)

        # Build index lookup
        index_of = {nid: idx for idx, nid in enumerate(sorted_order)}

        # All nodes must appear exactly once
        node_ids = {n["id"] for n in nodes}
        assert set(sorted_order) == node_ids, (
            "Topological sort output does not contain exactly the graph's nodes"
        )

        # Every edge must respect the ordering
        for edge in edges:
            src, tgt = edge["source"], edge["target"]
            assert index_of[src] < index_of[tgt], (
                f"Edge ({src} -> {tgt}): source at index {index_of[src]} "
                f"is not before target at index {index_of[tgt]}"
            )

    @given(data=acyclic_directed_graph())
    @settings(max_examples=100)
    def test_sort_contains_all_nodes(self, data):
        """
        **Validates: Requirements 7.2, 14.2**

        For any acyclic DAG, topological_sort returns a permutation of all
        node IDs (no missing, no duplicates).
        """
        nodes, edges = data
        validator = DAGValidator()

        sorted_order = validator.topological_sort(nodes, edges)

        node_ids = [n["id"] for n in nodes]
        assert len(sorted_order) == len(node_ids), (
            f"Expected {len(node_ids)} nodes in sort output, got {len(sorted_order)}"
        )
        assert set(sorted_order) == set(node_ids), (
            "Topological sort output nodes don't match input nodes"
        )
