"""
GenericCRUDService — reusable CRUD operations for any SQLAlchemy model.

Provides list (with pagination), get, create, update, and soft-delete.
Works with any model that follows the BaseModel mixin pattern.
"""

import uuid as uuid_mod
from datetime import datetime, timezone
from typing import Any, Protocol, Type, runtime_checkable

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.core.pagination import PaginationMeta, PaginationParams, paginate_query


@runtime_checkable
class BaseServiceProtocol(Protocol):
    """Protocol defining the contract for CRUD service implementations."""

    def list(
        self,
        db: Session,
        workspace_id: uuid_mod.UUID,
        pagination: PaginationParams,
        *,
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
        actor_id: uuid_mod.UUID,
        data: dict[str, Any],
    ) -> Any: ...

    def update(
        self,
        db: Session,
        id: uuid_mod.UUID,
        workspace_id: uuid_mod.UUID,
        actor_id: uuid_mod.UUID,
        data: dict[str, Any],
    ) -> Any: ...

    def delete(
        self,
        db: Session,
        id: uuid_mod.UUID,
        workspace_id: uuid_mod.UUID,
        actor_id: uuid_mod.UUID,
    ) -> None: ...


class GenericCRUDService:
    """
    Generic CRUD service that works with any SQLAlchemy model following BaseModel conventions.

    Usage:
        service = GenericCRUDService(MyModel)
        items, meta = service.list(db, workspace_id, pagination)
        item = service.get(db, item_id, workspace_id)
    """

    def __init__(self, model: Type[Any]):
        self.model = model

    def list(
        self,
        db: Session,
        workspace_id: uuid_mod.UUID,
        pagination: PaginationParams,
        *,
        include_deleted: bool = False,
    ) -> tuple[list[Any], PaginationMeta]:
        """List records with pagination, scoped to workspace."""
        query = db.query(self.model).filter(
            self.model.workspace_id == workspace_id,
        )
        if not include_deleted and hasattr(self.model, "deleted_at"):
            query = query.filter(self.model.deleted_at.is_(None))

        id_column = getattr(self.model, "id", None)
        return paginate_query(query, pagination, id_column=id_column)

    def get(
        self,
        db: Session,
        id: uuid_mod.UUID,
        workspace_id: uuid_mod.UUID,
    ) -> Any:
        """Get a single record by ID, scoped to workspace."""
        query = db.query(self.model).filter(
            self.model.id == id,
            self.model.workspace_id == workspace_id,
        )
        if hasattr(self.model, "deleted_at"):
            query = query.filter(self.model.deleted_at.is_(None))

        item = query.first()
        if not item:
            raise HTTPException(status_code=404, detail=f"{self.model.__name__} not found")
        return item

    def create(
        self,
        db: Session,
        workspace_id: uuid_mod.UUID,
        actor_id: uuid_mod.UUID,
        data: dict[str, Any],
    ) -> Any:
        """Create a new record."""
        item = self.model(
            workspace_id=workspace_id,
            created_by=actor_id,
            updated_by=actor_id,
            **data,
        )
        db.add(item)
        db.commit()
        db.refresh(item)
        return item

    def update(
        self,
        db: Session,
        id: uuid_mod.UUID,
        workspace_id: uuid_mod.UUID,
        actor_id: uuid_mod.UUID,
        data: dict[str, Any],
    ) -> Any:
        """Update an existing record."""
        item = self.get(db, id, workspace_id)
        for key, value in data.items():
            setattr(item, key, value)
        item.updated_by = actor_id
        item.updated_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(item)
        return item

    def delete(
        self,
        db: Session,
        id: uuid_mod.UUID,
        workspace_id: uuid_mod.UUID,
        actor_id: uuid_mod.UUID,
    ) -> None:
        """Soft-delete a record."""
        item = self.get(db, id, workspace_id)
        if hasattr(item, "soft_delete"):
            item.soft_delete(actor_id)
        else:
            item.deleted_at = datetime.now(timezone.utc)
            if hasattr(item, "updated_by"):
                item.updated_by = actor_id
        db.commit()
