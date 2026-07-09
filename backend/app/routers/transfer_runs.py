"""
Transfer Runs router — list + retrieve only (no create/update/delete from API).

Transfer runs are created internally by services (sync, pipeline execute, agent run).

🔒 PROTECTED: All endpoints require Keycloak JWT authentication
"""

from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.database import get_db
from app.core.pagination import PaginationParams, get_pagination, paginate_query
from app.core.response import success_response
from app.core.workspace import WorkspaceContext, get_workspace_context
from app.models.data import TransferRun
from app.schemas.data import TransferRunResponse
from app.services.base import GenericCRUDService

router = APIRouter(dependencies=[Depends(get_current_user)])
service = GenericCRUDService(TransferRun)


@router.get("")
async def list_transfer_runs(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    pagination: PaginationParams = Depends(get_pagination),
    db: Session = Depends(get_db),
    include_deleted: bool = False,
    runner_type: Optional[str] = Query(None, description="Filter by runner type (e.g. agent, pipeline)"),
):
    query = db.query(TransferRun).filter(
        TransferRun.workspace_id == ctx.workspace_id,
    )
    if not include_deleted:
        query = query.filter(TransferRun.deleted_at.is_(None))
    if runner_type is not None:
        query = query.filter(TransferRun.runner_type == runner_type)

    query = query.order_by(TransferRun.started_at.desc())

    items, meta = paginate_query(query, pagination, id_column=TransferRun.id)
    data = [TransferRunResponse.model_validate(item).model_dump(mode="json") for item in items]
    return success_response(data=data, meta=meta.to_dict())


@router.get("/{id}")
async def get_transfer_run(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    item = service.get(db, UUID(id), ctx.workspace_id)
    return success_response(data=TransferRunResponse.model_validate(item).model_dump(mode="json"))
