# Implementation Plan: Rename Data Endpoints to Data Sources

## Overview

This plan refactors the data layer in a bottom-up order: model → schemas → service → router → main.py registration → frontend stores. Each step builds on the previous one so there is no orphaned code at any point.

## Tasks

- [x] 1. Rename DataEndpoint model to DataSource and update table/constraints
  - [x] 1.1 Rename the `DataEndpoint` class to `DataSource` in `backend/app/models/data.py`
    - Change `__tablename__` from `"data_endpoints"` to `"data_sources"`
    - Change `connection_id` FK from `ForeignKey("connections.id", ondelete="CASCADE")` to `ForeignKey("connector_catalog.id", ondelete="SET NULL")` and make it `nullable=True`
    - Change `direction` from `nullable=False` to `nullable=True`
    - Update the direction CheckConstraint to `"direction IS NULL OR direction IN ('source', 'destination')"` with name `"ck_data_sources_direction"`
    - Rename all other CheckConstraints and Indexes to use `data_sources` prefix
    - Add `auth_config: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))`
    - Update the class docstring
    - _Requirements: 1.1, 1.2, 1.4, 3.1, 3.2, 4.1, 4.3_

  - [ ]* 1.2 Write property test for DataSource column completeness
    - **Property 1: DataSource column completeness**
    - **Validates: Requirements 1.2**

  - [ ]* 1.3 Write property test for constraint/index naming convention
    - **Property 2: Constraint and index naming convention**
    - **Validates: Requirements 1.4**

- [x] 2. Remove the Connection model
  - [x] 2.1 Delete the `Connection` class from `backend/app/models/data.py`
    - Remove the entire Connection class definition
    - Remove it from any `__all__` exports if present
    - _Requirements: 2.1_

- [x] 3. Update Pydantic schemas
  - [x] 3.1 Rename DataEndpoint schemas to DataSource schemas in `backend/app/schemas/data.py`
    - Rename `DataEndpointCreate` → `DataSourceCreate`, make `connection_id` Optional, make `direction` Optional, add `auth_config` field
    - Rename `DataEndpointUpdate` → `DataSourceUpdate`, add `auth_config` field
    - Rename `DataEndpointResponse` → `DataSourceResponse`, make `connection_id` and `direction` Optional, add `auth_config` field
    - _Requirements: 1.3, 3.2, 4.2_

  - [x] 3.2 Remove Connection schemas from `backend/app/schemas/data.py`
    - Delete `ConnectionCreate`, `ConnectionUpdate`, `ConnectionResponse` classes
    - _Requirements: 2.2_

- [x] 4. Update the connector service layer
  - [x] 4.1 Update `backend/app/services/connectors/service.py` to use DataSource instead of Connection
    - Change `from app.models.data import Connection` to `from app.models.data import DataSource`
    - Update `test_connection` to query `DataSource` model instead of `Connection`
    - Update `discover_schema` to query `DataSource` model instead of `Connection`
    - Use `data_source.auth_config` for connector operations
    - Look up connector_type via a join to `connector_catalog` or store it on the data source
    - _Requirements: 9.1, 9.2, 9.3_

- [x] 5. Create the new data_sources router
  - [x] 5.1 Create `backend/app/routers/data_sources.py` with CRUD + introspection endpoints
    - Copy CRUD endpoints from `data_endpoints.py`, update to use `DataSource` model and `DataSourceCreate/Update/Response` schemas
    - Copy introspection endpoints (test, schemas, tables, metadata, full-metadata, full-metadata/table) from `connections.py`
    - Copy DB-backed introspection endpoints (`/{id}/test`, `/{id}/discover-schema`) from `connections.py`
    - Keep the `/{id}/sync` and `/{id}/objects` custom actions
    - Update all function names to use `data_source` naming
    - _Requirements: 5.1, 5.2, 6.1, 6.2, 6.3, 6.4, 6.5, 6.6_

  - [ ]* 5.2 Write property test for DataSources router HTTP methods
    - **Property 4: DataSources router exposes all required HTTP methods**
    - **Validates: Requirements 5.2**

- [x] 6. Update main.py router registry
  - [x] 6.1 Update `backend/app/main.py` to register the new data_sources router and remove old routers
    - Remove `from app.routers import connections` import
    - Remove `from app.routers import data_endpoints` import
    - Add `from app.routers import data_sources` import
    - Remove the connections entry from ROUTER_REGISTRY
    - Replace the data_endpoints entry with `{"router": data_sources.router, "prefix": "/api/v1/data-sources", "tags": ["Data Sources"]}`
    - _Requirements: 2.3, 5.1, 5.3_

- [x] 7. Delete old router files
  - [x] 7.1 Delete `backend/app/routers/connections.py`
    - _Requirements: 2.3_

  - [x] 7.2 Delete `backend/app/routers/data_endpoints.py`
    - _Requirements: 5.3_

- [x] 8. Checkpoint - Ensure backend is consistent
  - Ensure all tests pass, ask the user if questions arise.
  - Verify no remaining imports of Connection model or data_endpoints router
  - Verify the app starts without errors

- [x] 9. Update frontend data-sources-store.ts
  - [x] 9.1 Update API paths in `frontend/stores/data-sources-store.ts`
    - Change all `/data-endpoints` references to `/data-sources`
    - Update `fetch` to call `/data-sources` with `direction: "source"` param
    - Update `create` to POST to `/data-sources`
    - Update `update` to PUT to `/data-sources/{id}`
    - Update `remove` to DELETE `/data-sources/{id}`
    - _Requirements: 7.1, 7.2, 7.3, 7.4_

- [x] 10. Delete data-endpoints-store.ts
  - [x] 10.1 Delete `frontend/stores/data-endpoints-store.ts`
    - Remove the file entirely
    - Search for any imports of `useDataEndpointsStore` and replace with `useDataSourcesStore`
    - _Requirements: 7.5_

- [x] 11. Update connection-wizard-store.ts
  - [x] 11.1 Update the wizard submit to include `owner_id` and use data-sources API
    - In the `submit` function, add `owner_id` to the record payload (from current user context)
    - Ensure the wizard creates a DataSource record structure matching `DataSourceCreate` schema
    - Verify the wizard calls `useDataSourcesStore.create()` which posts to `/data-sources`
    - _Requirements: 8.1, 8.2_

- [x] 12. Update connectors-store.ts
  - [x] 12.1 Remove `/connections` API references from `frontend/stores/connectors-store.ts`
    - Remove or update the `create` method that posts to `/connections`
    - Remove or update the `update` method that puts to `/connections/{id}`
    - Remove or update the `remove` method that deletes `/connections/{id}`
    - The connectors store should be read-only (only fetches from `/connectors`)
    - _Requirements: 8.3_

- [x] 13. Final checkpoint - Full verification
  - Ensure all tests pass, ask the user if questions arise.
  - Verify no remaining references to `/data-endpoints` or `/connections` in frontend code
  - Verify no remaining references to `Connection` model or `DataEndpoint` in backend code

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- The database migration (Alembic) for renaming the table and updating constraints should be created separately — this task list covers code changes only
- The `connectors` router at `/api/v1/connectors` remains unchanged (read-only catalog)
- Property tests validate structural correctness of the refactored models and router
