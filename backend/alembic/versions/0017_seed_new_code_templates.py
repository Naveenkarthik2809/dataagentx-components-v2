"""Seed new code templates for table_input, table_output, rewrite_table, table_update, exposure, model.

Revision ID: 0017
Revises: 0016
Create Date: 2026-05-21

Inserts the new template keys added in seed_data/code-templates/*.json into the
code_templates table so the backend code-generation API can resolve them.
Uses INSERT ON CONFLICT DO UPDATE so re-running is idempotent.
"""
from typing import Sequence, Union
from alembic import op

revision: str = "0017"
down_revision: Union[str, None] = "0016"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

NEW_TEMPLATES = {
    "sql": {
        "table_input": "-- Table Input: {{label}}\nSELECT {{all_columns_sql}}\nFROM {{schema_sql}}.{{table_name_sql}};",
        "table_output": "-- Table Output: {{label}}\n-- Write mode: {{write_mode}}\nINSERT INTO {{schema_sql}}.{{table_name_sql}}\nSELECT * FROM ({{custom_sql}});",
        "rewrite_table": "-- Rewrite Table: {{label}}\nCREATE OR REPLACE TABLE {{schema_sql}}.{{table_name_sql}} AS\nSELECT * FROM ({{custom_sql}});",
        "table_update": "-- Table Update: {{label}}\nMERGE INTO {{schema_sql}}.{{table_name_sql}} AS {{target_alias}}\nUSING ({{custom_sql}}) AS source\nON {{join_expression}}\nWHEN MATCHED THEN UPDATE SET {{update_mapping_sql}};",
        "exposure": "-- Exposure: {{label}}\nCREATE OR REPLACE VIEW {{schema_sql}}.{{label_snake}} AS\nSELECT *\nFROM {{schema_sql}}.{{table_name_sql}};",
        "model": "-- Model: {{label}}\nCREATE OR REPLACE TABLE {{schema_sql}}.{{label_snake}} AS\nSELECT *\nFROM {{schema_sql}}.{{table_name_sql}};",
    },
    "python": {
        "table_input": "import pandas as pd\n\ndef read_table(connection) -> pd.DataFrame:\n    \"\"\"Table Input: {{label}}\"\"\"\n    return pd.read_sql('SELECT {{all_columns_sql}} FROM {{schema_py}}.{{table_name_py}}', connection)",
        "table_output": "import pandas as pd\n\ndef write_table(df: pd.DataFrame, connection) -> None:\n    \"\"\"Table Output: {{label}} — write_mode={{write_mode}}\"\"\"\n    df.to_sql('{{table_name_py}}', connection, schema='{{schema_py}}', if_exists='append', index=False)",
        "rewrite_table": "import pandas as pd\n\ndef rewrite_table(df: pd.DataFrame, connection) -> None:\n    \"\"\"Rewrite Table: {{label}}\"\"\"\n    df.to_sql('{{table_name_py}}', connection, schema='{{schema_py}}', if_exists='replace', index=False)",
        "table_update": "import pandas as pd\n\ndef update_table(source_df: pd.DataFrame, connection) -> None:\n    \"\"\"Table Update: {{label}}\"\"\"\n    # Stage source then MERGE\n    source_df.to_sql('{{table_name_py}}_stage', connection, schema='{{schema_py}}', if_exists='replace', index=False)",
        "exposure": "import pandas as pd\n\ndef exposure(connection) -> pd.DataFrame:\n    \"\"\"Exposure: {{label}}\"\"\"\n    return pd.read_sql('SELECT * FROM {{schema_py}}.{{table_name_py}}', connection)",
        "model": "import pandas as pd\n\ndef model(connection) -> pd.DataFrame:\n    \"\"\"Model: {{label}}\"\"\"\n    return pd.read_sql('SELECT * FROM {{schema_py}}.{{table_name_py}}', connection)",
    },
    "yaml": {
        "table_input": "version: 2\n\nnodes:\n  - type: table_input\n    label: {{label}}\n    schema: {{schema}}\n    table: {{table_name}}",
        "table_output": "version: 2\n\nnodes:\n  - type: table_output\n    label: {{label}}\n    schema: {{schema}}\n    table: {{table_name}}\n    write_mode: {{write_mode}}",
        "rewrite_table": "version: 2\n\nnodes:\n  - type: rewrite_table\n    label: {{label}}\n    schema: {{schema}}\n    table: {{table_name}}",
        "table_update": "version: 2\n\nnodes:\n  - type: table_update\n    label: {{label}}\n    schema: {{schema}}\n    table: {{table_name}}\n    join_expression: {{join_expression}}",
        "exposure": "version: 2\n\nexposures:\n  - name: {{label_snake}}\n    type: analysis\n    maturity: medium\n    depends_on:\n      - ref('{{table_name}}')",
        "model": "version: 2\n\nmodels:\n  - name: {{label_snake}}\n    description: {{label}}\n    config:\n      materialized: table\n      schema: {{schema}}",
    },
    "json": {
        "table_input": '{{\n  "node": {{\n    "type": "table_input",\n    "label": "{{label}}",\n    "schema": "{{schema}}",\n    "table": "{{table_name}}"\n  }}\n}}',
        "table_output": '{{\n  "node": {{\n    "type": "table_output",\n    "label": "{{label}}",\n    "schema": "{{schema}}",\n    "table": "{{table_name}}",\n    "write_mode": "{{write_mode}}"\n  }}\n}}',
        "rewrite_table": '{{\n  "node": {{\n    "type": "rewrite_table",\n    "label": "{{label}}",\n    "schema": "{{schema}}",\n    "table": "{{table_name}}"\n  }}\n}}',
        "table_update": '{{\n  "node": {{\n    "type": "table_update",\n    "label": "{{label}}",\n    "schema": "{{schema}}",\n    "table": "{{table_name}}",\n    "join_expression": "{{join_expression}}"\n  }}\n}}',
        "exposure": '{{\n  "exposure": {{\n    "name": "{{label_snake}}",\n    "type": "analysis",\n    "depends_on": ["{{table_name}}"]\n  }}\n}}',
        "model": '{{\n  "model": {{\n    "name": "{{label_snake}}",\n    "schema": "{{schema}}",\n    "materialized": "table"\n  }}\n}}',
    },
    "snowsql": {
        "table_input": "-- Snowflake SQL\n-- Table Input: {{label}}\nSELECT {{all_columns_sql}}\nFROM {{schema_sql}}.{{table_name_sql}};",
        "table_output": "-- Snowflake SQL\n-- Table Output: {{label}} — write_mode={{write_mode}}\nINSERT INTO {{schema_sql}}.{{table_name_sql}}\nSELECT * FROM ({{custom_sql}});",
        "rewrite_table": "-- Snowflake SQL\n-- Rewrite Table: {{label}}\nCREATE OR REPLACE TABLE {{schema_sql}}.{{table_name_sql}} AS\nSELECT * FROM ({{custom_sql}});",
        "table_update": "-- Snowflake SQL\n-- Table Update: {{label}}\nMERGE INTO {{schema_sql}}.{{table_name_sql}} AS {{target_alias}}\nUSING ({{custom_sql}}) AS source\nON {{join_expression}}\nWHEN MATCHED THEN UPDATE SET {{update_mapping_sql}};",
        "exposure": "-- Snowflake SQL\n-- Exposure: {{label}}\nCREATE OR REPLACE VIEW {{schema_sql}}.{{label_snake}} AS\nSELECT * FROM {{schema_sql}}.{{table_name_sql}};",
        "model": "-- Snowflake SQL\n-- Model: {{label}}\nCREATE OR REPLACE TABLE {{schema_sql}}.{{label_snake}} AS\nSELECT * FROM {{schema_sql}}.{{table_name_sql}};",
    },
}

CATEGORY_MAP = {
    "table_input": "bridge",
    "table_output": "bridge",
    "rewrite_table": "bridge",
    "table_update": "bridge",
    "exposure": "source-target",
    "model": "source-target",
}


def upgrade() -> None:
    for language, templates in NEW_TEMPLATES.items():
        for key, template in templates.items():
            category = CATEGORY_MAP.get(key, "transform")
            op.execute(
                f"""
                INSERT INTO code_templates (id, template_key, language, template, category, description)
                VALUES (gen_uuid_v7(), '{key}', '{language}',
                        $tmpl${template}$tmpl$,
                        '{category}', 'Auto-seeded by migration 0017')
                ON CONFLICT (template_key, language) DO UPDATE
                    SET template = EXCLUDED.template,
                        category = EXCLUDED.category
                """
            )


def downgrade() -> None:
    keys = list(set(k for templates in NEW_TEMPLATES.values() for k in templates))
    keys_sql = ", ".join(f"'{k}'" for k in keys)
    op.execute(f"DELETE FROM code_templates WHERE template_key IN ({keys_sql})")
