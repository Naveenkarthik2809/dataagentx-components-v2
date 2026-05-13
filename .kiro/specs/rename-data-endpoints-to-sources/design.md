# Design Document: Rename Data Endpoints to Data Sources

## Overview

This refactoring consolidates the data layer by:
1. Renaming `DataEndpoint` → `DataSource` (model, table, schemas, router, API path)
2. Removing the redundant `Connection` model/table/router entirely
3. Re-pointing the `connection_id` FK from `connections.id` to `connector_catalog.id`
4. Making `direction` nullable
5. Moving introspection endpoints to the data_sources router
6. Updating frontend stores to use `/data-sources` API path

## Architecture

The refactoring is purely structural — no new features are added. The data flow remains:

```
Frontend (connection-wizard) → POST /api/v1/data-sources → DataSource model → DB (data_sources table)
Frontend (introspection)     → POST /api/v1/data-sources/test|schemas|tables|metadata → Connector Factory → External DB
```

### Component Changes

| Component | Before | After |
|-----------|--------|-------|
| Model | `DataEndpoint` | `DataSource` |
| Table | `data_endpoints` | `data_sources` |
| Schemas | `DataEndpointCreate/Update/Response` | `DataSourceCreate/Update/Response` |
| Router file | `routers/data_endpoints.py` | `routers/data_sources.py` |
| API path | `/api/v1/data-endpoints` | `/api/v1/data-sources` |
| FK target | `connections.id` | `connector_catalog.id` |
| Connection model | exists | removed |
| Connection router | exists | removed |
| Frontend store | `data-endpoints-store.ts` | removed (consolidated into `data-sources-store.ts`) |

## Data Model Changes

### DataSource Model (formerly DataEndpoint)

```python
class DataSource(Base, BaseModel):
    """Unified data source/destination linked to a connector catalog entry."""

    __tablename__ = "data_sources"

    connection_id: Mapped[Optional[uuid_mod.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("connector_catalog.id", ondelete="SET NULL"),
        nullable=True,
    )
    project_id: Mapped[Optional[uuid_mod.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("projects.id", ondelete="SET NULL"),
        nullable=True,
    )
    name: Mapped[str] = mapped_column(Text, nullable=False)
    direction: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    type: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(Text, nullable=False)
    sync_mode: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    owner_id: Mapped[uuid_mod.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=False,
    )
    last_sync_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    record_count: Mapped[Optional[int]] = mapped_column(BigInteger, default=0)
    sync_config: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    write_config: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    objects: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    auth_config: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))

    __table_args__ = (
        CheckConstraint(
            "direction IS NULL OR direction IN ('source', 'destination')",
            name="ck_data_sources_direction",
        ),
        CheckConstraint(
            "status IN ('healthy', 'syncing', 'failed', 'paused', 'active', 'inactive', 'error')",
            name="ck_data_sources_status",
        ),
        CheckConstraint(
            "sync_mode IS NULL OR sync_mode IN ('full_refresh', 'incremental', 'cdc')",
            name="ck_data_sources_sync_mode",
        ),
        Index("idx_data_sources_workspace", "workspace_id", postgresql_where=text("deleted_at IS NULL")),
        Index("idx_data_sources_connection", "connection_id", postgresql_where=text("deleted_at IS NULL")),
        Index("idx_data_sources_project", "project_id", postgresql_where=text("deleted_at IS NULL")),
        Index("idx_data_sources_direction", "workspace_id", "direction", postgresql_where=text("deleted_at IS NULL")),
    )
```

Key changes:
- `__tablename__` → `"data_sources"`
- `connection_id` FK → `connector_catalog.id` with `ondelete="SET NULL"`, nullable
- `direction` → nullable, constraint allows NULL
- `auth_config` added (moved from Connection, stores encrypted credentials per data source)
- All constraint/index names use `data_sources` prefix

### Removed: Connection Model

