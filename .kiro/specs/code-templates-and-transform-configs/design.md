# Design Document: Code Templates Backend Store + Transform Node Config Enhancements

## Overview

This design covers two complementary features: (1) a backend-persisted code templates store that replaces static JSON imports with a centralized PostgreSQL table, exposed via a read-only API and cached in a frontend Zustand store; and (2) enhanced transform-pipeline node configuration schemas with per-transform-type fields using `visibleWhen` conditional visibility and dynamic column options from upstream node schemas.

## Architecture

### System Context

```
┌─────────────────────────────────────────────────────────────────────┐
│  Frontend (Next.js)                                                  │
│                                                                      │
│  ┌──────────────┐    ┌───────────────────┐    ┌──────────────────┐  │
│  │ Auth Provider │───▶│ Code Templates    │    │ Workspace Store  │  │
│  │ (on login)   │    │ Store (Zustand)   │    │ (connections,    │  │
│  └──────────────┘    └────────┬──────────┘    │  nodes, schema)  │  │
│                               │               └────────┬─────────┘  │
│                               ▼                        │            │
│  ┌────────────────────────────────────────┐            │            │
│  │ Template Engine                         │            │            │
│  │ (reads store → fallback to static JSON) │            │            │
│  └────────────────────────────────────────┘            │            │
│                                                        ▼            │
│  ┌─────────────────────────────────────────────────────────────┐    │
│  │ DynamicConfigSidebar                                         │    │
│  │ (renders NodeConfigSchema, resolves upstream columns)        │    │
│  └─────────────────────────────────────────────────────────────┘    │
│                                                                      │
└──────────────────────────────────────────────────────────────────────┘
                               │
                               │ GET /api/v1/code-templates
                               ▼
┌──────────────────────────────────────────────────────────────────────┐
│  Backend (FastAPI)                                                    │
│                                                                      │
│  ┌──────────────────┐    ┌──────────────────────────────────────┐   │
│  │ code_templates   │───▶│ CodeTemplate model (SQLAlchemy)       │   │
│  │ router (GET)     │    │ code_templates table (PostgreSQL)     │   │
│  └──────────────────┘    └──────────────────────────────────────┘   │
│                                                                      │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │ Alembic Migration: create table + seed from JSON files        │   │
│  └──────────────────────────────────────────────────────────────┘   │
│                                                                      │
└──────────────────────────────────────────────────────────────────────┘
```

### Key Design Decisions

1. **Global table (not workspace-scoped)** — Like `connector_catalog`, code templates are platform-level data shared across all workspaces.
2. **No BaseModel inheritance** — The `CodeTemplate` SQLAlchemy model uses `Base` directly (same as `ConnectorCatalog`).
3. **Single read-only GET endpoint** — Returns all templates grouped by language. No CRUD needed; templates are managed via migrations.
4. **Zustand store with fetch-on-login** — Mirrors the `connectors-store` pattern: fetch once after auth, cache for session lifetime.
5. **Template engine fallback** — Store-first with static JSON fallback ensures the app works even if the API is unreachable.
6. **Single schema with visibleWhen** — One `NodeConfigSchema` for `transform-pipeline` with conditional fields per transform type (existing pattern).
7. **Dynamic columns from upstream** — The `DynamicConfigSidebar` resolves upstream node columns via `getUpstreamNodes()` from the workspace store.
8. **Forward-sync handles regeneration** — No new mechanism needed; the existing config-change → code-regeneration pipeline applies automatically.

## Components and Interfaces

### Backend Components

#### 1. CodeTemplate Model (`backend/app/models/data.py`)

