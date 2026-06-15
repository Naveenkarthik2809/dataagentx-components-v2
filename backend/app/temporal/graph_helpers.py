"""
Pipeline graph helper utilities.

Pure logic — ZERO external dependencies.
Safe to import in Temporal workflows (sandboxed).
"""

from typing import Any


def collect_downstream_steps(
    step: dict[str, Any],
    all_steps: list[dict[str, Any]],
    steps_by_id: dict[str, dict[str, Any]],
) -> list[dict[str, Any]]:
    """Return all steps that depend (directly or transitively) on step's output.

    Used when a node is cancelled by pause — to collect the full downstream
    subgraph that must also re-run after resume.

    Returns nodes in BFS order, which is a valid topological order ensuring
    each node's upstream runs before it does during sequential re-execution.
    """
    downstream: list[dict[str, Any]] = []
    root_id = step["node_id"]

    # Build a downstream-edge map: node_id → list[downstream node_ids]
    downstream_map: dict[str, list[str]] = {s["node_id"]: [] for s in all_steps}
    for s in all_steps:
        for upstream_id in s.get("upstream_ids", []):
            if upstream_id in downstream_map:
                downstream_map[upstream_id].append(s["node_id"])

    visited: set[str] = set()
    queue = [root_id]
    while queue:
        current = queue.pop(0)
        for child_id in downstream_map.get(current, []):
            if child_id not in visited:
                visited.add(child_id)
                queue.append(child_id)
                if child_id in steps_by_id:
                    downstream.append(steps_by_id[child_id])

    return downstream


def resolve_input_artifacts(
    node_id: str,
    incoming_connections: list[dict[str, Any]],
    upstream_ids: list[str],
    artifacts: dict[str, list[str]],
    node_metadata: dict[str, dict[str, Any]],
) -> tuple[list[str], dict[str, Any] | None]:
    """Resolve input artifacts for a node, handling reroute pass-through routing.

    Returns:
        (input_artifacts, pre_filter)
        - input_artifacts: list of artifact strings for the downstream node
        - pre_filter: branch config dict for non-SQL filtering, or None
    """
    from app.temporal.reroute_sql import build_sql_where, build_else_sql_where

    input_artifacts: list[str] = []
    pre_filter: dict[str, Any] | None = None

    if incoming_connections:
        for conn in incoming_connections:
            src_id = (
                conn.get("source")
                or conn.get("source_node")
                or conn.get("sourceNodeId", "")
            )
            if not src_id:
                continue

            source_handle = (
                conn.get("sourceHandle")
                or conn.get("source_handle")
                or "right"
            )

            upstream_meta = node_metadata.get(src_id)
            is_reroute_passthrough = upstream_meta.get("is_reroute_passthrough") if upstream_meta else False
            branch_artifacts = upstream_meta.get("branch_artifacts") if upstream_meta else None

            if is_reroute_passthrough:
                base_artifacts = artifacts.get(src_id, [])
                branch_conditions = upstream_meta.get("branch_conditions", {}) if upstream_meta else {}
                branch_config = branch_conditions.get(node_id)

                if branch_config and base_artifacts:
                    conditions = branch_config.get("conditions", [])
                    combinator = branch_config.get("combinator", "and")
                    is_else = branch_config.get("is_else", False)
                    negate_branches = branch_config.get("negate_branches", [])

                    has_filter = bool(conditions) or (is_else and bool(negate_branches))

                    if has_filter:
                        for art in base_artifacts:
                            if art.startswith("table_ref::"):
                                if is_else and negate_branches:
                                    where_clause = build_else_sql_where(negate_branches)
                                else:
                                    where_clause = build_sql_where(conditions, combinator)
                                source_ref = art.replace("table_ref::", "")
                                filtered = f"table_ref::(SELECT * FROM {source_ref} WHERE {where_clause})"
                                input_artifacts.append(filtered)
                            else:
                                input_artifacts.append(art)
                                pre_filter = branch_config
                    else:
                        input_artifacts.extend(base_artifacts)
                else:
                    input_artifacts.extend(base_artifacts)
            elif branch_artifacts and source_handle != "right":
                branch_artifact = branch_artifacts.get(source_handle)
                if branch_artifact:
                    input_artifacts.append(branch_artifact)
            else:
                input_artifacts.extend(artifacts.get(src_id, []))
    else:
        for uid in upstream_ids:
            input_artifacts.extend(artifacts.get(uid, []))

    return input_artifacts, pre_filter
