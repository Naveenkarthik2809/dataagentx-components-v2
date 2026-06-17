"""
Conflict detection and resolution.
"""

from app.services.git_sync.conflict.detector import ConflictDetector
from app.services.git_sync.conflict.resolver import (
    ConflictResolutionError,
    ConflictResolver,
)

__all__ = [
    "ConflictDetector",
    "ConflictResolutionError",
    "ConflictResolver",
]