```python
class CodeTemplate(Base):
    """Global catalog of code generation templates (not workspace-scoped)."""

    __tablename__ = "code_templates"

    id: Mapped[uuid_mod.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_uuid_v7()"),
        default=uuid_mod.uuid4,
    )
    template_key: Mapped[str] = mapped_column(Text, nullable=False)
    language: Mapped[str] = mapped_column(Text, nullable=False)
    template: Mapped[str] = mapped_column(Text, nullable=False)
    category: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, server_default=text("''"))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=text("now()"),
        default=lambda: datetime.now(timezone.utc),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=text("now()"),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    __table_args__ = (
        UniqueConstraint("template_key", "language", name="uq_code_templates_key_language"),
    )
```

#### 2. CodeTemplate Router (`backend/app/routers/code_templates.py`)

```python
router = APIRouter()

@router.get("")
async def list_code_templates(
    _: UserContext = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return all code templates grouped by language."""
    stmt = select(CodeTemplate).order_by(CodeTemplate.language, CodeTemplate.template_key)
    items = db.scalars(stmt).all()

    # Group by language
    grouped: dict[str, list[dict]] = {}
    for item in items:
        entry = CodeTemplateResponse.model_validate(item).model_dump(mode="json")
        grouped.setdefault(item.language, []).append(entry)

    return success_response(data=grouped)
```

#### 3. CodeTemplateResponse Schema (`backend/app/schemas/data.py`)

```python
class CodeTemplateResponse(SchemaBase):
    """Code template entry returned from API."""

    id: uuid.UUID
    template_key: str
    language: str
    template: str
    category: str
    description: str
    created_at: datetime
    updated_at: datetime
```

#### 4. Alembic Migration

The migration performs two operations:
1. **Create table** — `code_templates` with all columns and the unique constraint.
2. **Seed data** — Reads each JSON template file, derives `language` from filename (e.g., `sql-templates.json` → `"sql"`), and inserts rows with `category` derived from the template_key prefix.

Category derivation logic:

```python
def derive_category(template_key: str) -> str:
    """Derive category from template_key prefix."""
    prefix_map = {
        "source_": "source",
        "ddl_": "ddl",
        "transaction_": "transaction",
        "logic_": "logic",
        "prepare_": "prepare",
        "join_": "join",
        "tp_": "transform-pipeline",
        "action_": "action",
    }
    for prefix, category in prefix_map.items():
        if template_key.startswith(prefix):
            return category
    return "transform"
```

### Frontend Components

#### 5. Code Templates Store (`frontend/stores/code-templates-store.ts`)

```typescript
import { create } from "zustand";
import { apiClient } from "@/lib/api/client";

export interface CodeTemplateEntry {
  id: string;
  template_key: string;
  language: string;
  template: string;
  category: string;
  description: string;
}

interface CodeTemplatesState {
  /** Templates grouped by language, then keyed by template_key */
  templatesByLanguage: Record<string, Record<string, string>>;
  initialized: boolean;
  loading: boolean;
  error: string | null;
}

interface CodeTemplatesActions {
  fetch: () => Promise<void>;
  getTemplate: (key: string, language: string) => string | undefined;
  reset: () => void;
}

export const useCodeTemplatesStore = create<CodeTemplatesState & CodeTemplatesActions>(
  (set, get) => ({
    templatesByLanguage: {},
    initialized: false,
    loading: false,
    error: null,

    fetch: async () => {
      if (get().initialized) return;
      set({ loading: true, error: null });
      try {
        const res = await apiClient.get<Record<string, CodeTemplateEntry[]>>(
          "/code-templates"
        );
        // Transform grouped array response into lookup map
        const byLanguage: Record<string, Record<string, string>> = {};
        for (const [lang, templates] of Object.entries(res.data ?? {})) {
          byLanguage[lang] = {};
          for (const t of templates) {
            byLanguage[lang][t.template_key] = t.template;
          }
        }
        set({ templatesByLanguage: byLanguage, initialized: true, loading: false });
      } catch (e) {
        set({ error: (e as Error).message, loading: false });
      }
    },

    getTemplate: (key, language) => {
      return get().templatesByLanguage[language]?.[key];
    },

    reset: () => set({ templatesByLanguage: {}, initialized: false, loading: false, error: null }),
  })
);
```

