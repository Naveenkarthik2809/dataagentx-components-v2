# Requirements Document

## Introduction

This feature introduces a backend-persisted code templates store and enhances the transform-pipeline node configuration sidebar with detailed, type-specific fields. The code templates table provides a centralized PostgreSQL store for all code generation templates (currently static JSON), exposed via a read-only API and cached in a frontend Zustand store. The transform node config enhancements replace the current minimal transform-pipeline schema with rich, per-transform-type fields using the existing `visibleWhen` conditional visibility pattern, with column selectors dynamically populated from the upstream node's output schema.

## Glossary

- **Code_Templates_Table**: A global (non-workspace-scoped) PostgreSQL table storing code generation templates keyed by template_key and language.
- **Template_Engine**: The frontend module (`template-engine.ts`) that resolves `{{placeholder}}` tokens in templates using node configuration to produce final code output.
- **Code_Templates_Store**: A frontend Zustand store that fetches and caches code templates from the backend API.
- **Transform_Pipeline_Schema**: The `NodeConfigSchema` definition for the `transform-pipeline` node type in `node-configs-mock.ts`, using `visibleWhen` conditions to show/hide fields per transform type.
- **DynamicConfigSidebar**: The frontend component that renders node configuration forms based on `NodeConfigSchema` definitions, evaluating `visibleWhen` conditions to control field visibility.
- **Upstream_Schema**: The output schema (column names and types) of the node connected as input to the current node, available at runtime.
- **Config_Code_Engine**: The frontend module that generates SQL/Python code from node configuration, triggered by the forward-sync mechanism when config changes.
- **Alembic_Migration**: A database migration script managed by Alembic that creates tables and seeds data.
- **Forward_Sync**: The existing mechanism that regenerates node code when configuration values change.

## Requirements

### Requirement 1: Code Templates Table Creation

**User Story:** As a platform engineer, I want code templates stored in a PostgreSQL table, so that templates are centrally managed and versionable via migrations.

#### Acceptance Criteria

1. THE Alembic_Migration SHALL create a `code_templates` table with columns: `id` (UUID primary key), `template_key` (text, not null), `language` (text, not null), `template` (text, not null), `category` (text, not null), `description` (text, not null), `created_at` (timestamptz, server default now), `updated_at` (timestamptz, server default now with on-update).
2. THE Code_Templates_Table SHALL enforce a UNIQUE constraint on the combination of `template_key` and `language`.
3. THE Code_Templates_Table SHALL be global and not scoped to any workspace.

### Requirement 2: Code Templates Data Seeding

**User Story:** As a platform engineer, I want existing JSON template files seeded into the database via an Alembic migration, so that the system has all templates available on deployment.

#### Acceptance Criteria

1. THE Alembic_Migration SHALL read template data from the existing JSON files (`sql-templates.json`, `python-templates.json`, `yaml-templates.json`, `json-templates.json`, `snowsql-templates.json`) and insert rows into the Code_Templates_Table.
2. THE Alembic_Migration SHALL map each key in a JSON template file to a row with the corresponding `template_key`, `language` (derived from the file name), and `template` (the template string value).
3. THE Alembic_Migration SHALL assign a `category` to each seeded template based on the template_key prefix (e.g., `source_`, `ddl_`, `transaction_`, `logic_`, `prepare_`, `join_`).
4. THE JSON template files SHALL remain in the repository as the source of truth for seeding future migrations.

### Requirement 3: Code Templates Read API

**User Story:** As a frontend application, I want a read-only API endpoint to fetch all code templates, so that the template engine can use backend-managed templates.

#### Acceptance Criteria

1. THE API SHALL expose a GET endpoint at `/api/v1/code-templates` that returns all rows from the Code_Templates_Table.
2. WHEN a GET request is received at `/api/v1/code-templates`, THE API SHALL return templates grouped by `language` in the response body.
3. THE API SHALL require authentication for the `/api/v1/code-templates` endpoint.
4. THE API SHALL return a response within 500ms under normal load conditions.

