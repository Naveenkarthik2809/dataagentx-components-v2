# Requirements Document

## Introduction

This specification covers the refactoring of the DataAgentX data layer to rename `data_endpoints` to `data_sources`, remove the redundant `connections` table (since `connector_catalog` serves the same purpose), update foreign key relationships, make the `direction` field nullable, and move introspection endpoints from the connections router to the data_sources router. Frontend stores and API paths are updated accordingly.

## Glossary

- **DataSource**: The renamed model (formerly DataEndpoint) representing a unified data source or destination linked to a connector catalog entry.
- **ConnectorCatalog**: Global catalog of available connector types (not workspace-scoped). Replaces the role previously held by the Connection model.
- **IntrospectionEndpoint**: API endpoints that test connectivity, list schemas, list tables, and retrieve metadata using raw connector configuration.
- **DataSourcesRouter**: The FastAPI router serving CRUD and introspection operations at `/api/v1/data-sources`.
- **ConnectionWizard**: The frontend multi-step wizard that creates DataSource records.
- **WorkspaceScoped**: A record that belongs to a specific workspace via `workspace_id` (uses BaseModel mixin).

## Requirements

### Requirement 1

**User Story:** As a developer, I want the `DataEndpoint` model renamed to `DataSource` with table name `data_sources`, so that the naming is consistent with the domain language used across the application.

#### Acceptance Criteria

1. WHEN the application starts, THE DataSource model SHALL map to a database table named `data_sources`.
2. THE DataSource model SHALL retain all columns previously defined on DataEndpoint (connection_id, project_id, name, direction, type, status, sync_mode, owner_id, last_sync_at, record_count, sync_config, write_config, objects).
3. WHEN Pydantic schemas are used for DataSource CRUD operations, THE system SHALL use schemas named DataSourceCreate, DataSourceUpdate, and DataSourceResponse.
4. THE DataSource model SHALL use index names and constraint names prefixed with `data_sources` instead of `data_endpoints`.

### Requirement 2

**User Story:** As a developer, I want the `connections` table and all associated code removed, so that the codebase has a single source of truth for connector definitions via `connector_catalog`.

#### Acceptance Criteria

1. WHEN the refactoring is complete, THE system SHALL have no Connection model class in the models module.
2. WHEN the refactoring is complete, THE system SHALL have no ConnectionCreate, ConnectionUpdate, or ConnectionResponse schemas.
3. WHEN the refactoring is complete, THE system SHALL have no connections router registered in the application.
4. WHEN the refactoring is complete, THE system SHALL have no import references to the Connection model or connection schemas in any active module.

### Requirement 3

**User Story:** As a developer, I want the `connection_id` foreign key on `data_sources` to reference `connector_catalog.id`, so that data sources link directly to the global connector catalog.

#### Acceptance Criteria

1. THE DataSource model SHALL define `connection_id` as a foreign key referencing `connector_catalog.id` with `ondelete="SET NULL"`.
2. THE DataSource model SHALL allow `connection_id` to be nullable (since a catalog entry could be removed).
3. WHEN a DataSource is created, THE system SHALL validate that the provided `connection_id` corresponds to an existing ConnectorCatalog record.

### Requirement 4

**User Story:** As a developer, I want the `direction` field on `data_sources` to be nullable, so that data sources can be created without specifying direction upfront.

#### Acceptance Criteria

1. THE DataSource model SHALL define the `direction` column as nullable.
2. WHEN a DataSource is created without a `direction` value, THE system SHALL store NULL for the direction field.
3. THE DataSource check constraint for direction SHALL allow NULL values in addition to 'source' and 'destination'.

### Requirement 5

**User Story:** As a developer, I want the API endpoint path changed from `/api/v1/data-endpoints` to `/api/v1/data-sources`, so that the URL matches the renamed domain concept.

#### Acceptance Criteria

1. WHEN a client sends a request to `/api/v1/data-sources`, THE system SHALL route the request to the DataSources router.
2. THE DataSources router SHALL support GET (list), GET by ID, POST (create), PUT (update), and DELETE operations.
3. WHEN a client sends a request to `/api/v1/data-endpoints`, THE system SHALL return a 404 response (no backward compatibility route).

### Requirement 6

**User Story:** As a developer, I want the introspection endpoints (test, schemas, tables, metadata, full-metadata) moved from the connections router to the data_sources router, so that all data-source-related operations are consolidated.

#### Acceptance Criteria

1. THE DataSources router SHALL expose a POST `/test` endpoint that tests connectivity using raw connector configuration.
2. THE DataSources router SHALL expose a POST `/schemas` endpoint that lists database schemas using raw connector configuration.
3. THE DataSources router SHALL expose a POST `/tables` endpoint that lists tables within a schema using raw connector configuration.
4. THE DataSources router SHALL expose a POST `/metadata` endpoint that retrieves column-level metadata for a table using raw connector configuration.
5. THE DataSources router SHALL expose a POST `/full-metadata` endpoint that retrieves combined schemas, tables, and columns metadata using raw connector configuration.
6. THE DataSources router SHALL expose a POST `/full-metadata/table` endpoint that retrieves full metadata for a single table using raw connector configuration.

### Requirement 7

**User Story:** As a developer, I want the frontend `data-endpoints-store.ts` consolidated into `data-sources-store.ts` using the `/data-sources` API path, so that the frontend aligns with the renamed backend.

#### Acceptance Criteria

1. WHEN the frontend fetches data sources, THE data-sources-store SHALL call `/data-sources` instead of `/data-endpoints`.
2. WHEN the frontend creates a data source, THE data-sources-store SHALL POST to `/data-sources`.
3. WHEN the frontend updates a data source, THE data-sources-store SHALL PUT to `/data-sources/{id}`.
4. WHEN the frontend deletes a data source, THE data-sources-store SHALL DELETE `/data-sources/{id}`.
5. WHEN the refactoring is complete, THE system SHALL have no `data-endpoints-store.ts` file.

### Requirement 8

**User Story:** As a developer, I want the connection wizard to pass `owner_id` when creating data sources, so that ownership is tracked from the point of creation.

#### Acceptance Criteria

1. WHEN the connection wizard submits a new data source, THE wizard SHALL include `owner_id` in the request payload.
2. WHEN the connection wizard submits, THE wizard SHALL create a DataSource record (not a Connection record).
3. THE connectors-store SHALL remove references to the `/connections` API path.

### Requirement 9

**User Story:** As a developer, I want the connector service functions updated to work without the Connection model, so that introspection operations use connector catalog data or raw configuration directly.

#### Acceptance Criteria

1. WHEN the `test_connection` service function is called with a data source ID, THE service SHALL load the DataSource record and use its stored auth configuration.
2. WHEN the `discover_schema` service function is called with a data source ID, THE service SHALL load the DataSource record and use its stored auth configuration.
3. THE connector service module SHALL have no imports of the Connection model.
