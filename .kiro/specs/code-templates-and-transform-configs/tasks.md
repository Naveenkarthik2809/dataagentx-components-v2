# Implementation Plan: Code Templates Backend Store + Transform Node Config Enhancements

## Overview

This plan implements two complementary features: (1) a backend-persisted code templates store with a PostgreSQL table, Alembic migration with seeding, a read-only FastAPI endpoint, and a frontend Zustand store with template engine integration; and (2) enhanced transform-pipeline node configuration with per-transform-type fields using `visibleWhen` conditions and dynamic column resolution from upstream nodes.

## Tasks

- [x] 1. Backend: Code Templates model, schema, and router
  - [x] 1.1 Add CodeTemplate SQLAlchemy model to `backend/app/models/data.py`
    - Add the `CodeTemplate` class using `Base` directly (not `BaseModel`), matching the `ConnectorCatalog` pattern
    - Columns: `id` (UUID PK with gen_uuid_v7), `template_key` (Text), `language` (Text), `template` (Text), `category` (Text), `description` (Text, default ''), `created_at`, `updated_at`
    - Add `UniqueConstraint("template_key", "language", name="uq_code_templates_key_language")`
    - _Requirements: 1.1, 1.2, 1.3_

  - [x] 1.2 Add CodeTemplateResponse Pydantic schema to `backend/app/schemas/data.py`
    - Add `CodeTemplateResponse(SchemaBase)` with fields: `id`, `template_key`, `language`, `template`, `category`, `description`, `created_at`, `updated_at`
    - _Requirements: 3.1, 3.2_

  - [x] 1.3 Create code templates router at `backend/app/routers/code_templates.py`
    - Implement `GET ""` endpoint that returns all templates grouped by language
    - Require authentication via `get_current_user` dependency
    - Query all `CodeTemplate` rows ordered by language and template_key
    - Group results by `language` key in the response using `success_response(data=grouped)`
    - _Requirements: 3.1, 3.2, 3.3_

  - [x] 1.4 Register the code_templates router in `backend/app/main.py`
    - Import `code_templates` from `app.routers`
    - Add entry to `ROUTER_REGISTRY`: `{"router": code_templates.router, "prefix": "/api/v1/code-templates", "tags": ["Code Templates"]}`
    - _Requirements: 3.1_

- [x] 2. Backend: Alembic migration with table creation and data seeding
  - [x] 2.1 Create Alembic migration that creates the `code_templates` table and seeds data
    - Create table with all columns and the unique constraint `uq_code_templates_key_language`
    - Read JSON template files from `frontend/lib/pipeline-workspace/code-templates/*.json` (sql, python, yaml, json, snowsql)
    - Derive `language` from filename (e.g., `sql-templates.json` → `"sql"`)
    - Derive `category` from template_key prefix using the prefix map: `source_` → source, `ddl_` → ddl, `transaction_` → transaction, `logic_` → logic, `prepare_` → prepare, `join_` → join, `tp_` → transform-pipeline, `action_` → action, default → transform
    - Insert all key-value pairs as rows with `op.bulk_insert`
    - Implement downgrade to drop the table
    - _Requirements: 1.1, 1.2, 2.1, 2.2, 2.3_

- [x] 3. Checkpoint - Backend verification
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Frontend: Code Templates Store and template engine integration
  - [x] 4.1 Create the code templates Zustand store at `frontend/stores/code-templates-store.ts`
    - Define `CodeTemplateEntry` interface with fields: `id`, `template_key`, `language`, `template`, `category`, `description`
    - Implement `fetch()` that calls `GET /code-templates`, transforms grouped array response into `Record<string, Record<string, string>>` lookup map, sets `initialized: true`
    - Implement `getTemplate(key, language)` for single template lookup
    - Implement `reset()` to clear state on logout
    - Use the same fetch-once pattern as `connectors-store.ts` (skip if `initialized`)
    - _Requirements: 4.1, 4.2_

  - [x] 4.2 Update template engine to use store-first resolution with static JSON fallback
    - In `frontend/lib/pipeline-workspace/code-templates/template-engine.ts`, add a `resolveTemplate(key, language)` function
    - First check `useCodeTemplatesStore.getState().getTemplate(key, language)`
    - Fall back to static JSON imports (`STATIC_TEMPLATES[language]?.[key]`) if store returns undefined
    - Update existing template resolution logic to use `resolveTemplate` instead of direct JSON access
    - _Requirements: 4.3, 4.4_

  - [x] 4.3 Add code templates store fetch to auth-provider on login
    - In `frontend/components/providers/auth-provider.tsx`, import `useCodeTemplatesStore`
    - In the post-login initialization effect, call `useCodeTemplatesStore.getState().fetch()` (non-blocking, same pattern as pipeline-node-types-store)
    - _Requirements: 4.1_

