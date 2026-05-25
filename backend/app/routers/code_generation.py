"""
Code generation router — resolves node config against DB templates and returns
generated code in all 5 supported languages (SQL, Python, YAML, JSON, SnowSQL).

🔒 PROTECTED: Requires Keycloak JWT.
"""

import logging

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.auth import UserContext, get_current_user
from app.core.database import get_db
from app.core.response import success_response
from app.schemas.code_generation import CodeGenerationRequest, LanguageMapResponse
from app.services.pipelines.code_generator import generate_code

logger = logging.getLogger(__name__)

router = APIRouter()


@router.post("/generate")
async def generate_node_code(
    request: CodeGenerationRequest,
    _: UserContext = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Generate code in all 5 languages for a pipeline node configuration."""
    try:
        result = generate_code(request, db)
        return success_response(data=LanguageMapResponse(**result).model_dump())
    except SQLAlchemyError as exc:
        logger.error("DB error during code generation for node_type=%s: %s", request.node_type, exc)
        raise HTTPException(status_code=503, detail="Database unavailable — could not fetch code templates") from exc
    except (KeyError, TypeError, ValueError) as exc:
        logger.warning("Config error during code generation for node_type=%s label=%s: %s", request.node_type, request.node_label, exc)
        raise HTTPException(status_code=422, detail=f"Invalid node configuration: {exc}") from exc
    except Exception as exc:
        logger.exception("Unexpected error during code generation for node_type=%s", request.node_type)
        raise HTTPException(status_code=500, detail="Code generation failed — see server logs for details") from exc
