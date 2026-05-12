"""
Generic CRUD service — provides standard list/get/create/update/delete operations
for any SQLAlchemy model that inherits BaseModel.

Usage:
    from app.services.base import GenericCRUDService
    service = GenericCRUDService(Pipeline)
    items, meta = service.list(db, workspace_id, pagination)
"""

import uuid as uuid_mod
from datetime import datetime, timezone
from typing import Any, Optional, Protocol, Type

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.core.pagination import PaginationParams, PaginationMeta, paginate_query


class BaseServiceProtocol(Protocol):
    """Protocol defining the standard CRUD interface."""

    def list(
        self,
        db: Session,
        workspace_id: uuid_mod.UUID,
        pagination: PaginationParams,
        include_deleted: bool = False,
    ) -> tuple[list[Any], PaginationMeta]: ...

    def get(
        self,
        db: Session,
        id: uuid_mod.UUID,
        workspace_id: uuid_mod.UUID,
    ) -> Any: ...

    def create(
        self,
        db: Session,
        workspace_id: uuid_mod.UUID,
        user_id: Any,
        data: dict,
    ) -> Any: ...

    def update(
        self,
        db: Session,
        id: uuid_mod.UUID,
        workspace_id: uuid_mod.UUID,
        user_id: Any,
        data: dict,
    ) -> Any: ...

    def delete(
        self,
        db: Session,
        id: uuid_mod.UUID,
        workspace_id: uuid_mod.UUID,
        user_id: Any,
    ) -> None: ...


class GenericCRUDService:
    """
    Generic CRUD service for any SQLAlchemy model with BaseModel mixin.

    Provides workspace-scoped list/get/create/update/delete with:
    - Soft-delete filtering by default
    - Audit columns (created_by, updated_by)
    - Pagination support (cursor or offset)
    - 404 handling for missing records
    """

    def __init__(self, model: Type[Any]):
        self.model = model

    def list(
        self,
        db: Session,
        workspace_id: uuid_mod.UUID,
        pagination: PaginationParams,
        include_deleted: bool = False,
    ) -> tuple[list[Any], PaginationMeta]:
        """List records scoped to a workspace with pagination."""
        query = db.query(self.model).filter(
            self.model.workspace_id == workspace_id,
        )
        if not include_deleted:
            query = query.filter(self.model.deleted_at.is_(None))

        return paginate_query(query, pagination, id_column=self.model.id)

    def get(
        self,
        db: Session,
        id: uuid_mod.UUID,
        workspace_id: uuid_mod.UUID,
    ) -> Any:
        """Get a single record by ID, scoped to workspace."""
        record = (
            db.query(self.model)
            .filter(
                self.model.id == id,
                self.model.workspace_id == workspace_id,
                self.model.deleted_at.is_(None),
            )
            .first()
        )
        if not record:
            raise HTTPException(status_code=404, detail="Resource not found")
        return record

    def create(
        self,
        db: Session,
        workspace_id: uuid_mod.UUID,
        user_id: Any,
        data: dict,
    ) -> Any:
        """Create a new record in the given workspace."""
        record = self.model(
            workspace_id=workspace_id,
            created_by=user_id if user_id else None,
            updated_by=user_id if user_id else None,
            **data,
        )
        db.add(record)
        db.commit()
        db.refresh(record)
        return record

    def update(
        self,
        db: Session,
        id: uuid_mod.UUID,
        workspace_id: uuid_mod.UUID,
        user_id: Any,
        data: dict,
    ) -> Any:
        """Update an existing record by ID."""
        record = self.get(db, id, workspace_id)
        for key, value in data.items():
            if hasattr(record, key):
                setattr(record, key, value)
        record.updated_by = user_id if user_id else None
        record.updated_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(record)
        return record

    def delete(
        self,
        db: Session,
        id: uuid_mod.UUID,
        workspace_id: uuid_mod.UUID,
        user_id: Any,
    ) -> None:
        """Soft-delete a record by setting deleted_at."""
        record = self.get(db, id, workspace_id)
        record.deleted_at = datetime.now(timezone.utc)
        record.updated_by = user_id if user_id else None
        db.commit()