- [x] 5. Frontend: Transform Pipeline schema enhancement
  - [x] 5.1 Replace the existing `transformPipelineSchema` in `frontend/lib/pipeline-workspace/mock/node-configs-mock.ts`
    - Update `transformType` options to include: `pii-masking`, `deduplication`, `null-handling`, `filter`, `type-casting`, `aggregation`
    - Add PII Masking fields: `columns` (multi-select, `visibleWhen` transformType eq pii-masking), `maskingStrategy` (select with full_mask/hash/partial_mask/tokenize)
    - Add Deduplication fields: `keyColumns` (multi-select), `keepStrategy` (select with first/last/min/max), `orderByColumn` (text), `caseSensitive` (boolean, default true)
    - Add Null Handling fields: `nullColumns` (multi-select), `nullStrategy` (select with static_value/forward_fill/backward_fill/drop_row/mean/median), `staticValue` (text, visibleWhen nullStrategy eq static_value)
    - Add Filter fields: `filterColumn` (select), `filterOperator` (select with eq/neq/gt/lt/gte/lte/contains/in/not_in/is_null/is_not_null), `filterValue` (text, visibleWhen filterOperator notIn [is_null, is_not_null])
    - Add Type Casting fields: `castColumns` (multi-select), `targetType` (select with VARCHAR/INTEGER/DECIMAL/BOOLEAN/DATE/TIMESTAMP/FLOAT/BIGINT)
    - Add Aggregation fields: `groupByColumns` (multi-select), `aggregateFunction` (select with SUM/COUNT/AVG/MIN/MAX), `aggregateColumn` (select)
    - All multi-select/select column fields use `options: []` (populated dynamically)
    - All transform-type-specific fields use `visibleWhen: { field: "transformType", operator: "eq", value: "<type>" }`
    - _Requirements: 5.1, 5.2, 6.1, 6.2, 7.1, 7.2, 7.3, 7.4, 8.1, 8.2, 8.3, 9.1, 9.2, 9.3, 10.1, 10.2, 11.1, 11.2, 11.3_

  - [x] 5.2 Add dynamic upstream column resolution in `frontend/components/pipeline-workspace/dynamic-config-sidebar.tsx`
    - Add a `resolveUpstreamColumns(nodeId)` function that uses `getUpstreamNodes` from workspace store
    - Returns `Array<{ label: string; value: string }>` from the first upstream node's `config.columns` or `config.createTableColumns`
    - When rendering fields with `options: []` that are dynamic column fields (columns, keyColumns, nullColumns, filterColumn, castColumns, groupByColumns, aggregateColumn), populate options from `resolveUpstreamColumns`
    - Return empty options when no upstream node is connected
    - _Requirements: 6.3, 7.5, 8.4, 9.4, 10.3, 11.4, 11.5, 12.1, 12.2, 12.3_

- [x] 6. Checkpoint - Full integration verification
  - Ensure all tests pass, ask the user if questions arise.

- [ ]* 7. Property-based tests
  - [ ]* 7.1 Write property test for unique constraint enforcement
    - **Property 1: Unique constraint enforcement**
    - **Validates: Requirements 1.2**

  - [ ]* 7.2 Write property test for seed mapping round-trip
    - **Property 2: Seed mapping round-trip**
    - **Validates: Requirements 2.2, 2.3**

  - [ ]* 7.3 Write property test for API response grouping correctness
    - **Property 3: API response grouping correctness**
    - **Validates: Requirements 3.2**

  - [ ]* 7.4 Write property test for template engine resolution with fallback
    - **Property 4: Template engine resolution with fallback**
    - **Validates: Requirements 4.2, 4.3, 4.4**

  - [ ]* 7.5 Write property test for dynamic column population from upstream schema
    - **Property 5: Dynamic column population from upstream schema**
    - **Validates: Requirements 6.3, 7.5, 8.4, 9.4, 10.3, 11.4, 11.5, 12.1, 12.2, 12.3**

  - [ ]* 7.6 Write property test for conditional field visibility correctness
    - **Property 6: Conditional field visibility correctness**
    - **Validates: Requirements 5.2, 9.3**

  - [ ]* 7.7 Write property test for code regeneration reflects configuration
    - **Property 7: Code regeneration reflects configuration**
    - **Validates: Requirements 13.2**

- [x] 8. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document
- The JSON template files remain in the repository as static fallback (Requirement 2.4)
- Forward-sync (Requirement 13.1) is already handled by the existing pipeline mechanism — no new code needed
- The code templates table is global (not workspace-scoped), matching the ConnectorCatalog pattern

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["1.3", "2.1", "4.1"] },
    { "id": 2, "tasks": ["1.4", "4.2", "4.3", "5.1"] },
    { "id": 3, "tasks": ["5.2"] },
    { "id": 4, "tasks": ["7.1", "7.2", "7.3", "7.4", "7.5", "7.6", "7.7"] }
  ]
}
```
