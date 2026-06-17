"""
DebounceManager — Redis-backed debounce for auto-sync batching.

Uses Redis sorted sets to implement a sliding 5-second window.
All changes within the window are batched into a single commit.
"""

import json
import time
from typing import ClassVar
from uuid import UUID

import redis.asyncio as aioredis

from app.services.git_sync.models import ChangeAction, EntityChange
from datetime import datetime, timezone


class DebounceManager:
    """Redis-backed debounce for auto-sync batching."""

    WINDOW_SECONDS: ClassVar[int] = 5
    KEY_PREFIX: ClassVar[str] = "git_sync:debounce"
    TTL_SECONDS: ClassVar[int] = 60  # Auto-expire keys after 60s

    def __init__(self, redis_client: aioredis.Redis):
        self.redis = redis_client

    async def queue_change(self, workspace_id: UUID, change: EntityChange) -> bool:
        """Queue a change. Returns True if this starts a new window.

        Uses Redis sorted set with timestamp scores.
        """
        key = f"{self.KEY_PREFIX}:{workspace_id}"
        score = time.time()

        # Serialize the change
        value = json.dumps({
            "entity_id": str(change.entity_id),
            "entity_type": change.entity_type,
            "entity_name": change.entity_name,
            "action": change.action.value,
            "timestamp": change.timestamp.isoformat(),
            "queued_at": score,
        })

        # Check if window already has entries
        existing_count = await self.redis.zcard(key)
        is_new_window = existing_count == 0

        # Add to sorted set
        await self.redis.zadd(key, {value: score})

        # Set TTL to prevent orphaned keys
        await self.redis.expire(key, self.TTL_SECONDS)

        return is_new_window

    async def get_pending_changes(self, workspace_id: UUID) -> list[EntityChange]:
        """Retrieve and clear all pending changes for a workspace."""
        key = f"{self.KEY_PREFIX}:{workspace_id}"

        # Get all members
        members = await self.redis.zrangebyscore(key, "-inf", "+inf")

        # Clear the set
        await self.redis.delete(key)

        changes = []
        for member in members:
            data = json.loads(member)
            changes.append(
                EntityChange(
                    entity_id=UUID(data["entity_id"]),
                    entity_type=data["entity_type"],
                    entity_name=data["entity_name"],
                    action=ChangeAction(data["action"]),
                    timestamp=datetime.fromisoformat(data["timestamp"]),
                )
            )

        return changes

    async def has_active_window(self, workspace_id: UUID) -> bool:
        """Check if a debounce window is currently active."""
        key = f"{self.KEY_PREFIX}:{workspace_id}"
        count = await self.redis.zcard(key)
        return count > 0

    async def get_window_age(self, workspace_id: UUID) -> float:
        """Get the age in seconds of the oldest entry in the current window."""
        key = f"{self.KEY_PREFIX}:{workspace_id}"
        # Get the oldest entry (lowest score)
        oldest = await self.redis.zrangebyscore(
            key, "-inf", "+inf", start=0, num=1, withscores=True
        )
        if not oldest:
            return 0.0
        _, score = oldest[0]
        return time.time() - score