### Requirement 4: Frontend Code Templates Store

**User Story:** As a frontend developer, I want a Zustand store that caches code templates fetched from the backend, so that the template engine can access templates without repeated network calls.

#### Acceptance Criteria

1. WHEN a user logs in, THE Code_Templates_Store SHALL fetch all templates from the `/api/v1/code-templates` endpoint.
2. THE Code_Templates_Store SHALL cache the fetched templates in memory, keyed by language and template_key.
3. WHILE the Code_Templates_Store has cached templates, THE Template_Engine SHALL read templates from the Code_Templates_Store instead of static JSON imports.
4. IF the Code_Templates_Store fetch fails or templates have not loaded yet, THEN THE Template_Engine SHALL fall back to reading from the static JSON files bundled in the repository.

### Requirement 5: Transform Pipeline Schema — Transform Type Selector

**User Story:** As a data engineer, I want to select a transform type and see only the relevant configuration fields, so that I can configure transforms without confusion.

#### Acceptance Criteria

1. THE Transform_Pipeline_Schema SHALL include a `transformType` select field with options: `pii-masking`, `deduplication`, `null-handling`, `filter`, `type-casting`, `aggregation`.
2. THE Transform_Pipeline_Schema SHALL use `visibleWhen` conditions on all transform-type-specific fields so that only fields relevant to the selected `transformType` are displayed.

### Requirement 6: PII Masking Transform Configuration

**User Story:** As a data engineer, I want to configure PII masking by selecting columns and a masking strategy, so that sensitive data is protected according to my chosen method.

#### Acceptance Criteria

1. WHEN `transformType` equals `pii-masking`, THE DynamicConfigSidebar SHALL display a `columns` multi-select field for selecting target columns.
2. WHEN `transformType` equals `pii-masking`, THE DynamicConfigSidebar SHALL display a `maskingStrategy` select field with options: `full_mask`, `hash`, `partial_mask`, `tokenize`.
3. THE `columns` multi-select field for PII masking SHALL populate its options dynamically from the Upstream_Schema column names.

### Requirement 7: Deduplication Transform Configuration

**User Story:** As a data engineer, I want to configure deduplication by selecting key columns, a keep strategy, and ordering, so that I can remove duplicate rows precisely.

#### Acceptance Criteria

1. WHEN `transformType` equals `deduplication`, THE DynamicConfigSidebar SHALL display a `keyColumns` multi-select field for selecting deduplication key columns.
2. WHEN `transformType` equals `deduplication`, THE DynamicConfigSidebar SHALL display a `keepStrategy` select field with options: `first`, `last`, `min`, `max`.
3. WHEN `transformType` equals `deduplication`, THE DynamicConfigSidebar SHALL display an `orderByColumn` text field for specifying the ordering column.
4. WHEN `transformType` equals `deduplication`, THE DynamicConfigSidebar SHALL display a `caseSensitive` boolean field defaulting to true.
5. THE `keyColumns` multi-select field for deduplication SHALL populate its options dynamically from the Upstream_Schema column names.

### Requirement 8: Null Handling Transform Configuration

**User Story:** As a data engineer, I want to configure null handling by selecting columns, a strategy, and optionally a static replacement value, so that null values are handled according to my data quality rules.

#### Acceptance Criteria

1. WHEN `transformType` equals `null-handling`, THE DynamicConfigSidebar SHALL display a `columns` multi-select field for selecting target columns.
2. WHEN `transformType` equals `null-handling`, THE DynamicConfigSidebar SHALL display a `nullStrategy` select field with options: `static_value`, `forward_fill`, `backward_fill`, `drop_row`, `mean`, `median`.
3. WHEN `transformType` equals `null-handling` AND `nullStrategy` equals `static_value`, THE DynamicConfigSidebar SHALL display a `staticValue` text field.
4. THE `columns` multi-select field for null handling SHALL populate its options dynamically from the Upstream_Schema column names.

