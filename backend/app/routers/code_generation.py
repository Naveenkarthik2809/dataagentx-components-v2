"""
Code generation router — resolves node config against DB templates and returns
generated code in all 5 supported languages (SQL, Python, YAML, JSON, SnowSQL).

🔒 PROTECTED: Requires Keycloak JWT.
"""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.auth import UserContext, get_current_user
from app.core.database import get_db
from app.core.response import success_response
from app.schemas.code_generation import CodeGenerationRequest, LanguageMapResponse
from app.services.pipelines.code_generator import generate_code

router = APIRouter()


@router.post("/generate")
async def generate_node_code(
    request: CodeGenerationRequest,
    _: UserContext = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Generate code in all 5 languages for a pipeline node configuration."""
    result = generate_code(request, db)
    return success_response(data=LanguageMapResponse(**result).model_dump())
