"""Update transform node schemas with multi-rule tables and custom script support.

Revision ID: 0016
Revises: 0015
Create Date: 2026-05-27

Updates:
- transform-pipeline:pii-masking: rules-table for masking rules + code-editor for custom script
- transform-pipeline:null-handling: rules-table for null handling rules + code-editor for custom script
- transform-pipeline:deduplication: rules-table for dedup rules + code-editor for custom script
- script: code-editor for script code + key-value-list for env vars
"""
import json
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0016"
down_revision: Union[str, None] = "0015"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


# ── New Schema Definitions ────────────────────────────────────────────────────

PII_MASKING_FIELDS = [
    {
        "name": "maskingRules",
        "type": "rules-table",
        "label": "Masking Rules",
        "description": "Define masking rules for each column",
        "tableColumns": [
            {"key": "column", "label": "Column", "type": "select", "useUpstreamColumns": True, "placeholder": "Select column"},
            {"key": "strategy", "label": "Strategy", "type": "select", "options": [
                {"label": "Full Mask", "value": "full_mask"},
                {"label": "Hash (SHA-256)", "value": "hash"},
                {"label": "Partial Mask", "value": "partial_mask"},
                {"label": "Tokenize", "value": "tokenize"},
            ], "placeholder": "Select strategy"},
            {"key": "maskChar", "label": "Mask Char", "type": "text", "placeholder": "*"},
        ],
        "validation": {"required": False},
        "order": 1,
    },
    {
        "name": "customMaskingScript",
        "type": "code-editor",
        "label": "Custom Masking Script",
        "description": "Write custom masking logic using code editor",
        "validation": {"required": False},
        "order": 2,
    },
]

NULL_HANDLING_FIELDS = [
    {
        "name": "nullHandlingRules",
        "type": "rules-table",
        "label": "Null Handling Rules",
        "description": "Define null handling rules for each column",
        "tableColumns": [
            {"key": "column", "label": "Column", "type": "select", "useUpstreamColumns": True, "placeholder": "Select column"},
            {"key": "strategy", "label": "Strategy", "type": "select", "options": [
                {"label": "Static Value", "value": "static_value"},
                {"label": "Forward Fill", "value": "forward_fill"},
                {"label": "Backward Fill", "value": "backward_fill"},
                {"label": "Drop Row", "value": "drop_row"},
                {"label": "Mean", "value": "mean"},
                {"label": "Median", "value": "median"},
            ], "placeholder": "Select strategy"},
            {"key": "fillValue", "label": "Fill Value", "type": "text", "placeholder": "Value for static",
             "visibleWhen": {"column": "strategy", "value": "static_value"}},
        ],
        "validation": {"required": False},
        "order": 1,
    },
    {
        "name": "customNullScript",
        "type": "code-editor",
        "label": "Custom Null Handling Script",
        "description": "Write custom null handling logic using code editor",
        "validation": {"required": False},
        "order": 2,
    },
]

DEDUPLICATION_FIELDS = [
    {
        "name": "deduplicationRules",
        "type": "rules-table",
        "label": "Deduplication Rules",
        "description": "Define deduplication rules with key columns and strategies",
        "tableColumns": [
            {"key": "keyColumn", "label": "Key Column", "type": "select", "useUpstreamColumns": True, "placeholder": "Select column"},
            {"key": "keepStrategy", "label": "Keep", "type": "select", "options": [
                {"label": "First", "value": "first"},
                {"label": "Last", "value": "last"},
                {"label": "Min", "value": "min"},
                {"label": "Max", "value": "max"},
            ], "placeholder": "Select strategy"},
            {"key": "orderByColumn", "label": "Order By", "type": "select", "useUpstreamColumns": True, "placeholder": "Select column"},
        ],
        "validation": {"required": False},
        "order": 1,
    },
    {
        "name": "caseSensitive",
        "type": "boolean",
        "label": "Case Sensitive",
        "description": "Whether deduplication comparison is case-sensitive",
        "defaultValue": True,
        "validation": {"required": False},
        "order": 2,
    },
    {
        "name": "customDedupScript",
        "type": "code-editor",
        "label": "Custom Deduplication Script",
        "description": "Write custom deduplication logic using code editor",
        "validation": {"required": False},
        "order": 3,
    },
]

SCRIPT_FIELDS = [
    {
        "name": "scriptCode",
        "type": "code-editor",
        "label": "Script Code",
        "description": "Write your script using the code editor (language selectable inside)",
        "validation": {"required": True},
        "order": 1,
    },
    {
        "name": "timeout",
        "type": "number",
        "label": "Timeout (seconds)",
        "description": "Maximum execution time",
        "defaultValue": 300,
        "validation": {"required": False},
        "order": 2,
    },
    {
        "name": "environmentVariables",
        "type": "key-value-list",
        "label": "Environment Variables",
        "description": "Environment variables as key-value pairs",
        "validation": {"required": False},
        "order": 3,
    },
]


# ── Old Schema Definitions (for downgrade) ───────────────────────────────────

