# DataAgentX Git Sync — YAML + Native File Schema Specification

## Overview

Every workspace artifact in DataAgentX is serialized to a Git repository using YAML for metadata/config and native language files (SQL, Python, Markdown) for logic. The repo becomes the portable, version-controlled source of truth.

---

## Repository Structure

```
dataagentx-project/
├── dataagentx.yaml                          # Project manifest
│
├── pipelines/
│   └── {pipeline-slug}/
│       ├── pipeline.yaml                    # Pipeline definition (DAG, schedule, config)
│       └── components/
│           ├── {node-id}.sql                # SQL node logic
│           ├── {node-id}.py                 # Python node logic
│           └── {node-id}.yaml              # Node-specific config overrides
│
├── semantic-models/
│   └── {model-slug}/
│       ├── model.yaml                       # Semantic model definition
│       └── sql/
│           ├── {metric-name}.sql            # Custom metric SQL
│           └── {validation-rule}.sql        # Validation query
│
├── domain-models/
│   └── {model-slug}/
│       └── model.yaml                       # Domain model definition
│
├── agents/
│   └── {agent-slug}/
│       ├── agent.yaml                       # Agent config
│       ├── prompts/
│       │   └── {prompt-name}.md             # Prompt templates (Markdown)
│       └── tools/
│           └── {tool-name}.yaml             # Tool definitions
│
├── connections/
│   └── connections.yaml                     # Connection references (NO secrets)
│
├── policies/
│   └── {policy-slug}.yaml                   # Governance policies
│
├── contracts/
│   └── {contract-slug}.yaml                 # Data quality contracts
│
└── .dataagentx/
    ├── sync.yaml                            # Sync configuration
    └── lock.yaml                            # Version lock (entity ID ↔ file mapping)
```

---

## File Schemas

### 1. Project Manifest — `dataagentx.yaml`

```yaml
# DataAgentX Project Manifest
kind: project
version: "1.0"

metadata:
  name: "Customer Analytics Platform"
  slug: "customer-analytics"
  description: "End-to-end customer data pipeline and analytics"
  environment: DEV          # DEV | STAGING | PROD
  owner: admin@dataagentx.ai
  tags: [analytics, customer, production]

settings:
  default_runtime: snowflake-prod
  timezone: UTC
  auto_sync: true           # Auto-commit on save
  sync_branch: main         # Target branch for auto-sync
```

---

### 2. Pipeline — `pipelines/{slug}/pipeline.yaml`

```yaml
kind: pipeline
version: "1.0"

metadata:
  name: "Customer Ingestion"
  slug: customer-ingestion
  description: "Ingest customer data from source systems"
  type: orchestration       # orchestration | transformation
  environment: DEV
  status: active
  schedule: "0 6 * * *"    # Cron expression (null = manual)
  runtime: snowflake-prod   # Reference to system runtime

nodes:
  - id: extract_customers
    type: source-table:snowflake
    label: "Extract Customers"
    position: { x: 100, y: 200 }
    config:
      database: RAW
      schema: PUBLIC
      table: CUSTOMERS
    component: components/extract_customers.sql

  - id: transform_data
    type: python-transform
    label: "Transform & Enrich"
    position: { x: 400, y: 200 }
    config:
      timeout_ms: 30000
    component: components/transform_data.py

  - id: validate_schema
    type: dq-check
    label: "Schema Validation"
    position: { x: 700, y: 200 }
    config:
      fail_on_error: true
    component: components/validate_schema.sql

  - id: load_warehouse
    type: destination:snowflake
    label: "Load to Warehouse"
    position: { x: 1000, y: 200 }
    config:
      database: ANALYTICS
      schema: PUBLIC
      table: DIM_CUSTOMERS
      write_mode: overwrite

edges:
  - source: extract_customers
    target: transform_data
  - source: transform_data
    target: validate_schema
  - source: validate_schema
    target: load_warehouse

tags: [ingestion, customer, daily]
```

**Component files** (native language):

`pipelines/customer-ingestion/components/extract_customers.sql`:
```sql
-- Extract active customers updated since last run
SELECT
    customer_id,
    full_name,
    email,
    segment,
    created_at,
    updated_at
FROM {{ source_database }}.{{ source_schema }}.CUSTOMERS
WHERE status = 'active'
  AND updated_at > '{{ last_run_timestamp }}'
```

`pipelines/customer-ingestion/components/transform_data.py`:
```python
"""Transform and enrich customer data using Snowpark."""
from snowflake.snowpark import Session, DataFrame
from snowflake.snowpark.functions import col, upper, when


def transform(session: Session, input_df: DataFrame) -> DataFrame:
    return (
        input_df
        .with_column("full_name", upper(col("full_name")))
        .with_column("segment_label", when(col("segment") == "enterprise", "Enterprise")
                     .otherwise("SMB"))
        .filter(col("email").is_not_null())
    )
```

