"""
Recent Activity router — returns recently updated resources for the workspace overview.

Aggregates recent pipelines, semantic models, and domain models
into a unified activity feed.
"""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.database import get_db
from app.core.response import success_response
from app.core.workspace import WorkspaceContext, get_workspace_context

router = APIRouter(dependencies=[Depends(get_current_user)])


@router.get("")
async def get_recent_activity(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Return recent activity for the workspace overview page.

    Returns a list of recently updated pipelines, semantic models, and domain models.
    Currently returns an empty list — will be populated as activity tracking is implemented.
    """
    return success_response(data=[])
