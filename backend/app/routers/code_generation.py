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
from app.schemas.code_generation import (
    CodeGenerationRequest,
    LanguageMapResponse,
    ParseBusinessRuleSQLRequest,
    ParseBusinessRuleSQLResponse,
)
from app.services.pipelines.components import build_component
from app.services.pipelines.components.kinds.rules.business_rule import parse_sql_to_business_rules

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
        # Resolve the qualified node type from config if a generic type is provided
        node_type = _resolve_qualified_type(request.node_type, request.config or {})

        # Resolve component from the factory
        component = build_component(node_type)

        # Normalize config
        config = request.config or {}
        normalized = component.normalize_config(config)

        # Generate code for each supported language
        result: dict[str, str] = {}
        for language in component.get_supported_languages():
            try:
                code = component.config_to_code(normalized, language)
                result[language] = code
            except ValueError:
                result[language] = ""

        # Ensure all required LanguageMapResponse fields are present
        for lang in ("sql", "python", "yaml", "json", "snowsql"):
            result.setdefault(lang, "")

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


@router.post("/parse-business-rule-sql", response_model=ParseBusinessRuleSQLResponse)
async def parse_business_rule_sql(
    request: ParseBusinessRuleSQLRequest,
    _: UserContext = Depends(get_current_user),
):
    """
    Parse arbitrary SQL into a BusinessRulesConfig for the visual rule builder.

    Supports FLAG mode (CASE WHEN … THEN 'pass'/'fail') and REJECT mode (WHERE clause).
    Never raises 500 — always returns a structured result with status/errors.
    """
    result = parse_sql_to_business_rules(request.sql, dialect=request.dialect)
    return ParseBusinessRuleSQLResponse(
        status=result.status,
        config=result.config,
        parsed_count=result.parsed_count,
        warnings=result.warnings,
        errors=result.errors,
    )


def _resolve_qualified_type(node_type: str, config: dict) -> str:
    """
    Resolve a possibly-generic node_type to a qualified one using config hints.
    E.g. "transform-pipeline" + config.transformType="filter" → "transform-pipeline:filter"
    """
    # Already qualified
    if ":" in node_type:
        return node_type

    # transform-pipeline nodes carry a transformType or subtype in their config
    if node_type == "transform-pipeline":
        transform_type = (
            config.get("transformType")
            or config.get("transform_type")
            or config.get("subtype")
        )
        if transform_type:
            return f"transform-pipeline:{transform_type}"

    # custom nodes may carry an action
    if node_type == "custom":
        action = config.get("action")
        if action:
            return f"custom:{action}"

    # rules nodes — try label-based resolution (already aliased in factory for bare "rules")
    # No further resolution needed — factory alias handles "rules" → "rules:business-rule"

    return node_type
