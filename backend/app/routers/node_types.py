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
            "icon": component.get_icon(),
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

    Returns 404 if the node type is not registered.
    """
    try:
        component = build_component(node_type)
    except ValueError:
        raise HTTPException(
            status_code=404,
            detail=f"Config schema not found for node type '{node_type}'",
        )

    return success_response(data={
        "node_type": node_type,
        "fields": component.get_config_schema().get("fields", []),
    })
