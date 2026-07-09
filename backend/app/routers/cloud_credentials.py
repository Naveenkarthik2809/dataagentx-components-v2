from datetime import datetime, timezone
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel as PydanticBaseModel, Field
from sqlalchemy.orm import Session
from app.core.auth import get_current_user
from app.core.database import get_db
from app.core.response import success_response
from app.core.workspace import WorkspaceContext, get_workspace_context
from app.models.cloud_credentials import CloudCredential
from app.models.pipelines import Pipeline
from app.services.pipelines.credential_resolver import encrypt_credential_config

router = APIRouter(dependencies=[Depends(get_current_user)])

class CloudCredentialCreate(PydanticBaseModel):
    credential_name: str = Field(..., min_length=1, max_length=255)
    provider: str = Field(default='s3')
    config: dict = Field(...)

class CloudCredentialUpdate(PydanticBaseModel):
    credential_name: str | None = Field(default=None, min_length=1, max_length=255)
    config: dict | None = Field(default=None)

class CloudCredentialResponse(PydanticBaseModel):
    id: str
    pipeline_project_id: str
    provider: str
    credential_name: str
    config: dict
    created_at: str
    updated_at: str
    model_config = {'from_attributes': True}

def _redact_config(provider: str, config: dict) -> dict:
    try:
        from app.services.connectors.factory import build_connector
        connector = build_connector(provider)
        password_fields = {f['name'] for f in connector.get_credential_fields() if f.get('type') == 'password'}
    except Exception:
        password_fields = set()
    return {k: v for k, v in (config or {}).items() if k not in password_fields}

def _to_response(credential: CloudCredential) -> dict:
    return CloudCredentialResponse(
        id=str(credential.id),
        pipeline_project_id=str(credential.pipeline_project_id),
        provider=credential.provider,
        credential_name=credential.credential_name,
        config=_redact_config(credential.provider, credential.config),
        created_at=credential.created_at.isoformat(),
        updated_at=credential.updated_at.isoformat(),
    ).model_dump(mode='json')

def _is_credential_referenced(db: Session, credential_id: UUID, project_id: UUID, workspace_id: UUID) -> bool:
    pipelines = db.query(Pipeline).filter(
        Pipeline.pipeline_project_id == project_id,
        Pipeline.workspace_id == workspace_id,
        Pipeline.deleted_at.is_(None),
    ).all()
    credential_id_str = str(credential_id)
    for pipeline in pipelines:
        for draft in (pipeline.drafts or []):
            for node in (draft.get('nodes', []) if isinstance(draft, dict) else []):
                if node.get('type') == 's3-load':
                    cfg = node.get('config', {}) or node.get('data', {}).get('config', {}) or {}
                    if cfg.get('credentialId') == credential_id_str:
                        return True
    return False

@router.post('/{project_id}/credentials', status_code=201)
async def create_credential(project_id: str, body: CloudCredentialCreate, ctx: WorkspaceContext = Depends(get_workspace_context), db: Session = Depends(get_db)):
    encrypted_config = encrypt_credential_config(body.provider, body.config)
    credential = CloudCredential(workspace_id=ctx.workspace_id, pipeline_project_id=UUID(project_id), provider=body.provider, credential_name=body.credential_name, config=encrypted_config, created_by=ctx.user.user_id, updated_by=ctx.user.user_id)
    db.add(credential)
    db.commit()
    db.refresh(credential)
    return success_response(data=_to_response(credential), status_code=201)

@router.get('/{project_id}/credentials')
async def list_credentials(project_id: str, ctx: WorkspaceContext = Depends(get_workspace_context), db: Session = Depends(get_db)):
    credentials = db.query(CloudCredential).filter(CloudCredential.pipeline_project_id == UUID(project_id), CloudCredential.workspace_id == ctx.workspace_id, CloudCredential.deleted_at.is_(None)).order_by(CloudCredential.created_at.desc()).all()
    return success_response(data=[_to_response(c) for c in credentials])

@router.get('/{project_id}/credentials/{credential_id}')
async def get_credential(project_id: str, credential_id: str, ctx: WorkspaceContext = Depends(get_workspace_context), db: Session = Depends(get_db)):
    credential = db.query(CloudCredential).filter(CloudCredential.id == UUID(credential_id), CloudCredential.pipeline_project_id == UUID(project_id), CloudCredential.workspace_id == ctx.workspace_id, CloudCredential.deleted_at.is_(None)).first()
    if credential is None:
        raise HTTPException(status_code=404, detail='Credential not found')
    return success_response(data=_to_response(credential))

@router.put('/{project_id}/credentials/{credential_id}')
async def update_credential(project_id: str, credential_id: str, body: CloudCredentialUpdate, ctx: WorkspaceContext = Depends(get_workspace_context), db: Session = Depends(get_db)):
    credential = db.query(CloudCredential).filter(CloudCredential.id == UUID(credential_id), CloudCredential.pipeline_project_id == UUID(project_id), CloudCredential.workspace_id == ctx.workspace_id, CloudCredential.deleted_at.is_(None)).first()
    if credential is None:
        raise HTTPException(status_code=404, detail='Credential not found')
    update_data = body.model_dump(exclude_unset=True)
    if 'credential_name' in update_data and update_data['credential_name'] is not None:
        credential.credential_name = update_data['credential_name']
    if 'config' in update_data and update_data['config'] is not None:
        credential.config = encrypt_credential_config(credential.provider, update_data['config'])
    credential.updated_by = ctx.user.user_id
    credential.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(credential)
    return success_response(data=_to_response(credential))

@router.delete('/{project_id}/credentials/{credential_id}', status_code=204)
async def delete_credential(project_id: str, credential_id: str, ctx: WorkspaceContext = Depends(get_workspace_context), db: Session = Depends(get_db)):
    credential = db.query(CloudCredential).filter(CloudCredential.id == UUID(credential_id), CloudCredential.pipeline_project_id == UUID(project_id), CloudCredential.workspace_id == ctx.workspace_id, CloudCredential.deleted_at.is_(None)).first()
    if credential is None:
        raise HTTPException(status_code=404, detail='Credential not found')
    if _is_credential_referenced(db, UUID(credential_id), UUID(project_id), ctx.workspace_id):
        raise HTTPException(status_code=409, detail='Credential is referenced by one or more S3 Load nodes and cannot be deleted')
    credential.deleted_at = datetime.now(timezone.utc)
    credential.updated_by = ctx.user.user_id
    db.commit()
