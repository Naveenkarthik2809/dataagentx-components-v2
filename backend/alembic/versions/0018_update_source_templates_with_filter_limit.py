"""Update source SQL templates to include filter, limit and column selection placeholders.

Revision ID: 0018
Revises: 0017
Create Date: 2026-05-21

Adds {{source_where_sql}}, {{source_limit_sql}}, {{source_columns_sql}} to all
source connector SQL and SnowSQL templates so that the dataSourceFilter, rowLimit
and dataSelection fields set in the wizard step-3 Configure panel are applied
when the pipeline executes.
"""
from typing import Sequence, Union
from alembic import op

revision: str = "0018"
down_revision: Union[str, None] = "0017"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

SQL_SOURCE_TEMPLATES = {
    "source_table":       "-- Source: {{connector_label}} ({{connector}})\nSELECT {{source_columns_sql}}\nFROM {{schema_sql}}.{{table_name_sql}}{{source_where_sql}}{{source_limit_sql}};",
    "source_mysql":       "-- MySQL Source: {{connector_label}}\nSELECT {{source_columns_sql}}\nFROM `{{schema_sql}}`.`{{table_name_sql}}`{{source_where_sql}}{{source_limit_sql}};",
    "source_postgresql":  "-- PostgreSQL Source: {{connector_label}}\nSELECT {{source_columns_sql}}\nFROM \"{{schema_sql}}\".\"{{table_name_sql}}\"{{source_where_sql}}{{source_limit_sql}};",
    "source_mssql":       "-- MSSQL Source: {{connector_label}}\nSELECT {{source_columns_sql}}\nFROM [{{schema_sql}}].[{{table_name_sql}}]{{source_where_sql}}{{source_limit_sql}};",
    "source_oracle":      "-- Oracle Source: {{connector_label}}\nSELECT {{source_columns_sql}}\nFROM {{schema_sql}}.{{table_name_sql}}{{source_where_sql}}{{source_limit_sql}};",
    "source_snowflake":   "-- Snowflake Source: {{connector_label}}\nSELECT {{source_columns_sql}}\nFROM {{schema_sql}}.{{table_name_sql}}{{source_where_sql}}{{source_limit_sql}};",
    "source_bigquery":    "-- BigQuery Source: {{connector_label}}\nSELECT {{source_columns_sql}}\nFROM `{{schema_sql}}.{{table_name_sql}}`{{source_where_sql}}{{source_limit_sql}};",
    "source_redshift":    "-- Redshift Source: {{connector_label}}\nSELECT {{source_columns_sql}}\nFROM {{schema_sql}}.{{table_name_sql}}{{source_where_sql}}{{source_limit_sql}};",
    "source_synapse":     "-- Synapse Source: {{connector_label}}\nSELECT {{source_columns_sql}}\nFROM [{{schema_sql}}].[{{table_name_sql}}]{{source_where_sql}}{{source_limit_sql}};",
    "source_databricks":  "-- Databricks Source: {{connector_label}}\nSELECT {{source_columns_sql}}\nFROM {{schema_sql}}.{{table_name_sql}}{{source_where_sql}}{{source_limit_sql}};",
    "source_hana":        "-- SAP HANA Source: {{connector_label}}\nSELECT {{source_columns_sql}}\nFROM \"{{schema_sql}}\".\"{{table_name_sql}}\"{{source_where_sql}}{{source_limit_sql}};",
}

SNOWSQL_SOURCE_TEMPLATE = "-- Snowflake SQL (SnowSQL)\n-- Source: {{connector_label}} ({{connector}})\nSELECT {{source_columns_sql}}\nFROM {{schema_sql}}.{{table_name_sql}}{{source_where_sql}}{{source_limit_sql}};"


def upgrade() -> None:
    for key, template in SQL_SOURCE_TEMPLATES.items():
        op.execute(
            f"""
            UPDATE code_templates
            SET template = $tmpl${template}$tmpl$
            WHERE template_key = '{key}' AND language = 'sql'
            """
        )
    # Also update the generic source_table snowsql template
    op.execute(
        f"""
        UPDATE code_templates
        SET template = $tmpl${SNOWSQL_SOURCE_TEMPLATE}$tmpl$
        WHERE template_key = 'source_table' AND language = 'snowsql'
        """
    )


def downgrade() -> None:
    pass