#### 6. Template Engine Enhancement (`frontend/lib/pipeline-workspace/code-templates/template-engine.ts`)

The template engine's template resolution is updated to check the store first:

```typescript
import { useCodeTemplatesStore } from "@/stores/code-templates-store";

// Static JSON imports remain as fallback
import sqlTemplates from "./sql-templates.json";
import pythonTemplates from "./python-templates.json";
// ... other static imports

const STATIC_TEMPLATES: Record<string, Record<string, string>> = {
  sql: sqlTemplates,
  python: pythonTemplates,
  yaml: yamlTemplates,
  json: jsonTemplates,
  snowsql: snowsqlTemplates,
};

function resolveTemplate(key: string, language: string): string | undefined {
  // 1. Try store (populated from backend)
  const storeTemplate = useCodeTemplatesStore.getState().getTemplate(key, language);
  if (storeTemplate) return storeTemplate;

  // 2. Fallback to static JSON
  return STATIC_TEMPLATES[language]?.[key];
}
```

#### 7. Transform Pipeline Schema Enhancement (`frontend/lib/pipeline-workspace/mock/node-configs-mock.ts`)

A single `NodeConfigSchema` for `transform-pipeline` with `visibleWhen` conditions:

```typescript
const transformPipelineSchema: NodeConfigSchema = {
  nodeType: "transform-pipeline",
  label: "Transform Pipeline",
  fields: [
    {
      name: "transformType",
      type: "select",
      label: "Transform Type",
      description: "Type of transformation to apply",
      options: [
        { label: "PII Masking", value: "pii-masking" },
        { label: "Deduplication", value: "deduplication" },
        { label: "Null Handling", value: "null-handling" },
        { label: "Filter", value: "filter" },
        { label: "Type Casting", value: "type-casting" },
        { label: "Aggregation", value: "aggregation" },
      ],
      validation: { required: true },
      order: 1,
    },
    // ── PII Masking Fields ──
    {
      name: "columns",
      type: "multi-select",
      label: "Target Columns",
      description: "Columns to apply PII masking on",
      options: [], // Populated dynamically from upstream schema
      visibleWhen: { field: "transformType", operator: "eq", value: "pii-masking" },
      order: 2,
    },
    {
      name: "maskingStrategy",
      type: "select",
      label: "Masking Strategy",
      description: "Method used to mask sensitive data",
      options: [
        { label: "Full Mask", value: "full_mask" },
        { label: "Hash", value: "hash" },
        { label: "Partial Mask", value: "partial_mask" },
        { label: "Tokenize", value: "tokenize" },
      ],
      visibleWhen: { field: "transformType", operator: "eq", value: "pii-masking" },
      order: 3,
    },
    // ── Deduplication Fields ──
    {
      name: "keyColumns",
      type: "multi-select",
      label: "Key Columns",
      description: "Columns that define uniqueness for deduplication",
      options: [], // Populated dynamically from upstream schema
      visibleWhen: { field: "transformType", operator: "eq", value: "deduplication" },
      order: 2,
    },
    {
      name: "keepStrategy",
      type: "select",
      label: "Keep Strategy",
      description: "Which duplicate row to keep",
      options: [
        { label: "First", value: "first" },
        { label: "Last", value: "last" },
        { label: "Min", value: "min" },
        { label: "Max", value: "max" },
      ],
      visibleWhen: { field: "transformType", operator: "eq", value: "deduplication" },
      order: 3,
    },
    {
      name: "orderByColumn",
      type: "text",
      label: "Order By Column",
      description: "Column used to determine row ordering for keep strategy",
      visibleWhen: { field: "transformType", operator: "eq", value: "deduplication" },
      order: 4,
    },
    {
      name: "caseSensitive",
      type: "boolean",
      label: "Case Sensitive",
      description: "Whether deduplication comparison is case-sensitive",
      defaultValue: true,
      visibleWhen: { field: "transformType", operator: "eq", value: "deduplication" },
      order: 5,
    },
    // ── Null Handling Fields ──
    {
      name: "nullColumns",
      type: "multi-select",
      label: "Target Columns",
      description: "Columns to apply null handling on",
      options: [], // Populated dynamically from upstream schema
      visibleWhen: { field: "transformType", operator: "eq", value: "null-handling" },
      order: 2,
    },
    {
      name: "nullStrategy",
      type: "select",
      label: "Null Strategy",
      description: "How to handle null values",
      options: [
        { label: "Static Value", value: "static_value" },
        { label: "Forward Fill", value: "forward_fill" },
        { label: "Backward Fill", value: "backward_fill" },
        { label: "Drop Row", value: "drop_row" },
        { label: "Mean", value: "mean" },
        { label: "Median", value: "median" },
      ],
      visibleWhen: { field: "transformType", operator: "eq", value: "null-handling" },
      order: 3,
    },
    {
      name: "staticValue",
      type: "text",
      label: "Static Value",
      description: "Value to replace nulls with",
      visibleWhen: { field: "nullStrategy", operator: "eq", value: "static_value" },
      order: 4,
    },
    // ── Filter Fields ──
    {
      name: "filterColumn",
      type: "select",
      label: "Filter Column",
      description: "Column to filter on",
      options: [], // Populated dynamically from upstream schema
      visibleWhen: { field: "transformType", operator: "eq", value: "filter" },
      order: 2,
    },
    {
      name: "filterOperator",
      type: "select",
      label: "Operator",
      description: "Comparison operator for the filter",
      options: [
        { label: "Equals", value: "eq" },
        { label: "Not Equals", value: "neq" },
        { label: "Greater Than", value: "gt" },
        { label: "Less Than", value: "lt" },
        { label: "Greater or Equal", value: "gte" },
        { label: "Less or Equal", value: "lte" },
        { label: "Contains", value: "contains" },
        { label: "In", value: "in" },
        { label: "Not In", value: "not_in" },
        { label: "Is Null", value: "is_null" },
        { label: "Is Not Null", value: "is_not_null" },
      ],
      visibleWhen: { field: "transformType", operator: "eq", value: "filter" },
      order: 3,
    },
    {
      name: "filterValue",
      type: "text",
      label: "Filter Value",
      description: "Value to compare against",
      visibleWhen: { field: "filterOperator", operator: "notIn", value: ["is_null", "is_not_null"] },
      order: 4,
    },
    // ── Type Casting Fields ──
    {
      name: "castColumns",
      type: "multi-select",
      label: "Columns to Cast",
      description: "Columns to apply type casting on",
      options: [], // Populated dynamically from upstream schema
      visibleWhen: { field: "transformType", operator: "eq", value: "type-casting" },
      order: 2,
    },
    {
      name: "targetType",
      type: "select",
      label: "Target Type",
      description: "Data type to cast columns to",
      options: [
        { label: "VARCHAR", value: "VARCHAR" },
        { label: "INTEGER", value: "INTEGER" },
        { label: "DECIMAL", value: "DECIMAL" },
        { label: "BOOLEAN", value: "BOOLEAN" },
        { label: "DATE", value: "DATE" },
        { label: "TIMESTAMP", value: "TIMESTAMP" },
        { label: "FLOAT", value: "FLOAT" },
        { label: "BIGINT", value: "BIGINT" },
      ],
      visibleWhen: { field: "transformType", operator: "eq", value: "type-casting" },
      order: 3,
    },
    // ── Aggregation Fields ──
    {
      name: "groupByColumns",
      type: "multi-select",
      label: "Group By Columns",
      description: "Columns to group by",
      options: [], // Populated dynamically from upstream schema
      visibleWhen: { field: "transformType", operator: "eq", value: "aggregation" },
      order: 2,
    },
    {
      name: "aggregateFunction",
      type: "select",
      label: "Aggregate Function",
      description: "Aggregation function to apply",
      options: [
        { label: "SUM", value: "SUM" },
        { label: "COUNT", value: "COUNT" },
        { label: "AVG", value: "AVG" },
        { label: "MIN", value: "MIN" },
        { label: "MAX", value: "MAX" },
      ],
      visibleWhen: { field: "transformType", operator: "eq", value: "aggregation" },
      order: 3,
    },
    {
      name: "aggregateColumn",
      type: "select",
      label: "Aggregate Column",
      description: "Column to apply the aggregate function on",
      options: [], // Populated dynamically from upstream schema
      visibleWhen: { field: "transformType", operator: "eq", value: "aggregation" },
      order: 4,
    },
  ],
};
```

