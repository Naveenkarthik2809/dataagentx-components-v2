"""
System Runtimes router — CRUD + test-connection + schema discovery + DDL operations.
"""

import os
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.workspace import WorkspaceContext, get_workspace_context
from app.models.system_runtimes import SystemRuntime
from app.schemas.execution import (
    DDLRequest,
    DDLResponse,
    SchemaDiscoveryResponse,
)
from app.schemas.system_runtimes import (
    SystemRuntimeCreate,
    SystemRuntimeResponse,
    SystemRuntimeUpdate,
)
from app.services.runtimes.credential_encryptor import CredentialEncryptor
from app.services.runtimes.factory import get_runtime_provider

router = APIRouter()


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


@router.get("", response_model=list[SystemRuntimeResponse])
async def list_system_runtimes(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """List all non-deleted system runtimes for the workspace.

    Sensitive config fields (password, private_key, token, secret, passphrase)
    are masked in the response.
    """
    runtimes = (
        db.query(SystemRuntime)
        .filter(
            SystemRuntime.workspace_id == ctx.workspace_id,
            SystemRuntime.deleted_at.is_(None),
        )
        .order_by(SystemRuntime.created_at.desc())
        .all()
    )

    encryptor = _get_encryptor()
    results = []
    for runtime in runtimes:
        masked_config = encryptor.mask_config(dict(runtime.config or {}))
        results.append(
            SystemRuntimeResponse(
                id=runtime.id,
                workspace_id=runtime.workspace_id,
                name=runtime.name,
                runtime_type=runtime.runtime_type,
                config=masked_config,
                status=runtime.status,
                created_at=runtime.created_at,
                updated_at=runtime.updated_at,
                created_by=runtime.created_by,
                updated_by=runtime.updated_by,
                deleted_at=runtime.deleted_at,
            )
        )

    return results


@router.post("", response_model=SystemRuntimeResponse, status_code=201)
async def create_system_runtime(
    body: SystemRuntimeCreate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Create a new system runtime.

    Sensitive config fields are encrypted before storage.
    """
    encryptor = _get_encryptor()

    # Encrypt sensitive fields in config
    config = dict(body.config) if body.config else {}
    encrypted_config = encryptor.encrypt_config(config)

    runtime = SystemRuntime(
        workspace_id=ctx.workspace_id,
        name=body.name,
        runtime_type=body.runtime_type,
        config=encrypted_config,
        status=body.status,
        created_by=ctx.user.user_id,
        updated_by=ctx.user.user_id,
    )

    db.add(runtime)
    db.commit()
    db.refresh(runtime)

    # Return with masked config
    masked_config = encryptor.mask_config(dict(runtime.config or {}))
    return SystemRuntimeResponse(
        id=runtime.id,
        workspace_id=runtime.workspace_id,
        name=runtime.name,
        runtime_type=runtime.runtime_type,
        config=masked_config,
        status=runtime.status,
        created_at=runtime.created_at,
        updated_at=runtime.updated_at,
        created_by=runtime.created_by,
        updated_by=runtime.updated_by,
        deleted_at=runtime.deleted_at,
    )


@router.put("/{id}", response_model=SystemRuntimeResponse)
async def update_system_runtime(
    id: str,
    body: SystemRuntimeUpdate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Update an existing system runtime.

    Sensitive config fields are encrypted on update.
    """
    runtime = (
        db.query(SystemRuntime)
        .filter(
            SystemRuntime.id == UUID(id),
            SystemRuntime.workspace_id == ctx.workspace_id,
            SystemRuntime.deleted_at.is_(None),
        )
        .first()
    )

    if runtime is None:
        raise HTTPException(status_code=404, detail="System runtime not found")

    encryptor = _get_encryptor()
    update_data = body.model_dump(exclude_unset=True)

    # Encrypt sensitive fields if config is being updated
    if "config" in update_data and update_data["config"] is not None:
        update_data["config"] = encryptor.encrypt_config(dict(update_data["config"]))

    for field, value in update_data.items():
        setattr(runtime, field, value)

    runtime.updated_by = ctx.user.user_id

    db.commit()
    db.refresh(runtime)

    # Return with masked config
    masked_config = encryptor.mask_config(dict(runtime.config or {}))
    return SystemRuntimeResponse(
        id=runtime.id,
        workspace_id=runtime.workspace_id,
        name=runtime.name,
        runtime_type=runtime.runtime_type,
        config=masked_config,
        status=runtime.status,
        created_at=runtime.created_at,
        updated_at=runtime.updated_at,
        created_by=runtime.created_by,
        updated_by=runtime.updated_by,
        deleted_at=runtime.deleted_at,
    )


@router.delete("/{id}", status_code=204)
async def delete_system_runtime(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Soft-delete a system runtime."""
    from datetime import datetime, timezone

    runtime = (
        db.query(SystemRuntime)
        .filter(
            SystemRuntime.id == UUID(id),
            SystemRuntime.workspace_id == ctx.workspace_id,
            SystemRuntime.deleted_at.is_(None),
        )
        .first()
    )

    if runtime is None:
        raise HTTPException(status_code=404, detail="System runtime not found")

    runtime.deleted_at = datetime.now(timezone.utc)
    runtime.updated_by = ctx.user.user_id

    db.commit()


# ─── Test Connection ──────────────────────────────────────────────────────────


@router.post("/{id}/test-connection")
async def test_connection(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Test connectivity to a system runtime.

    Decrypts stored credentials, instantiates the runtime provider,
    and calls validate_connection() to verify reachability.
    """
    runtime = (
        db.query(SystemRuntime)
        .filter(
            SystemRuntime.id == UUID(id),
            SystemRuntime.workspace_id == ctx.workspace_id,
            SystemRuntime.deleted_at.is_(None),
        )
        .first()
    )

    if runtime is None:
        raise HTTPException(status_code=404, detail="System runtime not found")

    encryptor = _get_encryptor()

    # Decrypt config for provider use
    decrypted_config = encryptor.decrypt_config(dict(runtime.config or {}))

    try:
        provider = get_runtime_provider(runtime.runtime_type, decrypted_config)
        result = provider.validate_connection()
        return {"status": "success", "connected": result}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(
            status_code=502,
            detail=f"Connection test failed: {str(e)}",
        )


# ─── Schema Discovery ─────────────────────────────────────────────────────────


@router.get("/{id}/schema", response_model=SchemaDiscoveryResponse)
async def discover_schema(
    id: str,
    level: str = Query(..., description="Discovery level: databases, schemas, tables, table_details"),
    database: str | None = Query(None, description="Database name (required for schemas, tables, table_details)"),
    schema_name: str | None = Query(None, alias="schema", description="Schema name (required for tables, table_details)"),
    table: str | None = Query(None, description="Table name (required for table_details)"),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Discover schema metadata from the runtime at the specified level.

    Validates required parameters per level:
    - databases: no additional params needed
    - schemas: requires database
    - tables: requires database + schema
    - table_details: requires database + schema + table
    """
    # Validate level
    valid_levels = {"databases", "schemas", "tables", "table_details"}
    if level not in valid_levels:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid level '{level}'. Must be one of: {', '.join(sorted(valid_levels))}",
        )

    # Validate required params per level
    if level == "schemas" and not database:
        raise HTTPException(
            status_code=400,
            detail="Parameter 'database' is required for level 'schemas'",
        )
    if level == "tables":
        if not database:
            raise HTTPException(
                status_code=400,
                detail="Parameter 'database' is required for level 'tables'",
            )
        if not schema_name:
            raise HTTPException(
                status_code=400,
                detail="Parameter 'schema' is required for level 'tables'",
            )
    if level == "table_details":
        if not database:
            raise HTTPException(
                status_code=400,
                detail="Parameter 'database' is required for level 'table_details'",
            )
        if not schema_name:
            raise HTTPException(
                status_code=400,
                detail="Parameter 'schema' is required for level 'table_details'",
            )
        if not table:
            raise HTTPException(
                status_code=400,
                detail="Parameter 'table' is required for level 'table_details'",
            )

    # Fetch runtime
    runtime = (
        db.query(SystemRuntime)
        .filter(
            SystemRuntime.id == UUID(id),
            SystemRuntime.workspace_id == ctx.workspace_id,
            SystemRuntime.deleted_at.is_(None),
        )
        .first()
    )

    if runtime is None:
        raise HTTPException(status_code=404, detail="System runtime not found")

    encryptor = _get_encryptor()
    decrypted_config = encryptor.decrypt_config(dict(runtime.config or {}))

    try:
        provider = get_runtime_provider(runtime.runtime_type, decrypted_config)
        result = provider.discover_schema(
            level=level,
            database=database,
            schema=schema_name,
            table=table,
        )

        return SchemaDiscoveryResponse(
            level=level,
            items=result.get("items", []),
            database=database,
            schema_name=schema_name,
            table=table,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(
            status_code=502,
            detail=f"Schema discovery failed: {str(e)}",
        )


# ─── DDL Operations ───────────────────────────────────────────────────────────


def _validate_ddl_definition(request: DDLRequest) -> list[str]:
    """Validate DDL request definition has required fields.

    Returns a list of validation error messages (empty if valid).
    """
    errors: list[str] = []
    operation = request.operation.lower()
    target = request.target.lower()
    definition = request.definition

    if operation == "create":
        if target == "table" and "columns" not in definition:
            errors.append("'columns' is required in definition for 'create table' operation")
        if target in ("database", "schema", "table") and "name" not in definition:
            errors.append("'name' is required in definition for 'create' operation")
    elif operation == "alter":
        if target == "table" and "alterations" not in definition:
            errors.append("'alterations' is required in definition for 'alter table' operation")
        if "name" not in definition:
            errors.append("'name' is required in definition for 'alter' operation")
    elif operation == "drop":
        if "name" not in definition:
            errors.append("'name' is required in definition for 'drop' operation")
    else:
        errors.append(f"Unsupported operation '{operation}'. Must be one of: create, alter, drop")

    return errors


@router.post("/{id}/ddl", response_model=DDLResponse)
async def execute_ddl(
    id: str,
    body: DDLRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Execute a DDL operation on the runtime.

    Validates the definition before execution. Supports dry_run mode
    to return the generated SQL without executing it.
    """
    # Validate DDL definition
    validation_errors = _validate_ddl_definition(body)
    if validation_errors:
        raise HTTPException(
            status_code=400,
            detail={"validation_errors": validation_errors},
        )

    # Fetch runtime
    runtime = (
        db.query(SystemRuntime)
        .filter(
            SystemRuntime.id == UUID(id),
            SystemRuntime.workspace_id == ctx.workspace_id,
            SystemRuntime.deleted_at.is_(None),
        )
        .first()
    )

    if runtime is None:
        raise HTTPException(status_code=404, detail="System runtime not found")

    encryptor = _get_encryptor()
    decrypted_config = encryptor.decrypt_config(dict(runtime.config or {}))

    try:
        provider = get_runtime_provider(runtime.runtime_type, decrypted_config)
        result = provider.execute_ddl(
            operation=body.operation,
            target=body.target,
            definition=body.definition,
        )

        return DDLResponse(
            status=result.get("status", "success"),
            operation=body.operation,
            target=body.target,
            sql_statement=result.get("sql_statement"),
            message=result.get("message"),
            metadata=result.get("metadata", {}),
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        return DDLResponse(
            status="failed",
            operation=body.operation,
            target=body.target,
            sql_statement=None,
            message=f"DDL execution failed: {str(e)}",
            metadata={},
        )
