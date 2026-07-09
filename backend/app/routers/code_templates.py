"""
Code templates catalog router — read-only, global (not workspace-scoped).

Returns all code templates from the component factory registry.
🔒 PROTECTED: Requires Keycloak JWT — no workspace context needed.
"""

from fastapi import APIRouter, Depends

from app.core.auth import UserContext, get_current_user
from app.core.response import success_response
from app.services.pipelines.components.factory import COMPONENT_REGISTRY

router = APIRouter()


@router.get("")
async def list_code_templates(
    _: UserContext = Depends(get_current_user),
):
    """Return all code templates grouped by language from factory registry."""
    grouped: dict[str, dict[str, str]] = {}

    for node_type, cls in sorted(COMPONENT_REGISTRY.items()):
        instance = cls()
        templates = instance.get_templates()
        for language, template in templates.items():
            if language not in grouped:
                grouped[language] = {}
            grouped[language][node_type] = template

    # Transform to match the frontend expected format:
    # { language: [ { id, template_key, language, template, category, description } ] }
    result: dict[str, list[dict]] = {}
    for language, templates in grouped.items():
        result[language] = []
        for template_key, template in templates.items():
            instance = COMPONENT_REGISTRY[template_key]()
            result[language].append({
                "id": template_key,
                "template_key": template_key,
                "language": language,
                "template": template,
                "category": instance.get_category(),
                "description": instance.get_description(),
            })

    return success_response(data=result)
