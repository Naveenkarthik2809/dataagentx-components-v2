"""
Model Versioning Service — business logic for creating, listing, retrieving,
restoring, and setting default model versions.

This is a custom service (not GenericCRUDService) because versioning operations
involve cross-model lookups, snapshot building, and restore logic.
"""

import math
import uuid as uuid_mod
from datetime import datetime, timezone
from typing import Any

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.core.pagination import PaginationMeta, PaginationParams
from app.models.model_version import ModelType, ModelVersion
from app.models.semantic import DomainModel, SemanticModel
from app.schemas.model_version import ModelVersionCreate

# Snapshot field mapping per model type
SNAPSHOT_FIELDS = {
    ModelType.SEMANTIC: ["tables", "mappings", "relations", "validation_rules", "metrics", "security"],
    ModelType.DOMAIN: ["entities", "events", "rules"],
}


class ModelVersionService:
    """Service encapsulating model version business logic."""

    def _get_model_class(self, model_type: str):
        """Return the SQLAlchemy model class for the given model_type."""
        if model_type == ModelType.SEMANTIC:
            return SemanticModel
        elif model_type == ModelType.DOMAIN:
            return DomainModel
        else:
            raise HTTPException(status_code=422, detail=f"Invalid model_type: {model_type}")

    def _get_parent_model(
        self, db: Session, workspace_id: uuid_mod.UUID, model_id: uuid_mod.UUID, model_type: str
    ):
        """Fetch the parent model (SemanticModel or DomainModel) scoped to workspace."""
        model_class = self._get_model_class(model_type)
        parent = (
            db.query(model_class)
            .filter(
                model_class.id == model_id,
                model_class.workspace_id == workspace_id,
                model_class.deleted_at.is_(None),
            )
            .first()
        )
        if not parent:
            raise HTTPException(status_code=404, detail="Resource not found")
        return parent

    def _build_snapshot(self, parent_model, model_type: str) -> dict:
        """Build a snapshot dict from the parent model's JSONB fields."""
        fields = SNAPSHOT_FIELDS.get(ModelType(model_type), [])
        snapshot = {}
        for field_name in fields:
            snapshot[field_name] = getattr(parent_model, field_name, None)
        return snapshot

    def create_version(
        self,
        db: Session,
        workspace_id: uuid_mod.UUID,
        user_id: uuid_mod.UUID,
        data: ModelVersionCreate,
    ) -> ModelVersion:
        """
        Create a new model version record.

        1. Validate model_id exists in the workspace
        2. Build snapshot from model's current JSONB fields
        3. Create ModelVersion record
        4. If first version for the model, set is_default = True
        """
        # Validate parent model exists
        parent = self._get_parent_model(db, workspace_id, data.model_id, data.model_type)

        # Build snapshot from parent model's current JSONB fields
        snapshot = self._build_snapshot(parent, data.model_type)

        # Unset is_default on all existing versions for this model so the new
        # version becomes the default automatically
        db.query(ModelVersion).filter(
            ModelVersion.model_id == data.model_id,
            ModelVersion.model_type == data.model_type,
            ModelVersion.workspace_id == workspace_id,
            ModelVersion.deleted_at.is_(None),
        ).update({"is_default": False}, synchronize_session="fetch")

        # Create the version record — always the new default
        version = ModelVersion(
            workspace_id=workspace_id,
            model_id=data.model_id,
            model_type=data.model_type,
            version_number=data.version_number,
            description=data.description,
            snapshot=snapshot,
            is_default=True,
            created_by=user_id,
            updated_by=user_id,
        )
        db.add(version)
        db.commit()
        db.refresh(version)
        return version

    def list_versions(
        self,
        db: Session,
        workspace_id: uuid_mod.UUID,
        model_id: uuid_mod.UUID,
        model_type: str,
        pagination: PaginationParams,
    ) -> tuple[list[ModelVersion], PaginationMeta]:
        """
        List version records for a model, ordered by created_at DESC.

        Returns paginated results filtered by workspace + model + type.
        """
        query = (
            db.query(ModelVersion)
            .filter(
                ModelVersion.workspace_id == workspace_id,
                ModelVersion.model_id == model_id,
                ModelVersion.model_type == model_type,
                ModelVersion.deleted_at.is_(None),
            )
            .order_by(ModelVersion.created_at.desc())
        )

        # Use offset pagination with custom ordering (already applied above)
        page = pagination.page or 1
        page_size = pagination.page_size
        total = query.count()

        total_pages = math.ceil(total / page_size) if total > 0 else 0
        items = query.offset((page - 1) * page_size).limit(page_size).all()

        meta = PaginationMeta(
            totalCount=total,
            totalPages=total_pages,
            currentPage=page,
            pageSize=page_size,
        )

        return items, meta

    def get_version(
        self,
        db: Session,
        workspace_id: uuid_mod.UUID,
        version_id: uuid_mod.UUID,
    ) -> ModelVersion:
        """Fetch a single version by ID, scoped to workspace. Raises 404 if not found."""
        version = (
            db.query(ModelVersion)
            .filter(
                ModelVersion.id == version_id,
                ModelVersion.workspace_id == workspace_id,
                ModelVersion.deleted_at.is_(None),
            )
            .first()
        )
        if not version:
            raise HTTPException(status_code=404, detail="Resource not found")
        return version

    def restore_version(
        self,
        db: Session,
        workspace_id: uuid_mod.UUID,
        user_id: uuid_mod.UUID,
        version_id: uuid_mod.UUID,
    ) -> Any:
        """
        Restore a model to a previous version's state.

        1. Fetch the version record (404 if not found/wrong workspace)
        2. Load the parent model (SemanticModel or DomainModel)
        3. Overwrite parent model's JSONB fields with snapshot values
        4. Update parent model's `version` field to the restored version's version_number
        5. Create a NEW version record capturing the post-restore state
        6. Commit and return updated model data
        """
        # Fetch the version
        version = self.get_version(db, workspace_id, version_id)

        # Load the parent model
        parent = self._get_parent_model(db, workspace_id, version.model_id, version.model_type)

        # Overwrite JSONB fields with snapshot values
        snapshot = version.snapshot
        fields = SNAPSHOT_FIELDS.get(ModelType(version.model_type), [])
        for field_name in fields:
            if field_name in snapshot:
                setattr(parent, field_name, snapshot[field_name])

        # Update parent model's version field
        parent.version = version.version_number
        parent.updated_by = user_id
        parent.updated_at = datetime.now(timezone.utc)

        # Create a new version record capturing post-restore state
        new_snapshot = self._build_snapshot(parent, version.model_type)
        new_version = ModelVersion(
            workspace_id=workspace_id,
            model_id=version.model_id,
            model_type=version.model_type,
            version_number=version.version_number,
            description=f"Restored from version {version.version_number}",
            snapshot=new_snapshot,
            is_default=False,
            created_by=user_id,
            updated_by=user_id,
        )
        db.add(new_version)
        db.commit()
        db.refresh(parent)

        return parent

    def set_default_version(
        self,
        db: Session,
        workspace_id: uuid_mod.UUID,
        user_id: uuid_mod.UUID,
        version_id: uuid_mod.UUID,
    ) -> ModelVersion:
        """
        Set a version as the default for its model.

        1. Unset is_default on all other versions for the same model_id
        2. Set is_default = True on the target version
        3. Update the parent model's version field to match the default version's version_number
        4. Return updated version
        """
        # Fetch the target version
        version = self.get_version(db, workspace_id, version_id)

        # Unset is_default on all other versions for the same model
        db.query(ModelVersion).filter(
            ModelVersion.model_id == version.model_id,
            ModelVersion.model_type == version.model_type,
            ModelVersion.workspace_id == workspace_id,
            ModelVersion.deleted_at.is_(None),
            ModelVersion.id != version_id,
        ).update({"is_default": False}, synchronize_session="fetch")

        # Set is_default on the target version
        version.is_default = True
        version.updated_by = user_id
        version.updated_at = datetime.now(timezone.utc)

        # Update the parent model's version field
        parent = self._get_parent_model(db, workspace_id, version.model_id, version.model_type)
        parent.version = version.version_number
        parent.updated_by = user_id
        parent.updated_at = datetime.now(timezone.utc)

        db.commit()
        db.refresh(version)

        return version