### Requirement 9: Filter Transform Configuration

**User Story:** As a data engineer, I want to configure row filtering by selecting a column, operator, and value, so that I can include or exclude rows based on conditions.

#### Acceptance Criteria

1. WHEN `transformType` equals `filter`, THE DynamicConfigSidebar SHALL display a `filterColumn` select field for choosing the filter column.
2. WHEN `transformType` equals `filter`, THE DynamicConfigSidebar SHALL display a `filterOperator` select field with options: `eq`, `neq`, `gt`, `lt`, `gte`, `lte`, `contains`, `in`, `not_in`, `is_null`, `is_not_null`.
3. WHEN `transformType` equals `filter` AND `filterOperator` is not `is_null` or `is_not_null`, THE DynamicConfigSidebar SHALL display a `filterValue` text field.
4. THE `filterColumn` select field SHALL populate its options dynamically from the Upstream_Schema column names.

### Requirement 10: Type Cast Transform Configuration

**User Story:** As a data engineer, I want to configure type casting by selecting columns and a target data type, so that I can convert column types for downstream compatibility.

#### Acceptance Criteria

1. WHEN `transformType` equals `type-casting`, THE DynamicConfigSidebar SHALL display a `castColumns` multi-select field for selecting columns to cast.
2. WHEN `transformType` equals `type-casting`, THE DynamicConfigSidebar SHALL display a `targetType` select field with options: `VARCHAR`, `INTEGER`, `DECIMAL`, `BOOLEAN`, `DATE`, `TIMESTAMP`, `FLOAT`, `BIGINT`.
3. THE `castColumns` multi-select field SHALL populate its options dynamically from the Upstream_Schema column names.

### Requirement 11: Aggregation Transform Configuration

**User Story:** As a data engineer, I want to configure aggregation by selecting group-by columns, an aggregate function, and an aggregate column, so that I can summarize data by groups.

#### Acceptance Criteria

1. WHEN `transformType` equals `aggregation`, THE DynamicConfigSidebar SHALL display a `groupByColumns` multi-select field for selecting group-by columns.
2. WHEN `transformType` equals `aggregation`, THE DynamicConfigSidebar SHALL display an `aggregateFunction` select field with options: `SUM`, `COUNT`, `AVG`, `MIN`, `MAX`.
3. WHEN `transformType` equals `aggregation`, THE DynamicConfigSidebar SHALL display an `aggregateColumn` select field for choosing the column to aggregate.
4. THE `groupByColumns` multi-select field SHALL populate its options dynamically from the Upstream_Schema column names.
5. THE `aggregateColumn` select field SHALL populate its options dynamically from the Upstream_Schema column names.

### Requirement 12: Dynamic Column Options from Upstream Schema

**User Story:** As a data engineer, I want column selector fields to automatically show columns from the upstream node's output, so that I can configure transforms without manually typing column names.

#### Acceptance Criteria

1. WHEN a transform-pipeline node is selected and has an upstream connection, THE DynamicConfigSidebar SHALL resolve the Upstream_Schema from the connected upstream node's output schema.
2. THE DynamicConfigSidebar SHALL populate all dynamic column multi-select and select fields with options derived from the Upstream_Schema column names.
3. IF no upstream node is connected, THEN THE DynamicConfigSidebar SHALL display column selector fields with an empty options list.

### Requirement 13: Config-Driven Code Regeneration

**User Story:** As a data engineer, I want code to regenerate automatically when I change transform configuration, so that the generated code always reflects my current settings.

#### Acceptance Criteria

1. WHEN a transform-pipeline node's configuration changes, THE Forward_Sync mechanism SHALL trigger code regeneration via the Config_Code_Engine.
2. THE Config_Code_Engine SHALL use the updated configuration fields (columns, strategy, operator, etc.) to produce the regenerated code output.