#### 8. Dynamic Column Resolution in DynamicConfigSidebar

The sidebar resolves upstream columns at render time:

```typescript
function resolveUpstreamColumns(nodeId: string): Array<{ label: string; value: string }> {
  const { getUpstreamNodes } = useWorkspaceStore.getState();
  const upstreamNodes = getUpstreamNodes(nodeId);

  if (upstreamNodes.length === 0) return [];

  // Use the first upstream node's columns
  const upstream = upstreamNodes[0];
  const columns = upstream.config.columns ?? upstream.config.createTableColumns ?? [];

  return (columns as Array<{ name: string }>).map((col) => ({
    label: col.name,
    value: col.name,
  }));
}
```

Fields with `options: []` and a dynamic marker (fields named `columns`, `keyColumns`, `nullColumns`, `filterColumn`, `castColumns`, `groupByColumns`, `aggregateColumn`) are populated by calling `resolveUpstreamColumns(selectedNodeId)` when the sidebar renders.

## Data Models

### Database Schema

```sql
CREATE TABLE code_templates (
    id          UUID PRIMARY KEY DEFAULT gen_uuid_v7(),
    template_key TEXT NOT NULL,
    language    TEXT NOT NULL,
    template    TEXT NOT NULL,
    category    TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_code_templates_key_language UNIQUE (template_key, language)
);
```

