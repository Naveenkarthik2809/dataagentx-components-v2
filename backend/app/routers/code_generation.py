"""
Code generation router — resolves node config via the component factory and returns
generated code in all supported languages for the given node type.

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
from app.services.pipelines.components import build_component

logger = logging.getLogger(__name__)

router = APIRouter()


@router.post("/generate")
async def generate_node_code(
    request: CodeGenerationRequest,
    _: UserContext = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Generate code in all supported languages for a pipeline node configuration."""
    try:
        # Resolve component from the factory
        component = build_component(request.node_type)

        # Normalize config
        config = request.config or {}
        normalized = component.normalize_config(config)

        # Generate code for each supported language
        result = {}
        for language in component.get_supported_languages():
            try:
                code = component.config_to_code(normalized, language)
                result[language] = code
            except ValueError:
                result[language] = ""

        return success_response(data=LanguageMapResponse(**result).model_dump())
    except ValueError as exc:
        logger.warning("Config error during code generation for node_type=%s label=%s: %s", request.node_type, request.node_label, exc)
        raise HTTPException(status_code=422, detail=f"Invalid node configuration: {exc}") from exc
    except SQLAlchemyError as exc:
        logger.error("DB error during code generation for node_type=%s: %s", request.node_type, exc)
        raise HTTPException(status_code=503, detail="Database unavailable") from exc
    except Exception as exc:
        logger.exception("Unexpected error during code generation for node_type=%s", request.node_type)
        raise HTTPException(status_code=500, detail="Code generation failed — see server logs for details") from exc