The entire `Connection` class is deleted. Its fields that are still needed are either:
- Already on `ConnectorCatalog` (connector_type, slug, icon, category, version, capabilities)
- Moved to `DataSource` (auth_config, auth_method stored in sync_config or a new field)

## Schema Changes

### DataSource Schemas

```python
class DataSourceCreate(SchemaBase):
    connection_id: Optional[uuid.UUID] = None  # references connector_catalog.id
    project_id: Optional[uuid.UUID] = None
    name: str
    direction: Optional[str] = None  # nullable
    type: Optional[str] = None
    status: str = "healthy"
    sync_mode: Optional[str] = None
    owner_id: uuid.UUID
    sync_config: dict[str, Any] = {}
    write_config: dict[str, Any] = {}
    objects: list[DataObject] = []
    auth_config: dict[str, Any] = {}


class DataSourceUpdate(SchemaBase):
    connection_id: Optional[uuid.UUID] = None
    project_id: Optional[uuid.UUID] = None
    name: Optional[str] = None
    direction: Optional[str] = None
    type: Optional[str] = None
    status: Optional[str] = None
    sync_mode: Optional[str] = None
    owner_id: Optional[uuid.UUID] = None
    last_sync_at: Optional[datetime] = None
    record_count: Optional[int] = None
    sync_config: Optional[dict[str, Any]] = None
    write_config: Optional[dict[str, Any]] = None
    objects: Optional[list[DataObject]] = None
    auth_config: Optional[dict[str, Any]] = None


class DataSourceResponse(SchemaBase):
    id: uuid.UUID
    workspace_id: uuid.UUID
    connection_id: Optional[uuid.UUID] = None
    project_id: Optional[uuid.UUID] = None
    name: str
    direction: Optional[str] = None
    type: Optional[str] = None
    status: str
    sync_mode: Optional[str] = None
    owner_id: uuid.UUID
    last_sync_at: Optional[datetime] = None
    record_count: Optional[int] = None
    sync_config: dict[str, Any]
    write_config: dict[str, Any]
    objects: list[DataObject]
    auth_config: dict[str, Any]
    created_at: datetime
    updated_at: datetime
    created_by: Optional[uuid.UUID] = None
    updated_by: Optional[uuid.UUID] = None
    deleted_at: Optional[datetime] = None
```

## Router Design

### data_sources.py Router

The new router at `/api/v1/data-sources` combines:
- CRUD from the old `data_endpoints.py`
- Introspection endpoints from the old `connections.py`

```python
router = APIRouter(dependencies=[Depends(get_current_user)])
service = GenericCRUDService(DataSource)

# CRUD endpoints
# GET    /                → list_data_sources (with ?direction= filter)
# GET    /{id}            → get_data_source
# POST   /                → create_data_source
# PUT    /{id}            → update_data_source
# DELETE /{id}            → delete_data_source

# Custom actions
# POST   /{id}/sync       → sync_data_source
# GET    /{id}/objects    → get_data_source_objects

# Introspection (raw config, no DB record needed)
# POST   /test            → test_connection_raw
# POST   /schemas         → list_schemas
# POST   /tables          → list_tables
# POST   /metadata        → get_table_metadata
# POST   /full-metadata   → get_full_metadata
# POST   /full-metadata/table → get_full_metadata_table

# DB-backed introspection
# POST   /{id}/test       → test_data_source (uses stored auth_config)
# GET    /{id}/discover-schema → discover_schema
```

### main.py Registry Update

```python
ROUTER_REGISTRY = [
    # ... other routers ...
    # REMOVED: {"router": connections.router, "prefix": "/api/v1/connections", ...}
    # REMOVED: {"router": data_endpoints.router, "prefix": "/api/v1/data-endpoints", ...}
    {"router": data_sources.router, "prefix": "/api/v1/data-sources", "tags": ["Data Sources"]},
    # ... other routers ...
]
```

## Service Layer Changes

### connectors/service.py

