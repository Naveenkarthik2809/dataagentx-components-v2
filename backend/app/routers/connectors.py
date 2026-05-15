"""
Connectors catalog router — read-only, global (not workspace-scoped).

Returns the platform connector catalog seeded in connector_catalog table.
🔒 PROTECTED: Requires Keycloak JWT — no workspace context needed.
"""

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session
from typing import Optional

from app.core.auth import UserContext, get_current_user
from app.core.database import get_db
from app.core.response import success_response
from app.models.data import ConnectorCatalog
from app.schemas.data import ConnectorCatalogResponse

router = APIRouter()


@router.get("")
async def list_connectors(
    category: Optional[str] = Query(None, description="Filter by category"),
    status: Optional[str] = Query(None, description="Filter by status"),
    _: UserContext = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(ConnectorCatalog).order_by(ConnectorCatalog.name)

    if category:
        stmt = stmt.where(ConnectorCatalog.category == category)
    if status:
        stmt = stmt.where(ConnectorCatalog.status == status)

    items = db.scalars(stmt).all()
    return success_response(
        data=[ConnectorCatalogResponse.model_validate(i).model_dump(mode="json") for i in items],
    )


@router.get("/{slug}")
async def get_connector(
    slug: str,
    _: UserContext = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item = db.scalar(select(ConnectorCatalog).where(ConnectorCatalog.slug == slug))
    if not item:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail=f"Connector '{slug}' not found")
    return success_response(data=ConnectorCatalogResponse.model_validate(item).model_dump(mode="json"))
