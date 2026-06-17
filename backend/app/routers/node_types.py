"""
Node Types router — Read-only endpoints for pipeline node type definitions.

All data is served from the in-memory component factory registry.
No database queries needed — components self-register their metadata.

🔒 PROTECTED: All endpoints require Keycloak JWT authentication
"""

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query

from app.core.auth import get_current_user
from app.core.response import success_response
from app.services.pipelines.components import (
    build_component,
    get_all_registered_types,
    get_components_by_category,
    get_node_palette,
)
from app.services.pipelines.components.factory import COMPONENT_REGISTRY, COMPONENT_ALIASES

# ── Icon Mapping: factory icon names → Material Symbols Outlined ──────────────
# The frontend Icon component uses Google Material Symbols. Factory components
# return descriptive icon names that need mapping to valid symbol names.

_ICON_MAP: dict[str, str] = {
    # Bridge / Source-Target
    "table-input": "input", "table-output": "output", "table-update": "sync_alt",
    "multi-table-input": "dynamic_feed", "rewrite-table": "published_with_changes",
    "mapping": "account_tree", "s3-load": "cloud_upload",
    # Source connectors
    "postgresql": "storage", "mysql": "storage", "mongodb": "storage",
    "snowflake": "ac_unit", "bigquery": "cloud", "databricks": "cloud_circle",
    "redshift": "cloud", "mssql": "storage", "oracle": "storage",
    "synapse": "cloud", "hana": "storage",
    "s3": "cloud_upload", "adls": "cloud_upload", "azure-blob": "cloud_upload",
    "gcs": "cloud_upload", "sftp": "folder_shared", "excel": "table_chart",
    "google-sheets": "table_chart", "onedrive": "cloud", "sharepoint": "folder_shared",
    "smartsheet": "table_chart",
    "kafka": "stream", "kinesis": "stream",
    "hubspot": "hub", "stripe": "payments", "salesforce": "cloud",
    "quickbooks": "receipt_long", "google-analytics": "analytics",
    "rest-api": "api",
    # AI / Custom
    "ai-parser": "psychology", "files": "folder_open", "vision-model": "visibility",
    # Transform
    "filter": "filter_alt", "aggregation": "functions", "dedup": "content_copy",
    "deduplicate": "content_copy", "null-handling": "block",
    "pii-masking": "visibility_off", "type-cast": "swap_horiz",
    "rename-columns": "drive_file_rename", "pivot": "pivot_table_chart",
    "unpivot": "pivot_table_chart",
    # Prepare
    "order-by": "sort", "data-cleansing": "cleaning_services",
    "data-masking": "visibility_off", "except": "remove_circle",
    "find-duplicates": "content_copy", "generate-rows": "add_circle",
    "intersect": "join_inner", "limit": "vertical_align_bottom",
    "multi-column-edit": "edit_note", "multi-column-rename": "drive_file_rename",
    "record-id": "fingerprint", "reformat": "text_format",
    "regex": "code", "text-to-columns": "view_column",
    "union": "join_full", "union-by-name": "join_full",
    # Join & Parse
    "join": "merge_type",
    # Logic
    "start": "play_arrow", "end-success": "check_circle", "end-failure": "cancel",
    "if-condition": "call_split", "condition": "call_split",
    "reroute": "alt_route", "alt_route": "alt_route",
    "and-gate": "merge", "or-gate": "fork_right",
    "loop-iterator": "loop", "fixed-iterator": "repeat",
    "file-iterator": "folder_open", "table-iterator": "table_rows",
    "state-table-iterator": "table_rows", "retry": "refresh",
    # DDL & Transaction
    "create-table": "add_box", "alter-table": "edit_square",
    "delete-tables": "delete", "truncate-table": "delete_sweep",
    "create-external-table": "add_link", "refresh-external-table": "refresh",
    "create-stream": "stream", "sql-script": "code",
    "transaction-begin": "start", "transaction-commit": "check",
    "transaction-rollback": "undo",
    # Rules
    "business-rule": "rule", "compliance-rule": "policy",
    "quality-check": "verified", "validation-rule": "checklist",
    "schema-validation": "schema", "error-handler": "error",
    # Action / Custom
    "alter-warehouse": "settings", "assert-external-table": "verified",
    "assert-state-variables": "verified", "assert-table": "verified",
    "azure-queue-message": "send", "cloud-pubsub": "cloud_sync",
    "cloudwatch-publish": "monitoring", "create-file-format": "file_present",
    "directory": "folder", "dynamic-input": "input",
    "email-report": "mail", "smtp": "mail", "macro": "code_blocks",
    "pipeline": "account_tree", "powerbi-write": "bar_chart",
    "print-variables": "terminal", "python-pushdown": "code",
    "run-orchestration": "play_circle", "run-shared-pipeline": "share",
    "run-transformation": "transform", "script": "code",
    "send-email": "mail", "sns-message": "notifications",
    "sql-statement": "database", "sqs-message": "send",
    "stored-procedure": "function", "tableau-write": "bar_chart",
    "todo": "checklist", "update-state": "edit",
    "visualize": "visibility", "webhook-post": "webhook",
    # Report
    # Semantic & Domain models
    "semantic-model": "schema",
    "domain-model-energy": "bolt", "domain-model-finance": "account_balance",
    "domain-model-healthcare": "local_hospital", "domain-model-insurance": "shield",
    "domain-model-logistics": "local_shipping", "domain-model-manufacturing": "precision_manufacturing",
    "domain-model-retail": "store", "domain-model-telecommunications": "cell_tower",
}