---

### 3. Semantic Model — `semantic-models/{slug}/model.yaml`

```yaml
kind: semantic-model
version: "1.0"

metadata:
  name: "Revenue Model"
  slug: revenue
  description: "Revenue metrics across all product lines"
  version: "2.1.0"
  status: active
  team: analytics

tables:
  - name: fact_revenue
    source:
      database: ANALYTICS
      schema: PUBLIC
      table: FACT_REVENUE
    columns:
      - name: order_id
        type: string
        primary_key: true
      - name: customer_id
        type: string
        foreign_key: dim_customers.customer_id
      - name: amount
        type: decimal
      - name: order_date
        type: timestamp
      - name: category
        type: string

  - name: dim_customers
    source:
      database: ANALYTICS
      schema: PUBLIC
      table: DIM_CUSTOMERS
    columns:
      - name: customer_id
        type: string
        primary_key: true
      - name: full_name
        type: string
      - name: segment
        type: string

dimensions:
  - name: date
    type: time
    table: fact_revenue
    column: order_date
    time_grains: [day, week, month, quarter, year]

  - name: product_category
    type: categorical
    table: fact_revenue
    column: category

  - name: customer_segment
    type: categorical
    table: dim_customers
    column: segment

measures:
  - name: total_revenue
    type: sum
    table: fact_revenue
    column: amount

  - name: order_count
    type: count
    table: fact_revenue
    column: order_id

  - name: avg_order_value
    type: average
    table: fact_revenue
    column: amount

  - name: revenue_per_customer
    type: derived
    sql_file: sql/revenue_per_customer.sql

metrics:
  - name: monthly_recurring_revenue
    type: derived
    formula: "SUM(amount) WHERE is_recurring = true"
    time_grain: month

relations:
  - from: fact_revenue.customer_id
    to: dim_customers.customer_id
    type: many_to_one

validation_rules:
  - name: amount_positive
    table: fact_revenue
    sql_file: sql/validate_amount_positive.sql
    severity: error

  - name: no_null_customers
    table: fact_revenue
    expression: "customer_id IS NOT NULL"
    severity: warning

security:
  row_level:
    - role: analyst
      filter: "segment IN ('SMB')"
    - role: admin
      filter: null  # Full access
  column_level:
    - column: amount
      roles: [admin, finance]
```

`semantic-models/revenue/sql/revenue_per_customer.sql`:
```sql
-- Custom derived metric: revenue per unique customer
SELECT
    SUM(fr.amount) / NULLIF(COUNT(DISTINCT fr.customer_id), 0)
FROM {{ ref('fact_revenue') }} fr
```

---

### 4. Domain Model — `domain-models/{slug}/model.yaml`

```yaml
kind: domain-model
version: "1.0"

metadata:
  name: "E-Commerce Domain"
  slug: ecommerce
  description: "Core e-commerce domain entities and business events"
  industry: retail
  version: "1.2.0"
  status: active
  icon: shopping_cart
  tags: [retail, ecommerce, orders]

entities:
  - name: Customer
    description: "A person or organization that purchases products"
    attributes:
      - name: customer_id
        type: uuid
        primary_key: true
      - name: email
        type: string
        unique: true
        validation: email
      - name: full_name
        type: string
        required: true
      - name: segment
        type: enum
        values: [enterprise, smb, individual]
      - name: lifetime_value
        type: decimal
      - name: created_at
        type: timestamp

  - name: Order
    description: "A purchase transaction"
    attributes:
      - name: order_id
        type: uuid
        primary_key: true
      - name: customer_id
        type: uuid
        foreign_key: Customer.customer_id
      - name: total_amount
        type: decimal
        required: true
      - name: status
        type: enum
        values: [pending, confirmed, shipped, delivered, cancelled]
      - name: ordered_at
        type: timestamp

  - name: Product
    description: "An item available for purchase"
    attributes:
      - name: product_id
        type: uuid
        primary_key: true
      - name: name
        type: string
        required: true
      - name: category
        type: string
      - name: price
        type: decimal
      - name: sku
        type: string
        unique: true

events:
  - name: OrderPlaced
    entity: Order
    trigger: "status changes to 'confirmed'"
    payload: [order_id, customer_id, total_amount, ordered_at]

  - name: CustomerSegmentChanged
    entity: Customer
    trigger: "segment value changes"
    payload: [customer_id, old_segment, new_segment]

  - name: OrderDelivered
    entity: Order
    trigger: "status changes to 'delivered'"
    payload: [order_id, customer_id, delivered_at]

rules:
  - name: order_amount_positive
    entity: Order
    condition: "total_amount > 0"
    severity: error
    message: "Order amount must be positive"

  - name: customer_email_required
    entity: Customer
    condition: "email IS NOT NULL"
    severity: error
    message: "Customer must have an email"
```

