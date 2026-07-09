# backend/app/services/pipelines/components/factory.py

from __future__ import annotations

from typing import Dict, Type

from .base import BasePipelineComponent


# ─── Registry ─────────────────────────────────────────────────────────────────

COMPONENT_REGISTRY: Dict[str, Type[BasePipelineComponent]] = {}

COMPONENT_ALIASES: Dict[str, str] = {
    # Bare/unqualified types map to their qualified equivalents
    "custom": "custom:script",
    "script": "custom:script",
    "sql-script": "ddl:sql-script",
    "sql-statement": "custom:sql-statement",
    "rules": "rules:business-rule",
    # Action nodes: frontend sends custom:* but backend registers as action:*
    "custom:alter-warehouse": "action:alter-warehouse",
    "custom:assert-external-table": "action:assert-external-table",
}


# ─── Decorator ────────────────────────────────────────────────────────────────

def register_component(node_type: str):
    """
    Decorator for auto-registration of pipeline component implementations.
    Raises ValueError on duplicate registration.
    """
    def wrapper(cls: Type[BasePipelineComponent]):
        if node_type in COMPONENT_REGISTRY:
            raise ValueError(
                f"Duplicate registration: '{node_type}' is already registered "
                f"to {COMPONENT_REGISTRY[node_type].__name__}"
            )
        COMPONENT_REGISTRY[node_type] = cls
        return cls
    return wrapper


# ─── Builder ──────────────────────────────────────────────────────────────────

def build_component(node_type: str) -> BasePipelineComponent:
    """
    Factory builder — create component instance from registry.
    No fallback behavior. Raises ValueError if not found.
    """
    # Resolve aliases
    resolved = COMPONENT_ALIASES.get(node_type, node_type)
    cls = COMPONENT_REGISTRY.get(resolved)
    if not cls:
        known = ", ".join(sorted(COMPONENT_REGISTRY.keys())) or "None registered"
        raise ValueError(
            f"Component type '{node_type}' not registered. "
            f"Known types: {known}"
        )
    return cls()


# ─── Query Functions ──────────────────────────────────────────────────────────

def get_all_registered_types() -> list[str]:
    """Return sorted list of all registered node_type strings."""
    return sorted(COMPONENT_REGISTRY.keys())


def get_components_by_category(category: str) -> list[BasePipelineComponent]:
    """Return all registered components matching the given category."""
    results = []
    for cls in COMPONENT_REGISTRY.values():
        instance = cls()
        if instance.get_category() == category:
            results.append(instance)
    return results


def get_node_palette() -> dict[str, list[dict]]:
    """
    Return all registered components grouped by category with metadata.
    Used by frontend "Add Node" sidebar.
    """
    palette: dict[str, list[dict]] = {}
    for node_type, cls in sorted(COMPONENT_REGISTRY.items()):
        instance = cls()
        category = instance.get_category()
        if category not in palette:
            palette[category] = []
        palette[category].append({
            "node_type": node_type,
            "label": instance.get_label(),
            "description": instance.get_description(),
            "icon": instance.get_icon(),
        })
    return palette


def validate_coverage(node_type_definitions: list[dict]) -> list[str]:
    """
    Compare active node_type definitions against registry + aliases.
    Returns list of unregistered node types.
    """
    all_registered = set(COMPONENT_REGISTRY.keys()) | set(COMPONENT_ALIASES.keys())
    missing = []
    for defn in node_type_definitions:
        if defn.get("is_active", True):
            nt = defn["node_type"]
            if nt not in all_registered:
                missing.append(nt)
    return sorted(missing)


# ─── Trigger Registration ─────────────────────────────────────────────────────
# Import kinds to trigger all @register_component decorators
from .kinds import *  # noqa: F401, F403, E402
