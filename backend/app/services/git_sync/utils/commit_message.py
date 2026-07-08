"""
CommitMessageGenerator — generates commit messages based on entity changes.

Format rules:
- 1 change:   "{prefix} {action} {type}: {name}"
- 2-3 changes: "{prefix} {action1} {type}: {name}, {action2} {type}: {name}"
- 4+ changes: "{prefix} {count} changes ({n} {type}s, ...)"
"""

from collections import Counter

from app.services.git_sync.models import EntityChange


class CommitMessageGenerator:
    """Generates commit messages based on entity changes."""

    def generate(self, changes: list[EntityChange], commit_prefix: str) -> str:
        """Generate a commit message based on the list of entity changes.

        Args:
            changes: List of entity changes in this commit
            commit_prefix: Prefix to prepend (e.g. "[dataagentx]")

        Returns:
            Formatted commit message string.
        """
        if not changes:
            return f"{commit_prefix} No changes"

        count = len(changes)

        if count == 1:
            c = changes[0]
            action = c.action.value.capitalize()
            return f"{commit_prefix} {action} {c.entity_type}: {c.entity_name}"

        if count <= 3:
            parts = []
            for c in changes:
                action = c.action.value.capitalize()
                parts.append(f"{action} {c.entity_type}: {c.entity_name}")
            return f"{commit_prefix} {', '.join(parts)}"

        # 4+ changes — summarize by type
        type_counts = Counter(c.entity_type for c in changes)
        type_parts = []
        for entity_type, type_count in type_counts.most_common():
            plural = f"{entity_type}s" if type_count > 1 else entity_type
            type_parts.append(f"{type_count} {plural}")

        return f"{commit_prefix} {count} changes ({', '.join(type_parts)})"
