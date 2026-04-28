from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.response import error_response, success_response
from app.models.api_key import ApiKey
from app.schemas.api_key import ApiKeyCreate, ApiKeyResponse
from app.services.encryption import FernetEncryption

router = APIRouter(prefix="/api/v1/api-keys", tags=["api-keys"])


def _key_to_dict(k: ApiKey) -> dict:
    return ApiKeyResponse.model_validate(k).model_dump(mode="json")


@router.get("")
def list_api_keys(db: Session = Depends(get_db)):
    keys = db.query(ApiKey).filter(ApiKey.is_active == True).all()  # noqa: E712
    return success_response(data=[_key_to_dict(k) for k in keys])


@router.post("", status_code=201)
def create_api_key(body: ApiKeyCreate, db: Session = Depends(get_db)):
    encrypted_key = FernetEncryption.encrypt(body.api_key)

    api_key = ApiKey(
        user_id=body.user_id,
        workspace_id=body.workspace_id,
        provider=body.provider,
        model=body.model,
        label=body.label,
        api_key_encrypted=encrypted_key,
    )
    db.add(api_key)
    db.commit()
    db.refresh(api_key)
    return success_response(data=_key_to_dict(api_key), message="API key created", status_code=201)


@router.get("/{key_id}")
def get_api_key(key_id: UUID, db: Session = Depends(get_db)):
    api_key = db.query(ApiKey).filter(ApiKey.id == key_id, ApiKey.is_active == True).first()  # noqa: E712
    if not api_key:
        return error_response(message=f"API key {key_id} not found", status_code=404)
    return success_response(data=_key_to_dict(api_key))


@router.delete("/{key_id}", status_code=204)
def delete_api_key(key_id: UUID, db: Session = Depends(get_db)):
    api_key = db.query(ApiKey).filter(ApiKey.id == key_id, ApiKey.is_active == True).first()  # noqa: E712
    if not api_key:
        return error_response(message=f"API key {key_id} not found", status_code=404)
    api_key.is_active = False
    api_key.updated_at = datetime.utcnow()
    db.commit()
    return None