---

### 5. Agent — `agents/{slug}/agent.yaml`

```yaml
kind: agent
version: "1.0"

metadata:
  name: "Data Quality Agent"
  slug: data-quality-agent
  description: "Monitors data quality and alerts on anomalies"
  status: active

model:
  provider: openai
  name: gpt-4o
  config:
    temperature: 0.1
    max_tokens: 4096

prompts:
  - name: system
    file: prompts/system.md
  - name: quality_check
    file: prompts/quality_check.md
    variables:
      - name: table_name
        type: string
        required: true
      - name: threshold
        type: number
        default: 0.95

tools:
  - name: run_sql_query
    type: mcp
    description: "Execute SQL query against Snowflake"
    endpoint: /api/v1/snowflake/query
    auth: workspace
    timeout_ms: 30000
    input_schema:
      type: object
      properties:
        sql:
          type: string
          description: "SQL query to execute"
      required: [sql]

  - name: send_alert
    type: webhook
    description: "Send alert notification"
    endpoint: /api/v1/notifications
    auth: workspace
    input_schema:
      type: object
      properties:
        channel:
          type: string
          enum: [slack, email, in_app]
        message:
          type: string
      required: [channel, message]

rag_contexts:
  - name: schema_docs
    type: document
    source: "semantic-models/revenue/model.yaml"

config:
  max_retries: 3
  retry_delay_ms: 1000
  concurrent_tools: 2
```

`agents/data-quality-agent/prompts/system.md`:
```markdown
You are a Data Quality Agent for the DataAgentX platform.

Your responsibilities:
- Monitor data freshness and completeness
- Detect schema drift and anomalies
- Alert the team when quality thresholds are breached

Rules:
- Always verify before alerting (reduce false positives)
- Include the affected table, column, and sample data in alerts
- Suggest remediation steps when possible
```

---

### 6. Connections — `connections/connections.yaml`

```yaml
kind: connections
version: "1.0"

# NOTE: No secrets are stored here. Only references and non-sensitive config.
# Credentials are managed via workspace_service_configs (UI/API).

connections:
  - name: snowflake-prod
    type: snowflake
    config:
      account_url: https://PVFNNNC-KL47976.snowflakecomputing.com
      warehouse: COMPUTE_WH
      database: ANALYTICS
      schema: PUBLIC
      role: ACCOUNTADMIN
    auth_method: pat         # pat | oauth | manual | key_pair
    # credentials: NEVER stored in git

  - name: github-main
    type: github
    config:
      org: dataagentx
      username: karthikmk-dev
    auth_method: oauth
```

---

### 7. Policy — `policies/{slug}.yaml`

```yaml
kind: policy
version: "1.0"

metadata:
  name: "PII Data Governance"
  slug: pii-governance
  description: "Enforce PII handling rules across all pipelines"
  scope: workspace          # global | workspace | pipeline | source
  status: enforced          # enforced | audit | disabled

rules:
  - name: mask_email
    condition: "column.type == 'email'"
    action: mask
    config:
      pattern: "***@{domain}"

  - name: encrypt_ssn
    condition: "column.tag == 'pii:ssn'"
    action: encrypt
    config:
      algorithm: AES-256

  - name: restrict_access
    condition: "table.classification == 'confidential'"
    action: restrict
    config:
      allowed_roles: [admin, compliance]

  - name: audit_access
    condition: "table.classification IN ('confidential', 'internal')"
    action: log
    config:
      log_level: info
      include_query: true
```

---

### 8. Contract — `contracts/{slug}.yaml`

```yaml
kind: contract
version: "1.0"

metadata:
  name: "Customer Data SLA"
  slug: customer-data-sla
  description: "Data quality contract for customer dimension table"
  status: compliant
  datasource: snowflake-prod

sla:
  target: 99.5              # Percentage
  measurement_window: 7d    # Rolling window

checks:
  - name: freshness
    type: freshness
    config:
      table: ANALYTICS.PUBLIC.DIM_CUSTOMERS
      column: updated_at
      max_age: 6h
    severity: critical

  - name: row_count
    type: volume
    config:
      table: ANALYTICS.PUBLIC.DIM_CUSTOMERS
      min_rows: 10000
      max_change_pct: 20
    severity: warning

  - name: null_check
    type: completeness
    config:
      table: ANALYTICS.PUBLIC.DIM_CUSTOMERS
      columns: [customer_id, email, full_name]
      max_null_pct: 0
    severity: error

  - name: uniqueness
    type: uniqueness
    config:
      table: ANALYTICS.PUBLIC.DIM_CUSTOMERS
      columns: [customer_id]
    severity: critical
```

