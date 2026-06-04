"""
Shared Snowflake Time Travel clause builder.

Used by:
  - table_input_builder.py (TableInputSQLBuilder)
  - pipeline_service.py (bridge chain source resolution)
"""

from __future__ import annotations


def build_time_travel_clause(time_offset: str) -> str:
    """Build a Snowflake Time Travel AT(...) clause from a time_offset value.

    Supports three formats:
      - Numeric offset (seconds): e.g. "-3600" → AT(OFFSET => -3600)
      - Timestamp: e.g. "2024-01-15 10:00:00" → AT(TIMESTAMP => '...'::TIMESTAMP)
      - Statement ID: e.g. "01c4cd58-..." → AT(STATEMENT => '...')

    Args:
        time_offset: The user-provided time offset string. Empty/None returns "".

    Returns:
        A Snowflake AT(...) clause string (with leading space), or empty string.
    """
    if not time_offset:
        return ""

    stripped = time_offset.strip()
    if not stripped:
        return ""

    # Numeric offset (negative integer = seconds in the past)
    try:
        offset_val = int(stripped)
        return f" AT(OFFSET => {offset_val})"
    except ValueError:
        pass

    # Check if it looks like a UUID/statement ID (hex + dashes, length >= 20)
    if len(stripped) >= 20 and all(c in "0123456789abcdef-" for c in stripped.lower()):
        return f" AT(STATEMENT => '{stripped}')"

    # Otherwise treat as a timestamp
    return f" AT(TIMESTAMP => '{stripped}'::TIMESTAMP)"
