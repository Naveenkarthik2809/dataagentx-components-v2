"""
Cloud Credentials router — CRUD for encrypted AWS credentials scoped to pipeline projects.

🔒 PROTECTED: All endpoints require Keycloak JWT authentication.
All operations are workspace-scoped via get_workspace_context.
The encrypted_aws_secret_access_key is NEVER included in any response.
"""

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
from app.services.encryption_service import EncryptionService

router = APIRouter(dependencies=[Depends(get_current_user)])


# ── Pydantic Schemas ──


class CloudCredentialCreate(PydanticBaseModel):
    """Request schema for creating a cloud credential."""

    credential_name: str = Field(..., min_length=1, max_length=255)
    provider: str = Field(default="aws", pattern=r"^aws$")
    aws_access_key_id: str = Field(..., min_length=16, max_length=128)
    aws_secret_access_key: str = Field(..., min_length=1)
    region: str | None = Field(default=None, max_length=64)


class CloudCredentialUpdate(PydanticBaseModel):
    """Request schema for updating a cloud credential."""

    credential_name: str | None = Field(default=None, min_length=1, max_length=255)
    aws_access_key_id: str | None = Field(default=None, min_length=16, max_length=128)
    aws_secret_access_key: str | None = Field(default=None, min_length=1)
    region: str | None = None


class CloudCredentialResponse(PydanticBaseModel):
    """Response schema — never includes the encrypted secret."""

    id: str
    pipeline_project_id: str
    provider: str
    credential_name: str
    aws_access_key_id: str
    region: str | None
    created_at: str
    updated_at: str

    model_config = {"from_attributes": True}


# ── Helpers ──


def _to_response(credential: CloudCredential) -> dict:
    """Convert a CloudCredential model to a response dict (no secret)."""
    return CloudCredentialResponse(
        id=str(credential.id),
        pipeline_project_id=str(credential.pipeline_project_id),
        provider=credential.provider,
        credential_name=credential.credential_name,
        aws_access_key_id=credential.aws_access_key_id,
        region=credential.region,
        created_at=credential.created_at.isoformat(),
        updated_at=credential.updated_at.isoformat(),
    ).model_dump(mode="json")


def _is_credential_referenced(
    db: Session, credential_id: UUID, project_id: UUID, workspace_id: UUID
) -> bool:
    """Check if a credential is referenced by any s3-load node in the project's pipelines."""
    pipelines = (
        db.query(Pipeline)
        .filter(
            Pipeline.pipeline_project_id == project_id,
            Pipeline.workspace_id == workspace_id,
            Pipeline.deleted_at.is_(None),
        )
        .all()
    )

    credential_id_str = str(credential_id)

    for pipeline in pipelines:
        drafts = pipeline.drafts or []
        for draft in drafts:
            nodes = draft.get("nodes", []) if isinstance(draft, dict) else []
            for node in nodes:
                if node.get("type") == "s3-load":
                    config = node.get("config", {}) or node.get("data", {}).get("config", {}) or {}
                    if config.get("credentialId") == credential_id_str:
                        return True
    return False


# ── Endpoints ──


@router.post("/{project_id}/credentials", status_code=201)
async def create_credential(
    project_id: str,
    body: CloudCredentialCreate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Create a new cloud credential — encrypts secret before storage."""
    encryption_service = EncryptionService()
    encrypted_secret = encryption_service.encrypt(body.aws_secret_access_key)

    credential = CloudCredential(
        workspace_id=ctx.workspace_id,
        pipeline_project_id=UUID(project_id),
        provider=body.provider,
        credential_name=body.credential_name,
        aws_access_key_id=body.aws_access_key_id,
        encrypted_aws_secret_access_key=encrypted_secret,
        region=body.region,
        created_by=ctx.user.user_id,
        updated_by=ctx.user.user_id,
    )
    db.add(credential)
    db.commit()
    db.refresh(credential)

    return success_response(data=_to_response(credential), status_code=201)


@router.get("/{project_id}/credentials")
async def list_credentials(
    project_id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """List all non-deleted credentials for a pipeline project (no secrets)."""
    credentials = (
        db.query(CloudCredential)
        .filter(
            CloudCredential.pipeline_project_id == UUID(project_id),
            CloudCredential.workspace_id == ctx.workspace_id,
            CloudCredential.deleted_at.is_(None),
        )
        .order_by(CloudCredential.created_at.desc())
        .all()
    )

    data = [_to_response(c) for c in credentials]
    return success_response(data=data)


@router.get("/{project_id}/credentials/{credential_id}")
async def get_credential(
    project_id: str,
    credential_id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Get a single credential by ID (no secret)."""
    credential = (
        db.query(CloudCredential)
        .filter(
            CloudCredential.id == UUID(credential_id),
            CloudCredential.pipeline_project_id == UUID(project_id),
            CloudCredential.workspace_id == ctx.workspace_id,
            CloudCredential.deleted_at.is_(None),
        )
        .first()
    )

    if credential is None:
        raise HTTPException(status_code=404, detail="Credential not found")

    return success_response(data=_to_response(credential))


@router.put("/{project_id}/credentials/{credential_id}")
async def update_credential(
    project_id: str,
    credential_id: str,
    body: CloudCredentialUpdate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Update a credential — re-encrypts secret if provided."""
    credential = (
        db.query(CloudCredential)
        .filter(
            CloudCredential.id == UUID(credential_id),
            CloudCredential.pipeline_project_id == UUID(project_id),
            CloudCredential.workspace_id == ctx.workspace_id,
            CloudCredential.deleted_at.is_(None),
        )
        .first()
    )

    if credential is None:
        raise HTTPException(status_code=404, detail="Credential not found")

    # Update fields that were provided
    update_data = body.model_dump(exclude_unset=True)

    if "credential_name" in update_data and update_data["credential_name"] is not None:
        credential.credential_name = update_data["credential_name"]

    if "aws_access_key_id" in update_data and update_data["aws_access_key_id"] is not None:
        credential.aws_access_key_id = update_data["aws_access_key_id"]

    if "aws_secret_access_key" in update_data and update_data["aws_secret_access_key"] is not None:
        encryption_service = EncryptionService()
        credential.encrypted_aws_secret_access_key = encryption_service.encrypt(
            update_data["aws_secret_access_key"]
        )

    if "region" in update_data:
        credential.region = update_data["region"]

    credential.updated_by = ctx.user.user_id
    credential.updated_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(credential)

    return success_response(data=_to_response(credential))


@router.delete("/{project_id}/credentials/{credential_id}", status_code=204)
async def delete_credential(
    project_id: str,
    credential_id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Soft-delete a credential — returns 409 if referenced by an s3-load node."""
    credential = (
        db.query(CloudCredential)
        .filter(
            CloudCredential.id == UUID(credential_id),
            CloudCredential.pipeline_project_id == UUID(project_id),
            CloudCredential.workspace_id == ctx.workspace_id,
            CloudCredential.deleted_at.is_(None),
        )
        .first()
    )

    if credential is None:
        raise HTTPException(status_code=404, detail="Credential not found")

    # Check if credential is referenced by any s3-load node
    if _is_credential_referenced(
        db, UUID(credential_id), UUID(project_id), ctx.workspace_id
    ):
        raise HTTPException(
            status_code=409,
            detail="Credential is referenced by one or more S3 Load nodes and cannot be deleted",
        )

    credential.deleted_at = datetime.now(timezone.utc)
    credential.updated_by = ctx.user.user_id
    db.commit()
