"""
Connectors catalog router — read-only, global (not workspace-scoped).

Returns the platform connector catalog from the connector factory registry.
🔒 PROTECTED: Requires Keycloak JWT — no workspace context needed.
"""

from fastapi import APIRouter, Depends, HTTPException, Query
from typing import Optional

from app.core.auth import UserContext, get_current_user
from app.core.response import success_response
from app.services.connectors.factory import CONNECTOR_REGISTRY, CONNECTOR_ALIASES

router = APIRouter()


def _build_catalog_entry(connector_type: str) -> dict:
    """Build a catalog response dict from a registered connector instance."""
    cls = CONNECTOR_REGISTRY[connector_type]
    instance = cls()

    connection_def = instance.get_connection_definition()

    return {
        "id": instance.get_slug(),
        "slug": instance.get_slug(),
        "name": instance.get_name(),
        "icon": instance.get_icon(),
        "category": instance.get_category(),
        "version": instance.get_version(),
        "status": instance.get_status(),
        "description": instance.get_description(),
        "capabilities": {
            "auth_methods": connection_def.get("auth_methods", []),
            "load_types": instance.get_load_types(),
            "schema_discovery": instance.get_capabilities().schema_discovery,
        },
    }


@router.get("")
async def list_connectors(
    category: Optional[str] = Query(None, description="Filter by category"),
    status: Optional[str] = Query(None, description="Filter by status"),
    _: UserContext = Depends(get_current_user),
):
    """List all registered connectors from the factory registry."""
    results = []
    for connector_type in sorted(CONNECTOR_REGISTRY.keys()):
        try:
            entry = _build_catalog_entry(connector_type)
        except (TypeError, NotImplementedError):
            # Skip connectors that haven't implemented catalog metadata yet
            continue

        if category and entry["category"] != category:
            continue
        if status and entry["status"] != status:
            continue

        results.append(entry)

    return success_response(data=results)


@router.get("/{slug}")
async def get_connector(
    slug: str,
    _: UserContext = Depends(get_current_user),
):
    """Get a single connector by slug."""
    # Resolve slug to registry key via aliases or direct match
    resolved = CONNECTOR_ALIASES.get(slug, slug)

    if resolved not in CONNECTOR_REGISTRY:
        # Try finding by slug in all registered connectors
        for connector_type in CONNECTOR_REGISTRY:
            instance = CONNECTOR_REGISTRY[connector_type]()
            if instance.get_slug() == slug:
                return success_response(data=_build_catalog_entry(connector_type))

        raise HTTPException(status_code=404, detail=f"Connector '{slug}' not found")

    return success_response(data=_build_catalog_entry(resolved))
