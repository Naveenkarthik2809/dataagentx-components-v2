"""
Node Types router — Read-only endpoints for system-level node type definitions.

These are system-level resources (no workspace scoping). All active node types
are available to any authenticated user regardless of workspace.

🔒 PROTECTED: All endpoints require Keycloak JWT authentication
"""

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import distinct
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.database import get_db
from app.core.response import success_response
from app.models.node_config_schemas import NodeConfigSchema
from app.models.node_type_definitions import NodeTypeDefinition
from app.schemas.node_type_definitions import (
    NodeConfigSchemaResponse,
    NodeTypeDefinitionResponse,
)

router = APIRouter(dependencies=[Depends(get_current_user)])


@router.get("")
async def list_node_types(
    category: Optional[str] = Query(None, description="Filter by category"),
    base_type: Optional[str] = Query(None, description="Filter by base_type"),
    pipeline_type: Optional[str] = Query(
        None, description="Filter by supported pipeline type"
    ),
    db: Session = Depends(get_db),
):
    """List all active node type definitions.

    Optionally filterable by category, base_type, and pipeline_type.
    Results are ordered by category and sort_order.
    """
    query = db.query(NodeTypeDefinition).filter(
        NodeTypeDefinition.is_active.is_(True)
    )

    if category:
        query = query.filter(NodeTypeDefinition.category == category)

    if base_type:
        query = query.filter(NodeTypeDefinition.base_type == base_type)

    if pipeline_type:
        query = query.filter(
            NodeTypeDefinition.supported_pipeline_types.any(pipeline_type)
        )

    items = query.order_by(
        NodeTypeDefinition.category, NodeTypeDefinition.sort_order
    ).all()
    data = [NodeTypeDefinitionResponse.model_validate(item).model_dump(mode="json") for item in items]
    return success_response(data=data)


@router.get("/categories")
async def list_categories(
    db: Session = Depends(get_db),
):
    """List distinct categories from active node type definitions."""
    rows = (
        db.query(distinct(NodeTypeDefinition.category))
        .filter(NodeTypeDefinition.is_active.is_(True))
        .order_by(NodeTypeDefinition.category)
        .all()
    )
    return success_response(data=[row[0] for row in rows])


@router.get("/{node_type}/config-schema")
async def get_config_schema(
    node_type: str,
    db: Session = Depends(get_db),
):
    """Get the config schema for a specific node type.

    Returns 404 if the node type does not exist or has no config schema.
    """
    schema = (
        db.query(NodeConfigSchema)
        .filter(NodeConfigSchema.node_type == node_type)
        .first()
    )

    if schema is None:
        raise HTTPException(
            status_code=404,
            detail=f"Config schema not found for node type '{node_type}'",
        )

    return success_response(data=NodeConfigSchemaResponse.model_validate(schema).model_dump(mode="json"))
