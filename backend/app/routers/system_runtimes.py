"""
System Runtimes router — CRUD + test-connection for system-level runtimes.

System runtimes are NOT workspace-scoped — they are shared across all workspaces.
Any authenticated user can list runtimes. Create/update/delete require admin access.
"""

import os
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.database import get_db
from app.core.response import success_response
from app.models.system_runtimes import SystemRuntime
from app.schemas.system_runtimes import (
    SystemRuntimeCreate,
    SystemRuntimeResponse,
    SystemRuntimeUpdate,
)
from app.services.runtimes.credential_encryptor import CredentialEncryptor
from app.services.runtimes.factory import get_runtime_provider

router = APIRouter(dependencies=[Depends(get_current_user)])


def _get_encryptor() -> CredentialEncryptor:
    """Build a CredentialEncryptor using the configured encryption key."""
    encryption_key = os.environ.get("ENCRYPTION_KEY", "")
    if not encryption_key:
        raise HTTPException(
            status_code=500,
            detail="ENCRYPTION_KEY is not configured on the server.",
        )
    return CredentialEncryptor(encryption_key)


# ─── CRUD Endpoints ───────────────────────────────────────────────────────────


@router.get("")
async def list_system_runtimes(
    db: Session = Depends(get_db),
):
    """List all active system runtimes.

    System-level resource — no workspace scoping.
    Sensitive config fields are masked in the response.
    """
    runtimes = (
        db.query(SystemRuntime)
        .filter(SystemRuntime.is_active.is_(True))
        .order_by(SystemRuntime.name)
        .all()
    )

    encryptor = _get_encryptor()
    results = []
    for runtime in runtimes:
        masked_config = encryptor.mask_config(dict(runtime.config or {}))
        results.append(
            SystemRuntimeResponse(
                id=runtime.id,
                name=runtime.name,
                runtime_type=runtime.runtime_type,
                config=masked_config,
                status=runtime.status,
                created_at=runtime.created_at,
                updated_at=runtime.updated_at,
            )
        )

    return success_response(data=[r.model_dump(mode="json") for r in results])


@router.get("/{id}")
async def get_system_runtime(
    id: str,
    db: Session = Depends(get_db),
):
    """Get a single system runtime by ID."""
    runtime = (
        db.query(SystemRuntime)
        .filter(SystemRuntime.id == UUID(id))
        .first()
    )

    if runtime is None:
        raise HTTPException(status_code=404, detail="System runtime not found")

    encryptor = _get_encryptor()
    masked_config = encryptor.mask_config(dict(runtime.config or {}))

    result = SystemRuntimeResponse(
        id=runtime.id,
        name=runtime.name,
        runtime_type=runtime.runtime_type,
        config=masked_config,
        status=runtime.status,
        created_at=runtime.created_at,
        updated_at=runtime.updated_at,
    )
    return success_response(data=result.model_dump(mode="json"))


@router.post("", status_code=201)
async def create_system_runtime(
    body: SystemRuntimeCreate,
    db: Session = Depends(get_db),
):
    """Create a new system runtime. Sensitive config fields are encrypted."""
    encryptor = _get_encryptor()

    config = dict(body.config) if body.config else {}
    encrypted_config = encryptor.encrypt_config(config)

    runtime = SystemRuntime(
        name=body.name,
        runtime_type=body.runtime_type,
        config=encrypted_config,
        status=body.status,
    )

    db.add(runtime)
    db.commit()
    db.refresh(runtime)

    masked_config = encryptor.mask_config(dict(runtime.config or {}))
    result = SystemRuntimeResponse(
        id=runtime.id,
        name=runtime.name,
        runtime_type=runtime.runtime_type,
        config=masked_config,
        status=runtime.status,
        created_at=runtime.created_at,
        updated_at=runtime.updated_at,
    )
    return success_response(data=result.model_dump(mode="json"), status_code=201)


@router.put("/{id}")
async def update_system_runtime(
    id: str,
    body: SystemRuntimeUpdate,
    db: Session = Depends(get_db),
):
    """Update an existing system runtime."""
    runtime = (
        db.query(SystemRuntime)
        .filter(SystemRuntime.id == UUID(id))
        .first()
    )

    if runtime is None:
        raise HTTPException(status_code=404, detail="System runtime not found")

    encryptor = _get_encryptor()
    update_data = body.model_dump(exclude_unset=True)

    if "config" in update_data and update_data["config"] is not None:
        update_data["config"] = encryptor.encrypt_config(dict(update_data["config"]))

    for field, value in update_data.items():
        setattr(runtime, field, value)

    db.commit()
    db.refresh(runtime)

    masked_config = encryptor.mask_config(dict(runtime.config or {}))
    result = SystemRuntimeResponse(
        id=runtime.id,
        name=runtime.name,
        runtime_type=runtime.runtime_type,
        config=masked_config,
        status=runtime.status,
        created_at=runtime.created_at,
        updated_at=runtime.updated_at,
    )
    return success_response(data=result.model_dump(mode="json"))


@router.delete("/{id}", status_code=204)
async def delete_system_runtime(
    id: str,
    db: Session = Depends(get_db),
):
    """Delete a system runtime (hard delete)."""
    runtime = (
        db.query(SystemRuntime)
        .filter(SystemRuntime.id == UUID(id))
        .first()
    )

    if runtime is None:
        raise HTTPException(status_code=404, detail="System runtime not found")

    db.delete(runtime)
    db.commit()


# ─── Test Connection ──────────────────────────────────────────────────────────


@router.post("/{id}/test-connection")
async def test_connection(
    id: str,
    db: Session = Depends(get_db),
):
    """Test connectivity to a system runtime."""
    runtime = (
        db.query(SystemRuntime)
        .filter(SystemRuntime.id == UUID(id))
        .first()
    )

    if runtime is None:
        raise HTTPException(status_code=404, detail="System runtime not found")

    encryptor = _get_encryptor()
    decrypted_config = encryptor.decrypt_config(dict(runtime.config or {}))

    try:
        provider = get_runtime_provider(runtime.runtime_type, decrypted_config)
        result = provider.validate_connection()
        return success_response(data={"status": "success", "connected": result})
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(
            status_code=502,
            detail=f"Connection test failed: {str(e)}",
        )