def _resolve_icon(icon_name: str) -> str:
    """Map a factory icon name to a Material Symbols name."""
    return _ICON_MAP.get(icon_name, "code")


router = APIRouter(dependencies=[Depends(get_current_user)])


@router.get("")
async def list_node_types(
    category: Optional[str] = Query(None, description="Filter by category"),
    pipeline_type: Optional[str] = Query(
        None, description="Filter by supported pipeline type"
    ),
):
    """List all registered node type definitions.

    Optionally filterable by category and pipeline_type.
    Results are ordered by category.
    """
    results = []
    for node_type in sorted(COMPONENT_REGISTRY.keys()):
        component = COMPONENT_REGISTRY[node_type]()

        if category and component.get_category() != category:
            continue

        if pipeline_type and pipeline_type not in component.get_supported_pipeline_types():
            continue

        results.append({
            "node_type": node_type,
            "label": component.get_label(),
            "description": component.get_description(),
            "icon": _resolve_icon(component.get_icon()),
            "category": component.get_category(),
            "default_config": component.get_default_config(),
            "supported_pipeline_types": component.get_supported_pipeline_types(),
        })

    return success_response(data=results)


@router.get("/categories")
async def list_categories():
    """List distinct categories from registered components."""
    categories = set()
    for node_type in COMPONENT_REGISTRY:
        component = COMPONENT_REGISTRY[node_type]()
        categories.add(component.get_category())
    return success_response(data=sorted(categories))


@router.get("/palette")
async def get_palette():
    """Return all registered components grouped by category (for Add Node sidebar)."""
    return success_response(data=get_node_palette())


@router.get("/{node_type}/config-schema")
async def get_config_schema(node_type: str):
    """Get the config schema for a specific node type.

    Returns an empty schema for structural/no-config nodes (e.g. 'start').
    Returns 404 if the node type is not registered and has no known empty schema.
    Supports base-type lookups (e.g. 'source-table' matches 'source-table:postgresql').
    """
    # Structural nodes that intentionally have no configurable fields
    NO_CONFIG_TYPES = {"start"}
    if node_type in NO_CONFIG_TYPES:
        return success_response(data={"node_type": node_type, "fields": []})

    try:
        component = build_component(node_type)
    except ValueError:
        # Generic category types should NOT use prefix match — they need a qualifier
        CATEGORY_TYPES = {"transform-pipeline", "custom", "rules", "action", "bridge"}
        if node_type in CATEGORY_TYPES:
            raise HTTPException(
                status_code=404,
                detail=f"Config schema not found for node type '{node_type}'. "
                       f"Use a qualified type like '{node_type}:<subtype>'.",
            )
        # Try prefix match — find first component whose type starts with node_type
        for registered_type in COMPONENT_REGISTRY:
            if registered_type.startswith(f"{node_type}:"):
                component = COMPONENT_REGISTRY[registered_type]()
                break
        else:
            raise HTTPException(
                status_code=404,
                detail=f"Config schema not found for node type '{node_type}'",
            )

    return success_response(data={
        "node_type": node_type,
        "fields": component.get_config_schema().get("fields", []),
    })
