"""
Code templates catalog router — read-only, global (not workspace-scoped).

Returns all code templates grouped by language from the code_templates table.
🔒 PROTECTED: Requires Keycloak JWT — no workspace context needed.
"""

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import UserContext, get_current_user
from app.core.database import get_db
from app.core.response import success_response
from app.models.data import CodeTemplate
from app.schemas.data import CodeTemplateResponse

router = APIRouter()


@router.get("")
async def list_code_templates(
    _: UserContext = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return all code templates grouped by language."""
    stmt = select(CodeTemplate).order_by(CodeTemplate.language, CodeTemplate.template_key)
    items = db.scalars(stmt).all()

    # Group by language
    grouped: dict[str, list[dict]] = {}
    for item in items:
        entry = CodeTemplateResponse.model_validate(item).model_dump(mode="json")
        grouped.setdefault(item.language, []).append(entry)

    return success_response(data=grouped)
