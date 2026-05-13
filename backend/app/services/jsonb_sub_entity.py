"""
JSONB Sub-Entity CRUD service — provides standard list/get/create/update/delete
operations on a JSONB array column of a parent entity.

Each sub-entity is a dict with at minimum an 'id' field (UUID string).
Operations read the array, mutate it, and write it back atomically.

Usage:
    from app.services.jsonb_sub_entity import JsonbSubEntityService
    tools_service = JsonbSubEntityService(Agent, "tools")
    items = tools_service.list(db, agent_id, workspace_id)
"""

import uuid as uuid_mod
from typing import Any, Type

from fastapi import HTTPException
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified


class JsonbSubEntityService:
    """
    CRUD operations on a JSONB array column of a parent entity.

    Each sub-entity is a dict with at minimum an 'id' field (UUID string).
    Operations read the array, mutate it, and write it back atomically.
    """

    def __init__(self, parent_model: Type[Any], array_field: str):
        self.parent_model = parent_model
        self.array_field = array_field

    def _get_parent(
        self, db: Session, parent_id: uuid_mod.UUID, workspace_id: uuid_mod.UUID
    ) -> Any:
        """Fetch the parent record scoped to workspace with soft-delete filter."""
        record = (
            db.query(self.parent_model)
            .filter(
                self.parent_model.id == parent_id,
                self.parent_model.workspace_id == workspace_id,
                self.parent_model.deleted_at.is_(None),
            )
            .first()
        )
        if not record:
            raise HTTPException(status_code=404, detail="Parent resource not found")
        return record

    def list(
        self, db: Session, parent_id: uuid_mod.UUID, workspace_id: uuid_mod.UUID
    ) -> list[dict]:
        """Return the JSONB array from the parent entity."""
        parent = self._get_parent(db, parent_id, workspace_id)
        return getattr(parent, self.array_field) or []

    def create(
        self,
        db: Session,
        parent_id: uuid_mod.UUID,
        workspace_id: uuid_mod.UUID,
        data: dict,
    ) -> list[dict]:
        """Append a new sub-entity with a generated UUID id to the array."""
        parent = self._get_parent(db, parent_id, workspace_id)
        items = list(getattr(parent, self.array_field) or [])
        data["id"] = str(uuid_mod.uuid4())
        items.append(data)
        setattr(parent, self.array_field, items)
        flag_modified(parent, self.array_field)
        db.commit()
        db.refresh(parent)
        return getattr(parent, self.array_field)

    def update(
        self,
        db: Session,
        parent_id: uuid_mod.UUID,
        workspace_id: uuid_mod.UUID,
        item_id: str,
        data: dict,
    ) -> list[dict]:
        """Update a sub-entity by ID within the array. Raises 404 if not found."""
        parent = self._get_parent(db, parent_id, workspace_id)
        items = list(getattr(parent, self.array_field) or [])
        found = False
        for i, item in enumerate(items):
            if item.get("id") == item_id:
                items[i] = {**item, **data, "id": item_id}
                found = True
                break
        if not found:
            raise HTTPException(status_code=404, detail="Sub-entity not found")
        setattr(parent, self.array_field, items)
        flag_modified(parent, self.array_field)
        db.commit()
        db.refresh(parent)
        return getattr(parent, self.array_field)

    def delete(
        self,
        db: Session,
        parent_id: uuid_mod.UUID,
        workspace_id: uuid_mod.UUID,
        item_id: str,
    ) -> None:
        """Remove a sub-entity by ID from the array. Raises 404 if not found."""
        parent = self._get_parent(db, parent_id, workspace_id)
        items = list(getattr(parent, self.array_field) or [])
        new_items = [item for item in items if item.get("id") != item_id]
        if len(new_items) == len(items):
            raise HTTPException(status_code=404, detail="Sub-entity not found")
        setattr(parent, self.array_field, new_items)
        flag_modified(parent, self.array_field)
        db.commit()