OLD_PII_MASKING_FIELDS = [
    {"name": "columns", "type": "multi-select", "label": "Target Columns", "options": [], "validation": {"required": True}, "order": 1},
    {"name": "maskingStrategy", "type": "select", "label": "Masking Strategy", "options": [
        {"label": "Full Mask", "value": "full_mask"}, {"label": "Hash", "value": "hash"},
        {"label": "Partial Mask", "value": "partial_mask"}, {"label": "Tokenize", "value": "tokenize"},
    ], "validation": {"required": True}, "order": 2},
]

OLD_NULL_HANDLING_FIELDS = [
    {"name": "nullColumns", "type": "multi-select", "label": "Target Columns", "options": [], "validation": {"required": True}, "order": 1},
    {"name": "nullStrategy", "type": "select", "label": "Null Strategy", "options": [
        {"label": "Static Value", "value": "static"}, {"label": "Drop Row", "value": "drop"},
        {"label": "Forward Fill", "value": "forward_fill"}, {"label": "Backward Fill", "value": "backward_fill"},
    ], "defaultValue": "static", "validation": {"required": True}, "order": 2},
    {"name": "staticValue", "type": "text", "label": "Fill Value", "validation": {"required": False}, "order": 3},
]

OLD_DEDUPLICATION_FIELDS = [
    {"name": "keyColumns", "type": "multi-select", "label": "Key Columns", "options": [], "validation": {"required": True}, "order": 1},
    {"name": "keepStrategy", "type": "select", "label": "Keep Strategy", "options": [
        {"label": "First", "value": "first"}, {"label": "Last", "value": "last"},
    ], "defaultValue": "first", "validation": {"required": True}, "order": 2},
]

OLD_SCRIPT_FIELDS = [
    {"name": "language", "type": "select", "label": "Language", "options": [
        {"label": "Python", "value": "python"}, {"label": "Bash", "value": "bash"}, {"label": "PowerShell", "value": "powershell"},
    ], "defaultValue": "python", "validation": {"required": True}, "order": 1},
    {"name": "scriptCode", "type": "textarea", "label": "Script Code", "validation": {"required": True}, "order": 2},
    {"name": "timeout", "type": "number", "label": "Timeout (seconds)", "defaultValue": 300, "order": 3},
    {"name": "environmentVariables", "type": "textarea", "label": "Environment Variables", "order": 4},
]


def upgrade() -> None:
    conn = op.get_bind()

    # Ensure node type definitions exist
    node_type_defs = [
        ("transform-pipeline:pii-masking", "transform", "PII Masking", "transform", "Mask or hash sensitive data"),
        ("transform-pipeline:null-handling", "transform", "Null Handling", "transform", "Handle null values in columns"),
        ("transform-pipeline:deduplication", "transform", "Deduplication", "transform", "Remove duplicate rows"),
        ("script", "custom", "Script", "custom", "Execute custom scripts"),
    ]

    for nt, base_type, label, category, description in node_type_defs:
        exists = conn.execute(
            sa.text("SELECT 1 FROM node_type_definitions WHERE node_type = :nt"),
            {"nt": nt},
        ).fetchone()
        if not exists:
            conn.execute(
                sa.text(
                    "INSERT INTO node_type_definitions (node_type, base_type, label, category, description) "
                    "VALUES (:nt, :base_type, :label, :category, :description)"
                ),
                {"nt": nt, "base_type": base_type, "label": label, "category": category, "description": description},
            )

    schemas = [
        ("transform-pipeline:pii-masking", PII_MASKING_FIELDS),
        ("transform-pipeline:null-handling", NULL_HANDLING_FIELDS),
        ("transform-pipeline:deduplication", DEDUPLICATION_FIELDS),
        ("script", SCRIPT_FIELDS),
    ]

    for node_type, fields in schemas:
        fields_json = json.dumps(fields)
        existing = conn.execute(
            sa.text("SELECT node_type FROM node_config_schemas WHERE node_type = :nt"),
            {"nt": node_type},
        ).fetchone()

        if existing:
            conn.execute(
                sa.text(
                    "UPDATE node_config_schemas SET fields = CAST(:fields AS jsonb), "
                    "updated_at = now() WHERE node_type = :nt"
                ),
                {"fields": fields_json, "nt": node_type},
            )
        else:
            conn.execute(
                sa.text(
                    "INSERT INTO node_config_schemas (node_type, fields) "
                    "VALUES (:nt, CAST(:fields AS jsonb))"
                ),
                {"fields": fields_json, "nt": node_type},
            )


def downgrade() -> None:
    conn = op.get_bind()

    rollback_schemas = [
        ("transform-pipeline:pii-masking", OLD_PII_MASKING_FIELDS),
        ("transform-pipeline:null-handling", OLD_NULL_HANDLING_FIELDS),
        ("transform-pipeline:deduplication", OLD_DEDUPLICATION_FIELDS),
        ("script", OLD_SCRIPT_FIELDS),
    ]

    for node_type, fields in rollback_schemas:
        fields_json = json.dumps(fields)
        conn.execute(
            sa.text(
                "UPDATE node_config_schemas SET fields = CAST(:fields AS jsonb), "
                "updated_at = now() WHERE node_type = :nt"
            ),
            {"fields": fields_json, "nt": node_type},
        )
