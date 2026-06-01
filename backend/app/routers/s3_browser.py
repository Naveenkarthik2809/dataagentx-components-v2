"""
S3 Browser router — Browse S3 buckets and objects using stored cloud credentials.

🔒 PROTECTED: All endpoints require Keycloak JWT authentication.
All operations are workspace-scoped via get_workspace_context.
Credentials are decrypted server-side only for the duration of the S3 API call.
"""

import logging
from uuid import UUID

import boto3
from botocore.exceptions import ClientError, NoCredentialsError
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.database import get_db
from app.core.response import success_response
from app.core.workspace import WorkspaceContext, get_workspace_context
from app.models.cloud_credentials import CloudCredential
from app.services.pipelines.credential_resolver import resolve_cloud_credential

logger = logging.getLogger(__name__)

router = APIRouter(dependencies=[Depends(get_current_user)])


# ── Pydantic Schemas ──────────────────────────────────────────────────────────


class S3BrowseRequest(BaseModel):
    """Request to browse S3 objects."""
    bucket: str | None = Field(None, description="Bucket name. If None, lists all buckets.")
    prefix: str = Field(default="", description="Object prefix (folder path) to list.")
    delimiter: str = Field(default="/", description="Delimiter for folder grouping.")


class S3BucketItem(BaseModel):
    """A single S3 bucket."""
    name: str
    creation_date: str | None = None


class S3ObjectItem(BaseModel):
    """A single S3 object or folder prefix."""
    key: str
    display_name: str
    is_folder: bool
    size: int | None = None
    last_modified: str | None = None
    extension: str | None = None


class S3BrowseResponse(BaseModel):
    """Response from S3 browse."""
    buckets: list[S3BucketItem] | None = None
    objects: list[S3ObjectItem] | None = None
    current_bucket: str | None = None
    current_prefix: str = ""
    s3_url: str | None = None


# ── Helpers ───────────────────────────────────────────────────────────────────


def _get_s3_client(creds: dict, region: str | None = None):
    """Create a boto3 S3 client from resolved credential dict."""
    session_kwargs = {
        "aws_access_key_id": creds.get("access_key_id", ""),
        "aws_secret_access_key": creds.get("secret_access_key", ""),
    }
    effective_region = region or creds.get("region")
    if effective_region:
        session_kwargs["region_name"] = effective_region

    session = boto3.Session(**session_kwargs)
    return session.client("s3")


# ── Endpoints ─────────────────────────────────────────────────────────────────


@router.post("/{project_id}/credentials/{credential_id}/s3-browse")
async def browse_s3(
    project_id: str,
    credential_id: str,
    body: S3BrowseRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Browse S3 buckets and objects using a stored cloud credential.

    - If `bucket` is None: lists all accessible buckets.
    - If `bucket` is provided: lists objects/folders at the given prefix.
    """
    # Fetch and validate credential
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

    creds = resolve_cloud_credential(db, credential_id)
    if not creds:
        raise HTTPException(status_code=400, detail="Credential could not be resolved")

    try:
        s3_client = _get_s3_client(creds)
    except Exception as e:
        logger.error("Failed to create S3 client: %s", e)
        raise HTTPException(status_code=500, detail=f"Failed to connect to AWS: {str(e)}")

    try:
        if body.bucket is None:
            # List all buckets
            response = s3_client.list_buckets()
            buckets = [
                S3BucketItem(
                    name=b["Name"],
                    creation_date=b["CreationDate"].isoformat() if b.get("CreationDate") else None,
                )
                for b in response.get("Buckets", [])
            ]
            return success_response(data=S3BrowseResponse(
                buckets=buckets,
                current_bucket=None,
                current_prefix="",
            ).model_dump(mode="json"))
        else:
            # List objects in bucket at prefix
            paginator = s3_client.get_paginator("list_objects_v2")
            pages = paginator.paginate(
                Bucket=body.bucket,
                Prefix=body.prefix,
                Delimiter=body.delimiter,
                MaxKeys=200,
            )

            objects: list[S3ObjectItem] = []

            for page in pages:
                # Folders (common prefixes)
                for prefix_info in page.get("CommonPrefixes", []):
                    prefix_key = prefix_info["Prefix"]
                    # Display name is the last folder segment
                    display = prefix_key[len(body.prefix):].rstrip("/")
                    if display:
                        objects.append(S3ObjectItem(
                            key=prefix_key,
                            display_name=display + "/",
                            is_folder=True,
                        ))

                # Files
                for obj in page.get("Contents", []):
                    key = obj["Key"]
                    # Skip the prefix itself
                    if key == body.prefix:
                        continue
                    display = key[len(body.prefix):]
                    if not display:
                        continue
                    # Get file extension
                    ext = None
                    if "." in display:
                        ext = display.rsplit(".", 1)[-1].lower()
                    objects.append(S3ObjectItem(
                        key=key,
                        display_name=display,
                        is_folder=False,
                        size=obj.get("Size"),
                        last_modified=obj["LastModified"].isoformat() if obj.get("LastModified") else None,
                        extension=ext,
                    ))

                # Only take first page for performance
                break

            # Build the S3 URL for the current location
            s3_url = f"s3://{body.bucket}/{body.prefix}" if body.prefix else f"s3://{body.bucket}/"

            return success_response(data=S3BrowseResponse(
                objects=objects,
                current_bucket=body.bucket,
                current_prefix=body.prefix,
                s3_url=s3_url,
            ).model_dump(mode="json"))

    except ClientError as e:
        error_code = e.response.get("Error", {}).get("Code", "Unknown")
        error_msg = e.response.get("Error", {}).get("Message", str(e))
        logger.error("S3 browse error [%s]: %s", error_code, error_msg)
        raise HTTPException(status_code=400, detail=f"S3 error ({error_code}): {error_msg}")
    except NoCredentialsError:
        raise HTTPException(status_code=401, detail="Invalid AWS credentials")
    except Exception as e:
        logger.error("S3 browse unexpected error: %s", e)
        raise HTTPException(status_code=500, detail=f"S3 browse failed: {str(e)}")