---

### 9. Sync Configuration — `.dataagentx/sync.yaml`

```yaml
# Git sync configuration for this workspace
kind: sync-config
version: "1.0"

repository:
  provider: github
  owner: dataagentx
  repo: customer-analytics
  branch: main
  path: /                   # Root path in repo (for monorepo support)

sync:
  mode: bidirectional       # platform_to_git | git_to_platform | bidirectional
  auto_commit: true         # Commit on every save
  commit_prefix: "[dataagentx]"
  commit_author:
    name: DataAgentX Bot
    email: bot@dataagentx.ai

  # What to sync
  include:
    - pipelines/**
    - semantic-models/**
    - domain-models/**
    - agents/**
    - connections/**
    - policies/**
    - contracts/**

  # What to never sync (even if in include paths)
  exclude:
    - "**/*.secret"
    - ".dataagentx/lock.yaml"

  # Conflict resolution
  conflicts:
    strategy: platform_wins  # platform_wins | git_wins | manual
```

---

### 10. Lock File — `.dataagentx/lock.yaml`

```yaml
# Maps platform entity IDs to file paths for bidirectional sync.
# Auto-generated — do not edit manually.
kind: lock
version: "1.0"
generated_at: "2026-05-21T10:30:00Z"

entities:
  - id: "6fbadc9d-3b39-48be-8528-1a2547af5d20"
    kind: pipeline
    path: pipelines/customer-ingestion/pipeline.yaml
    last_synced_at: "2026-05-21T10:30:00Z"
    checksum: sha256:abc123...

  - id: "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
    kind: semantic-model
    path: semantic-models/revenue/model.yaml
    last_synced_at: "2026-05-21T10:28:00Z"
    checksum: sha256:def456...

  - id: "f0e1d2c3-b4a5-6789-0fed-cba987654321"
    kind: agent
    path: agents/data-quality-agent/agent.yaml
    last_synced_at: "2026-05-21T10:25:00Z"
    checksum: sha256:ghi789...
```

---

## Serialization Rules

| Platform Field | File Representation | Notes |
|---------------|--------------------|----|
| `id` (UUID) | Not in YAML | Tracked in `.dataagentx/lock.yaml` |
| `workspace_id` | Not in YAML | Implicit from repo ↔ workspace binding |
| `created_at` / `updated_at` | Not in YAML | Git history provides this |
| `created_by` / `updated_by` | Not in YAML | Git commit author provides this |
| `deleted_at` | File deletion | `git rm` = soft delete on import |
| `owner_id` | `metadata.owner` (email) | Resolved to UUID on import |
| `status` | `metadata.status` | Synced bidirectionally |
| `credentials` / `auth_config` | NEVER in files | Security: managed via UI only |
| JSONB config fields | Expanded as YAML structure | Human-readable |
| Code (SQL/Python) | Separate native files | Referenced via `component:` or `sql_file:` |
| Prompts | `.md` files | Markdown for readability |

---

## Sync Operations

### Platform → Git (Export/Push)

1. Serialize entity to YAML + native files
2. Compute diff against current repo state
3. Stage changed files
4. Commit with message: `[dataagentx] Update pipeline: customer-ingestion`
5. Push to configured branch

### Git → Platform (Import/Pull)

1. Clone/pull repo
2. Parse all YAML files by `kind:` field
3. For each entity:
   - If lock file has matching path → update existing entity
   - If no match → create new entity
4. For deleted files → soft-delete corresponding entity
5. Update lock file

### Conflict Detection

- Compare `checksum` in lock file vs current file hash
- Compare `last_synced_at` vs entity `updated_at`
- If both changed since last sync → conflict (resolve per strategy)

---

## Implementation Priority

| Phase | Scope | Effort |
|-------|-------|--------|
| 1 | Serializers (entity → YAML/files) for all entity types | Medium |
| 2 | Export action (manual "Push to Git" button) | Low |
| 3 | Import action (manual "Import from Repo") | Medium |
| 4 | Auto-sync on save (Platform → Git) | Medium |
| 5 | Webhook listener (Git → Platform on PR merge) | Medium |
| 6 | Branch workflow (workspace ↔ branch binding) | High |
| 7 | Conflict resolution UI | High |
