"""Add stateVariables and stateTables fields to run-transformation node config schema.

Revision ID: 0015
Revises: 0014
Create Date: 2025-01-01

Appends the "stateVariables" (key-value-list) and "stateTables" (state-table)
field definitions to the existing run-transformation row in node_config_schemas.
These fields enable orchestration pipelines to inject dynamic state into nested
transformation pipeline executions.
"""
from typing import Sequence, Union

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0015"
down_revision: Union[str, None] = "0014"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


STATE_VARIABLE_FIELD = {
    "name": "stateVariables",
    "type": "key-value-list",
    "label": "State Variables",
    "description": "Key-value pairs passed as state variables to the transformation pipeline",
    "defaultValue": [],
    "order": 2,
}

STATE_TABLE_FIELD = {
    "name": "stateTables",
    "type": "state-table",
    "label": "State Tables",
    "description": "Structured table data passed to the transformation pipeline",
    "defaultValue": {"columns": [], "rows": []},
    "order": 3,
}


def upgrade() -> None:
    import json

    fields_json = json.dumps([STATE_VARIABLE_FIELD, STATE_TABLE_FIELD])
    op.execute(
        f"""
        UPDATE node_config_schemas
        SET fields = fields || '{fields_json}'::jsonb
        WHERE node_type = 'run-transformation'
        """
    )


def downgrade() -> None:
    op.execute(
        """
        UPDATE node_config_schemas
        SET fields = (
            SELECT jsonb_agg(elem)
            FROM jsonb_array_elements(fields) AS elem
            WHERE elem->>'name' NOT IN ('stateVariables', 'stateTables')
        )
        WHERE node_type = 'run-transformation'
        """
    )