### API Response Shape

```json
{
  "success": true,
  "data": {
    "sql": [
      {
        "id": "uuid",
        "template_key": "dedup",
        "language": "sql",
        "template": "WITH ranked AS (...)",
        "category": "transform",
        "description": "",
        "created_at": "2024-01-01T00:00:00Z",
        "updated_at": "2024-01-01T00:00:00Z"
      }
    ],
    "python": [...],
    "yaml": [...],
    "json": [...],
    "snowsql": [...]
  }
}
```

### Frontend Store Shape

```typescript
{
  templatesByLanguage: {
    sql: { dedup: "WITH ranked AS ...", filter: "SELECT ...", ... },
    python: { dedup: "import pandas as pd\n...", ... },
    yaml: { ... },
    json: { ... },
    snowsql: { ... },
  },
  initialized: true,
  loading: false,
  error: null,
}
```

### Interfaces

#### Backend API

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/v1/code-templates` | JWT required | Returns all templates grouped by language |

#### Frontend Store API

| Method | Signature | Description |
|--------|-----------|-------------|
| `fetch` | `() => Promise<void>` | Fetches templates from backend (no-op if already initialized) |
| `getTemplate` | `(key: string, language: string) => string \| undefined` | Retrieves a single template by key and language |
| `reset` | `() => void` | Clears cached templates (for logout) |

#### Template Engine

| Function | Signature | Description |
|----------|-----------|-------------|
| `resolveTemplate` | `(key: string, language: string) => string \| undefined` | Store-first lookup with static JSON fallback |

#### Dynamic Column Resolution

| Function | Signature | Description |
|----------|-----------|-------------|
| `resolveUpstreamColumns` | `(nodeId: string) => Array<{label, value}>` | Returns column options from upstream node's schema |

## Error Handling

| Scenario | Behavior |
|----------|----------|
| Code templates API unreachable | Store sets `error`, template engine falls back to static JSON |
| Auth token expired on fetch | 401 triggers token refresh flow (existing auth-provider logic) |
| No upstream node connected | Column selector fields render with empty options list |
| Duplicate (template_key, language) insert | Database rejects with unique constraint violation |
| Template key not found in store or static | `resolveTemplate` returns `undefined`; code engine uses default template |

## Testing Strategy

### Unit Tests
- Verify `derive_category()` returns correct category for known prefixes and fallback for unknown keys
- Verify `resolveTemplate()` returns store value when store is initialized
- Verify `resolveTemplate()` returns static JSON value when store is empty
- Verify `resolveUpstreamColumns()` returns empty array when no upstream node exists
- Verify the transform-pipeline schema has correct field definitions for each transform type

### Property Tests
- Unique constraint enforcement across random (template_key, language) pairs
- Seed mapping correctness for all JSON template entries
- API grouping correctness for arbitrary template sets
- Template engine resolution with store/fallback for any key
- Dynamic column population for any upstream schema
- Conditional visibility evaluation for any config state
- Code regeneration correctness for any valid configuration

### Integration Tests
- End-to-end: migration creates table, seeds data, API returns grouped templates
- Auth-provider triggers code-templates-store fetch on login
- Forward-sync triggers code regeneration on config change

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Unique constraint enforcement

*For any* two code template rows with the same `template_key` and `language` values, the database SHALL reject the second insert with a unique constraint violation error.

**Validates: Requirements 1.2**

### Property 2: Seed mapping round-trip

*For any* key-value pair in a source JSON template file (e.g., `sql-templates.json`), the corresponding seeded row in the `code_templates` table SHALL have `template_key` equal to the JSON key, `language` derived from the filename, `template` equal to the JSON value, and `category` matching the prefix-to-category mapping for that key.

**Validates: Requirements 2.2, 2.3**

### Property 3: API response grouping correctness

*For any* set of code templates in the database, the GET `/api/v1/code-templates` response SHALL contain each template exactly once, grouped under its correct `language` key, with no template appearing under a different language group.

**Validates: Requirements 3.2**

### Property 4: Template engine resolution with fallback

*For any* template_key and language, the template engine SHALL return the store's cached value when the store is initialized, and SHALL return the static JSON value when the store is not initialized or empty — ensuring that a valid template is always returned for any key present in either source.

**Validates: Requirements 4.2, 4.3, 4.4**

### Property 5: Dynamic column population from upstream schema

*For any* transform-pipeline node with an upstream connection, and *for any* dynamic column field in the transform-pipeline schema, the field's options SHALL exactly match the column names from the upstream node's output schema (in the same order). When no upstream node is connected, all dynamic column fields SHALL have an empty options list.

**Validates: Requirements 6.3, 7.5, 8.4, 9.4, 10.3, 11.4, 11.5, 12.1, 12.2, 12.3**

### Property 6: Conditional field visibility correctness

*For any* transform-pipeline configuration state, a field with a `visibleWhen` condition SHALL be visible if and only if the referenced field's current value satisfies the condition's operator and value. Specifically, `filterValue` SHALL be visible for any `filterOperator` value not in `{is_null, is_not_null}`, and each transform-type-specific field SHALL be visible only when `transformType` matches its `visibleWhen` value.

**Validates: Requirements 5.2, 9.3**

### Property 7: Code regeneration reflects configuration

*For any* valid transform-pipeline configuration (with transformType, columns, operators, and values set), the code produced by the Config_Code_Engine SHALL contain references to the configured column names, operators, and values from that configuration.

**Validates: Requirements 13.2**
