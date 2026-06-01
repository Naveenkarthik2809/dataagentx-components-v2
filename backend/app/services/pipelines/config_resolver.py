"""
Config Resolver — common snake_case ↔ camelCase service.

Provides:
- to_snake(name): Convert camelCase → snake_case
- to_camel(name): Convert snake_case → camelCase
- get(cfg, key, default): Get a value trying both case formats
- get_any(cfg, key, default): Same as get() but returns raw value (not stringified)
- merge(*sources): Merge multiple config dicts (later wins)
- normalize(cfg, prefer): Normalize all keys to one format

Usage:
    from app.services.pipelines.config_resolver import get, merge

    merged = merge(node_data_config, node_config, component_config)
    connection_id = get(merged, "connection_id")  # tries both connection_id and connectionId
    target_table = get(merged, "targetTable")     # tries both targetTable and target_table
"""

from __future__ import annotations

import re
from typing import Any


# ── Case Conversion ───────────────────────────────────────────────────────────

# Pre-compiled patterns for performance
_CAMEL_TO_SNAKE_1 = re.compile(r"([A-Z]+)([A-Z][a-z])")
_CAMEL_TO_SNAKE_2 = re.compile(r"([a-z\d])([A-Z])")


def to_snake(name: str) -> str:
    """
    Convert camelCase or PascalCase to snake_case.

    Examples:
        connectionId → connection_id
        targetTable  → target_table
        loadType     → load_type
        s3Prefix     → s3_prefix
        AWSKeyId     → aws_key_id
    """
    if not name:
        return name
    # Already snake_case (contains underscore, no uppercase)
    if "_" in name and name == name.lower():
        return name
    s1 = _CAMEL_TO_SNAKE_1.sub(r"\1_\2", name)
    return _CAMEL_TO_SNAKE_2.sub(r"\1_\2", s1).lower()


def to_camel(name: str) -> str:
    """
    Convert snake_case to camelCase.

    Examples:
        connection_id → connectionId
        target_table  → targetTable
        load_type     → loadType
        s3_prefix     → s3Prefix
    """
    if not name:
        return name
    # Already camelCase (no underscore)
    if "_" not in name:
        return name
    parts = name.split("_")
    return parts[0] + "".join(p.capitalize() for p in parts[1:])


# ── Config Value Resolution ───────────────────────────────────────────────────


def get(cfg: dict, key: str, default: str = "") -> str:
    """
    Get a string value from config trying both snake_case and camelCase.

    Pass the key in either format — both are tried automatically.
    Returns the value as a stripped string, or the default.

    Examples:
        get(cfg, "connection_id")   → tries cfg["connection_id"] then cfg["connectionId"]
        get(cfg, "connectionId")    → tries cfg["connectionId"] then cfg["connection_id"]
        get(cfg, "targetTable")     → tries cfg["targetTable"] then cfg["target_table"]
        get(cfg, "target_table")    → tries cfg["target_table"] then cfg["targetTable"]
    """
    # Try as-is first
    val = cfg.get(key)
    if val not in (None, "", []):
        return str(val).strip()

    # Try the alternate case
    alt = to_camel(key) if "_" in key else to_snake(key)
    if alt != key:
        val = cfg.get(alt)
        if val not in (None, "", []):
            return str(val).strip()

    return default


def get_any(cfg: dict, key: str, default: Any = None) -> Any:
    """
    Get a raw value from config trying both snake_case and camelCase.

    Like get() but does NOT stringify — returns the raw value (list, dict, int, etc.).

    Examples:
        get_any(cfg, "selected_tables")  → returns the list as-is
        get_any(cfg, "column_mappings")  → returns the list/dict as-is
        get_any(cfg, "batch_size")       → returns the int as-is
    """
    val = cfg.get(key)
    if val is not None:
        return val

    alt = to_camel(key) if "_" in key else to_snake(key)
    if alt != key:
        val = cfg.get(alt)
        if val is not None:
            return val

    return default


def get_bool(cfg: dict, key: str, default: bool = False) -> bool:
    """Get a boolean value from config trying both case formats."""
    val = get_any(cfg, key)
    if val is None:
        return default
    if isinstance(val, bool):
        return val
    if isinstance(val, str):
        return val.lower() in ("true", "1", "yes")
    return bool(val)


def get_int(cfg: dict, key: str, default: int = 0) -> int:
    """Get an integer value from config trying both case formats."""
    val = get_any(cfg, key)
    if val is None:
        return default
    try:
        return int(val)
    except (ValueError, TypeError):
        return default


# ── Config Merging ────────────────────────────────────────────────────────────


def merge(*sources: dict | None) -> dict:
    """
    Merge multiple config dicts. Later sources win. Skips None/empty.

    Typical usage — merge in priority order (lowest → highest):
        merged = merge(
            node_def.get("data", {}).get("config"),   # lowest: node.data.config
            node_def.get("config"),                    # medium: node.config
            component.config,                          # highest: component.config (user-saved)
        )
    """
    result: dict = {}
    for src in sources:
        if src:
            result.update(src)
    return result


# ── Key Normalization ─────────────────────────────────────────────────────────


def normalize(cfg: dict, prefer: str = "snake") -> dict:
    """
    Normalize all keys in a config dict to one format.

    Args:
        cfg: The config dict to normalize
        prefer: "snake" → all keys become snake_case
                "camel" → all keys become camelCase

    Returns:
        A new dict with all keys converted to the preferred format.
        Values are not modified.

    Example:
        normalize({"connectionId": "abc", "target_table": "t"}, prefer="snake")
        → {"connection_id": "abc", "target_table": "t"}
    """
    converter = to_snake if prefer == "snake" else to_camel
    return {converter(k): v for k, v in cfg.items()}