The `test_connection` and `discover_schema` functions change from querying `Connection` to querying `DataSource`:

```python
from app.models.data import DataSource

def test_connection(db: Session, data_source_id: uuid.UUID, workspace_id: uuid.UUID) -> dict[str, Any]:
    data_source = (
        db.query(DataSource)
        .filter(
            DataSource.id == data_source_id,
            DataSource.workspace_id == workspace_id,
            DataSource.deleted_at.is_(None),
        )
        .first()
    )
    if data_source is None:
        raise HTTPException(status_code=404, detail="Resource not found")

    # Use connector_catalog slug to build connector, use data_source.auth_config
    connector = build_connector(data_source.connector_type_from_catalog)
    result = connector.test_connection(data_source.auth_config)
    ...
```

Note: Since `DataSource.connection_id` now points to `connector_catalog.id`, the service will need to join or lookup the catalog entry to get the `connector_type`/`slug`. Alternatively, the introspection endpoints that take raw config already receive `connector_type` in the request body, so no DB lookup is needed for those.

## Frontend Changes

### data-sources-store.ts

Update all API paths from `/data-endpoints` to `/data-sources`:

```typescript
fetch: async (params) => {
  const res = await apiClient.get<Source[]>("/data-sources", {
    direction: "source",
    ...params,
  });
},

create: async (item) => {
  const res = await apiClient.post<Source>("/data-sources", item);
},

update: async (id, item) => {
  const res = await apiClient.put<Source>(`/data-sources/${id}`, item);
},

remove: async (id) => {
  const res = await apiClient.delete(`/data-sources/${id}`);
},
```

### connection-wizard-store.ts

The submit function should:
1. Include `owner_id` in the payload
2. Post to `/data-sources` (via the data-sources-store)
3. Not reference any connections API

### connectors-store.ts

Remove the `create`, `update`, and `remove` methods that call `/connections` — the connectors store should be read-only (fetching from `/connectors` catalog only).

### data-endpoints-store.ts

Delete this file entirely. All consumers should use `data-sources-store.ts`.

## Error Handling

- If `connection_id` references a non-existent `connector_catalog` entry, the database FK constraint returns a 400/422 error.
- If `direction` is provided but not one of `'source'` or `'destination'`, the check constraint returns a 400/422 error.
- Introspection endpoints return structured error responses via `error_response()` when connector operations fail.

## Migration Strategy

A database migration (Alembic) is needed to:
1. Rename table `data_endpoints` → `data_sources`
2. Add `auth_config JSONB DEFAULT '{}'` column to `data_sources`
3. Drop FK constraint on `connection_id` referencing `connections.id`
4. Add FK constraint on `connection_id` referencing `connector_catalog.id`
5. Make `direction` nullable, update check constraint
6. Rename all indexes and constraints
7. Drop the `connections` table

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: DataSource column completeness

*For any* column name in the set {connection_id, project_id, name, direction, type, status, sync_mode, owner_id, last_sync_at, record_count, sync_config, write_config, objects, auth_config}, the DataSource model SHALL have that column defined.

**Validates: Requirements 1.2**

### Property 2: Constraint and index naming convention

*For any* constraint or index defined on the DataSource model, its name SHALL contain the substring "data_sources".

**Validates: Requirements 1.4**

### Property 3: Direction field accepts valid values only

*For any* value provided for the `direction` field, the DataSource model SHALL accept it if and only if the value is NULL, 'source', or 'destination'.

**Validates: Requirements 4.1, 4.2, 4.3**

### Property 4: DataSources router exposes all required HTTP methods

*For any* HTTP method in {GET, POST, PUT, DELETE}, the DataSources router SHALL have at least one route registered for that method.

**Validates: Requirements 5.2**

### Property 5: Invalid connection_id rejected on creation

*For any* UUID that does not correspond to an existing ConnectorCatalog record, attempting to create a DataSource with that connection_id SHALL result in a database integrity error.

**Validates: Requirements 3.3**
