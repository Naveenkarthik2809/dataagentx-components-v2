"""
Git Sync Temporal activities — serialize, commit, and update status.

Activities:
- collect_pending_changes: Get queued changes from Redis debounce
- execute_auto_sync_commit: Serialize entities and commit to GitHub
- update_git_sync_status: Update sync status in database
"""

import logging
from datetime import datetime, timezone
from typing import Any, Optional
from uuid import UUID

from temporalio import activity

logger = logging.getLogger(__name__)


@activity.defn(name="collect_pending_changes")
async def collect_pending_changes(workspace_id: str) -> list[dict]:
    """Collect pending entity changes from Redis debounce queue.

    Returns list of serialized EntityChange dicts.
    """
    import redis.asyncio as aioredis
    import os

    from app.services.git_sync.utils.debounce import DebounceManager

    redis_url = os.getenv("REDIS_URL", "redis://redis:6379/0")
    redis_client = aioredis.from_url(redis_url)

    try:
        debounce = DebounceManager(redis_client)
        changes = await debounce.get_pending_changes(UUID(workspace_id))
        return [
            {
                "entity_id": str(c.entity_id),
                "entity_type": c.entity_type,
                "entity_name": c.entity_name,
                "action": c.action.value,
                "timestamp": c.timestamp.isoformat(),
            }
            for c in changes
        ]
    finally:
        await redis_client.aclose()


@activity.defn(name="execute_auto_sync_commit")
async def execute_auto_sync_commit(
    workspace_id: str, config_id: str, changes: list[dict]
) -> dict[str, Any]:
    """Serialize changed entities and commit to GitHub.

    Returns {commit_sha, files_changed}.
    """
    from sqlalchemy.orm import Session

    from app.core.database import SessionLocal
    from app.models.workspace_service_configs import WorkspaceServiceConfig
    from app.services.git_sync.utils.commit_message import CommitMessageGenerator
    from app.services.git_sync.config import GitSyncConfigData
    from app.services.git_sync.sync.export_service import ExportService
    from app.services.git_sync.utils.lock_file import LockFileManager
    from app.services.git_sync.models import ChangeAction, EntityChange
    from app.services.git_sync.serializers import build_default_registry

    db: Session = SessionLocal()
    try:
        # Load config
        config_record = db.query(WorkspaceServiceConfig).filter(
            WorkspaceServiceConfig.id == UUID(config_id),
            WorkspaceServiceConfig.deleted_at.is_(None),
        ).first()

        if not config_record:
            raise RuntimeError(f"Git sync config not found: {config_id}")

        config_data = GitSyncConfigData.model_validate(config_record.config)
        credentials = config_record.credentials or {}
        token = credentials.get("access_token") or credentials.get("token", "")

        if not token:
            raise RuntimeError("No GitHub token configured")

        # Build services
        from app.services.git_sync.clients.factory import build_git_client
        github_client = build_git_client(
            provider=config_data.provider,
            token=token,
            repo_owner=config_data.repo_owner,
            repo_name=config_data.repo_name,
            base_url=config_data.api_base_url,
        )
        serializer_registry = build_default_registry()
        lock_manager = LockFileManager()
        commit_gen = CommitMessageGenerator()
        export_service = ExportService(serializer_registry, lock_manager, commit_gen)

        # Load entities from database for each change
        entities_to_export = _load_entities_for_changes(db, UUID(workspace_id), changes)

        # Build EntityChange list for commit message
        entity_changes = [
            EntityChange(
                entity_id=UUID(c["entity_id"]),
                entity_type=c["entity_type"],
                entity_name=c["entity_name"],
                action=ChangeAction(c["action"]),
                timestamp=datetime.fromisoformat(c["timestamp"]),
            )
            for c in changes
        ]
        commit_message = commit_gen.generate(entity_changes, config_data.commit_prefix)

        # Execute export
        result = await export_service.export_all(
            entities=entities_to_export,
            github_client=github_client,
            branch=config_data.branch,
            path_prefix=config_data.path_prefix,
            commit_prefix=config_data.commit_prefix,
            commit_message=commit_message,
        )

        # Update config with new sync state
        config_record.config = {
            **config_record.config,
            "last_sync_at": datetime.now(timezone.utc).isoformat(),
            "last_commit_sha": result.commit_sha,
            "sync_status": "idle",
        }
        db.commit()

        return {
            "commit_sha": result.commit_sha,
            "files_changed": result.files_changed,
        }
    finally:
        db.close()


@activity.defn(name="update_git_sync_status")
async def update_git_sync_status(
    config_id: str, status: str, error_message: Optional[str]
) -> None:
    """Update the sync status in the database."""
    from app.core.database import SessionLocal
    from app.models.workspace_service_configs import WorkspaceServiceConfig

    db = SessionLocal()
    try:
        config_record = db.query(WorkspaceServiceConfig).filter(
            WorkspaceServiceConfig.id == UUID(config_id),
        ).first()

        if config_record:
            config = dict(config_record.config or {})
            config["sync_status"] = status
            if error_message and status == "error":
                config["error_summary"] = {
                    "failed_operation": "auto_sync",
                    "failure_timestamp": datetime.now(timezone.utc).isoformat(),
                    "error_message": error_message,
                }
            elif status == "idle":
                config.pop("error_summary", None)

            config_record.config = config
            db.commit()
    finally:
        db.close()


def _load_entities_for_changes(
    db, workspace_id: UUID, changes: list[dict]
) -> list[tuple[str, Any]]:
    """Load entities from the database for the given changes."""
    from app.models.pipelines import Pipeline
    from app.models.agents import Agent
    from app.models.semantic import SemanticModel, DomainModel
    from app.models.rules import Policy
    from app.models.reports import Contract
    from app.models.workspace_service_configs import WorkspaceServiceConfig

    type_to_model = {
        "pipeline": Pipeline,
        "agent": Agent,
        "semantic_model": SemanticModel,
        "domain_model": DomainModel,
        "policy": Policy,
        "contract": Contract,
        "connection": WorkspaceServiceConfig,
    }

    entities = []
    for change in changes:
        entity_type = change["entity_type"]
        entity_id = change["entity_id"]
        action = change["action"]

        # Skip deleted entities (they won't be in DB)
        if action == "deleted":
            continue

        model_class = type_to_model.get(entity_type)
        if not model_class:
            continue

        entity = db.query(model_class).filter(
            model_class.id == UUID(entity_id),
            model_class.workspace_id == workspace_id,
        ).first()

        if entity:
            entities.append((entity_type, entity))

    return entities
