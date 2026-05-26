# Design Document: S3 Load Node with Cloud Credentials

## Overview

This design adds an S3 Load node type to the pipeline builder and a cloud credentials management system. The S3 Load node generates Snowflake `COPY INTO` SQL from its configuration and executes it at runtime. AWS credentials are stored AES-256 encrypted in PostgreSQL, scoped to pipeline projects, and decrypted only during execution.

## Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│  Frontend (Next.js 16 + React 19)                                   │
│  ┌──────────────┐  ┌────────────────────┐  ┌────────────────────┐  │
│  │ S3LoadSidebar│  │CloudCredentialWizard│  │ Cloud Icon Toolbar │  │
│  └──────┬───────┘  └─────────┬──────────┘  └────────┬───────────┘  │
│         │                     │                       │              │
│  ┌──────▼─────────────────────▼───────────────────────▼──────────┐  │
│  │              Credential Store (Zustand)                         │  │
│  └──────────────────────────┬────────────────────────────────────┘  │
│                             │ API calls                              │
└─────────────────────────────┼───────────────────────────────────────┘
                              │
┌─────────────────────────────▼───────────────────────────────────────┐
│  Backend (Python/FastAPI)                                            │
│  ┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐  │
│  │ Credential Router│  │ Encryption Service│  │ S3Load Executor  │  │
│  └────────┬─────────┘  └────────┬─────────┘  └────────┬─────────┘  │
│           │                      │                      │            │
│  ┌────────▼──────────────────────▼──────────────────────▼────────┐  │
│  │              PostgreSQL (cloud_credentials table)               │  │
│  └────────────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────────┘
```

## Data Models

### cloud_credentials Table

| Column | Type | Constraints |
|--------|------|-------------|
| id | UUID v7 | PK, auto-generated |
| workspace_id | UUID | FK → workspaces.id, NOT NULL |
| pipeline_project_id | UUID | FK → pipeline_projects.id, NOT NULL |
| provider | TEXT | NOT NULL, default "aws" |
| credential_name | TEXT | NOT NULL |
| aws_access_key_id | TEXT | NOT NULL |
| encrypted_aws_secret_access_key | TEXT | NOT NULL |
| region | TEXT | NULLABLE |
| created_at | TIMESTAMPTZ | NOT NULL, default now() |
| updated_at | TIMESTAMPTZ | NOT NULL, default now() |
| created_by | UUID | FK → users.id, NULLABLE |
| updated_by | UUID | FK → users.id, NULLABLE |
| deleted_at | TIMESTAMPTZ | NULLABLE (soft delete) |

**Indexes:**
- `idx_cloud_credentials_project` on `pipeline_project_id` WHERE `deleted_at IS NULL`
- `idx_cloud_credentials_workspace` on `workspace_id` WHERE `deleted_at IS NULL`

### S3 Load Node Configuration (stored in pipeline draft JSON)

```typescript
interface S3LoadNodeConfig {
  stageName: string;
  s3Prefix?: string;
  pattern?: string;
  credentialId?: string;
  encryptionType?: string;
  encryptionKey?: string;
  warehouse: string;
  database: string;
  schema: string;
  targetTable: string;
  loadColumns?: string;
  fileType?: "CSV" | "JSON" | "AVRO" | "ORC" | "PARQUET" | "XML";
  compression?: string;
  recordDelimiter?: string;
  fieldDelimiter?: string;
  skipHeader?: number;
  skipBlankLines?: boolean;
  dateFormat?: string;
  timeFormat?: string;
  timestampFormat?: string;
  escape?: string;
  escapeUnenclosedField?: string;
  trimSpace?: boolean;
  fieldOptionallyEnclosed?: string;
  nullIf?: string;
  errorOnColumnCountMismatch?: boolean;
  emptyFieldAsNull?: boolean;
  replaceInvalidCharacters?: boolean;
  encodingType?: string;
  onError?: string;
  sizeLimit?: number;
  purge?: boolean;
  truncateColumns?: boolean;
  force?: boolean;
}
```

## Components and Interfaces

### 1. Database Schema — `cloud_credentials` Table

**Model:** `app/models/cloud_credentials.py`

```python
import uuid as uuid_mod
from typing import Optional

from sqlalchemy import ForeignKey, Index, Text, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, BaseModel


class CloudCredential(Base, BaseModel):
    """Encrypted AWS credential scoped to a pipeline project."""

    __tablename__ = "cloud_credentials"

    pipeline_project_id: Mapped[uuid_mod.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("pipeline_projects.id", ondelete="CASCADE"),
        nullable=False,
    )
    provider: Mapped[str] = mapped_column(Text, nullable=False, default="aws")
    credential_name: Mapped[str] = mapped_column(Text, nullable=False)
    aws_access_key_id: Mapped[str] = mapped_column(Text, nullable=False)
    encrypted_aws_secret_access_key: Mapped[str] = mapped_column(Text, nullable=False)
    region: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    __table_args__ = (
        Index(
            "idx_cloud_credentials_project",
            "pipeline_project_id",
            postgresql_where=text("deleted_at IS NULL"),
        ),
        Index(
            "idx_cloud_credentials_workspace",
            "workspace_id",
            postgresql_where=text("deleted_at IS NULL"),
        ),
    )
```

**Alembic Migration:** `backend/alembic/versions/0019_create_cloud_credentials_table.py`

The migration creates the `cloud_credentials` table with all columns from `BaseModel` (id, workspace_id, created_at, updated_at, created_by, updated_by, deleted_at) plus the credential-specific columns. It also seeds the `s3-load` node type into `node_type_definitions`.


### 2. Encryption Service

**Module:** `app/services/encryption_service.py`

```python
import base64
import os
import secrets

from cryptography.hazmat.primitives.ciphers.aead import AESGCM


class EncryptionService:
    """AES-256-GCM encryption for credential secrets."""

    def __init__(self) -> None:
        key_b64 = os.environ.get("CREDENTIAL_ENCRYPTION_KEY")
        if not key_b64:
            raise RuntimeError(
                "CREDENTIAL_ENCRYPTION_KEY environment variable is not set"
            )
        self._key = base64.b64decode(key_b64)
        if len(self._key) != 32:
            raise RuntimeError("CREDENTIAL_ENCRYPTION_KEY must be 32 bytes (base64-encoded)")

    def encrypt(self, plaintext: str) -> str:
        """Encrypt plaintext → base64(nonce + ciphertext)."""
        nonce = secrets.token_bytes(12)
        aesgcm = AESGCM(self._key)
        ciphertext = aesgcm.encrypt(nonce, plaintext.encode("utf-8"), None)
        return base64.b64encode(nonce + ciphertext).decode("ascii")

    def decrypt(self, token: str) -> str:
        """Decrypt base64(nonce + ciphertext) → plaintext."""
        raw = base64.b64decode(token)
        nonce, ciphertext = raw[:12], raw[12:]
        aesgcm = AESGCM(self._key)
        return aesgcm.decrypt(nonce, ciphertext, None).decode("utf-8")
```

**Interface:**
- `encrypt(plaintext: str) -> str` — Returns base64-encoded `nonce + ciphertext`
- `decrypt(token: str) -> str` — Returns original plaintext
- Key sourced from `CREDENTIAL_ENCRYPTION_KEY` env var (32-byte key, base64-encoded)
- Uses AES-256-GCM (authenticated encryption) with random 12-byte nonce per encryption

### 3. Credential CRUD API

**Router:** `app/routers/cloud_credentials.py`

| Method | Path | Description |
|--------|------|-------------|
| POST | `/pipeline-projects/{project_id}/credentials` | Create credential |
| GET | `/pipeline-projects/{project_id}/credentials` | List credentials |
| GET | `/pipeline-projects/{project_id}/credentials/{id}` | Get single credential |
| PUT | `/pipeline-projects/{project_id}/credentials/{id}` | Update credential |
| DELETE | `/pipeline-projects/{project_id}/credentials/{id}` | Soft-delete credential |

**Request Schema (Create/Update):**

```python
from pydantic import BaseModel, Field


class CloudCredentialCreate(BaseModel):
    credential_name: str = Field(..., min_length=1, max_length=255)
    provider: str = Field(default="aws", pattern="^aws$")
    aws_access_key_id: str = Field(..., min_length=16, max_length=128)
    aws_secret_access_key: str = Field(..., min_length=1)
    region: str | None = Field(default=None, max_length=64)


class CloudCredentialUpdate(BaseModel):
    credential_name: str | None = Field(default=None, min_length=1, max_length=255)
    aws_access_key_id: str | None = Field(default=None, min_length=16, max_length=128)
    aws_secret_access_key: str | None = Field(default=None, min_length=1)
    region: str | None = None
```

**Response Schema (never includes secret):**

```python
class CloudCredentialResponse(BaseModel):
    id: str
    pipeline_project_id: str
    provider: str
    credential_name: str
    aws_access_key_id: str
    region: str | None
    created_at: str
    updated_at: str

    class Config:
        from_attributes = True
```

**Key behaviors:**
- All endpoints scoped to workspace (via `get_workspace_context`) and project
- POST: Validates payload → encrypts secret → persists → returns metadata (no secret)
- GET (list): Returns all non-deleted credentials for the project, excluding `encrypted_aws_secret_access_key`
- PUT: Re-encrypts secret if provided, updates other fields
- DELETE: Checks if credential is referenced by any `s3-load` node in the project's pipelines; returns 409 if referenced, otherwise soft-deletes


### 4. S3 Load Node Executor

**Module:** `app/services/pipelines/node_executors/s3_load_executor.py`

```python
from typing import Any

from sqlalchemy.orm import Session

from app.models.cloud_credentials import CloudCredential
from app.services.encryption_service import EncryptionService


class S3LoadExecutor:
    """Executor for s3-load nodes — generates and runs COPY INTO SQL."""

    def __init__(
        self,
        runtime_provider: Any = None,
        runtime_config: dict[str, Any] | None = None,
        db: Session | None = None,
    ) -> None:
        self.runtime = runtime_provider
        self.runtime_config = runtime_config or {}
        self.db = db

    def execute(self, config: dict[str, Any], dry_run: bool = False) -> dict[str, Any]:
        """Execute or validate an S3 Load node.

        Args:
            config: Node configuration containing stage, target, format,
                    credential_id, and option fields.
            dry_run: If True, return generated SQL without executing.

        Returns:
            Dict with sql, status, and execution metadata.

        Raises:
            ValueError: If required config fields are missing.
            RuntimeError: If credential not found or deleted.
        """
        # Validate required fields
        target_table = config.get("targetTable")
        warehouse = config.get("warehouse")
        database = config.get("database")
        schema = config.get("schema")
        stage_name = config.get("stageName")

        if not all([target_table, warehouse, database, schema, stage_name]):
            raise ValueError(
                "S3 Load node requires targetTable, warehouse, database, schema, and stageName"
            )

        # Generate SQL from config
        sql = self._generate_copy_into_sql(config)

        if dry_run:
            return {
                "sql": sql,
                "executed": False,
                "status": "validated",
            }

        # Resolve credentials
        credential_id = config.get("credentialId")
        if not credential_id:
            raise ValueError("S3 Load node requires a credentialId for execution")

        credential = self._resolve_credential(credential_id)
        encryption_service = EncryptionService()
        secret_key = encryption_service.decrypt(
            credential.encrypted_aws_secret_access_key
        )

        # Inject credentials into SQL
        final_sql = sql.replace(
            "{{AWS_KEY_ID}}", credential.aws_access_key_id
        ).replace(
            "{{AWS_SECRET_KEY}}", secret_key
        )

        # Execute against Snowflake runtime
        result = self.runtime.execute_query(final_sql)

        return {
            "sql": sql,  # Return template (no secrets)
            "executed": True,
            "status": "completed",
            "rows_loaded": result.get("rows_loaded", 0),
            "files_processed": result.get("files_processed", 0),
        }

    def _resolve_credential(self, credential_id: str) -> CloudCredential:
        """Fetch and validate the referenced credential."""
        if not self.db:
            raise RuntimeError("Database session required for credential resolution")

        from uuid import UUID
        credential = (
            self.db.query(CloudCredential)
            .filter(
                CloudCredential.id == UUID(credential_id),
                CloudCredential.deleted_at.is_(None),
            )
            .first()
        )
        if credential is None:
            raise RuntimeError(
                f"Cloud credential '{credential_id}' not found or has been deleted"
            )
        return credential

    def _generate_copy_into_sql(self, config: dict[str, Any]) -> str:
        """Generate COPY INTO SQL from node configuration."""
        database = config["database"]
        schema = config["schema"]
        target_table = config["targetTable"]
        stage_name = config["stageName"]
        prefix = config.get("s3Prefix", "")
        load_columns = config.get("loadColumns", "")

        # Target
        target = f"{database}.{schema}.{target_table}"
        if load_columns:
            target = f"{target} ({load_columns})"

        # FROM clause
        from_path = f"@{stage_name}"
        if prefix:
            from_path = f"{from_path}/{prefix}"

        # Build SQL parts
        parts = [f"COPY INTO {target}", f"FROM '{from_path}'"]

        # Credentials
        parts.append(
            "CREDENTIALS = (AWS_KEY_ID = '{{AWS_KEY_ID}}' "
            "AWS_SECRET_KEY = '{{AWS_SECRET_KEY}}')"
        )

        # File format
        format_parts = self._build_file_format(config)
        if format_parts:
            parts.append(f"FILE_FORMAT = ({', '.join(format_parts)})")

        # Pattern
        pattern = config.get("pattern")
        if pattern:
            parts.append(f"PATTERN = '{pattern}'")

        # Optional clauses
        optional_map = {
            "onError": "ON_ERROR",
            "sizeLimit": "SIZE_LIMIT",
            "purge": "PURGE",
            "truncateColumns": "TRUNCATECOLUMNS",
            "force": "FORCE",
            "errorOnColumnCountMismatch": "ERROR_ON_COLUMN_COUNT_MISMATCH",
            "emptyFieldAsNull": "EMPTY_FIELD_AS_NULL",
            "replaceInvalidCharacters": "REPLACE_INVALID_CHARACTERS",
            "encodingType": "ENCODING_TYPE",
        }
        for config_key, sql_key in optional_map.items():
            value = config.get(config_key)
            if value is not None and value != "":
                if isinstance(value, bool):
                    parts.append(f"{sql_key} = {str(value).upper()}")
                else:
                    parts.append(f"{sql_key} = '{value}'")

        return "\n".join(parts) + ";"

    def _build_file_format(self, config: dict[str, Any]) -> list[str]:
        """Build FILE_FORMAT clause parts from config."""
        parts: list[str] = []
        format_map = {
            "fileType": ("TYPE", True),
            "compression": ("COMPRESSION", True),
            "recordDelimiter": ("RECORD_DELIMITER", True),
            "fieldDelimiter": ("FIELD_DELIMITER", True),
            "skipHeader": ("SKIP_HEADER", False),
            "skipBlankLines": ("SKIP_BLANK_LINES", False),
            "dateFormat": ("DATE_FORMAT", True),
            "timeFormat": ("TIME_FORMAT", True),
            "timestampFormat": ("TIMESTAMP_FORMAT", True),
            "escape": ("ESCAPE", True),
            "escapeUnenclosedField": ("ESCAPE_UNENCLOSED_FIELD", True),
            "trimSpace": ("TRIM_SPACE", False),
            "fieldOptionallyEnclosed": ("FIELD_OPTIONALLY_ENCLOSED_BY", True),
            "nullIf": ("NULL_IF", True),
        }
        for config_key, (sql_key, is_string) in format_map.items():
            value = config.get(config_key)
            if value is not None and value != "":
                if is_string:
                    parts.append(f"{sql_key} = '{value}'")
                else:
                    parts.append(f"{sql_key} = {value}")
        return parts
```

**Registration in executor dispatch map:**

```python
# In app/services/pipelines/execution_orchestrator.py or equivalent dispatch
NODE_EXECUTOR_MAP = {
    # ... existing executors ...
    "s3-load": S3LoadExecutor,
}
```

### 5. Template Engine Integration

**Frontend template key mapping** (in `template-engine.ts` `getTemplateKey` function):

```typescript
case "s3-load":
  return "s3_load";
```

**SQL template** (added to `sql-templates.json`):

```json
{
  "s3_load": "-- S3 Load: {{label}}\nCOPY INTO {{s3_database}}.{{s3_schema}}.{{s3_target_table}}{{s3_load_columns_clause}}\nFROM '@{{s3_stage_name}}{{s3_prefix_clause}}'\nCREDENTIALS = (AWS_KEY_ID = '{{AWS_KEY_ID}}' AWS_SECRET_KEY = '{{AWS_SECRET_KEY}}')\n{{s3_file_format_clause}}{{s3_pattern_clause}}{{s3_options_clause}}"
}
```

**Backend code_generator.py** additions:
- Add `"s3-load": "s3_load"` to the `simple_map` in `get_template_key()`
- Add S3 Load placeholder resolution in `build_placeholders()` for the `s3-load` node type


### 6. Frontend Components

#### 6.1 S3LoadSidebar

**File:** `frontend/components/pipelines/s3-load-sidebar.tsx`

A React component rendered when an `s3-load` node is selected. Organized into collapsible sections:

| Section | Fields |
|---------|--------|
| Stage | stageName, s3Prefix, pattern |
| Authentication | credentialId (dropdown from Credential Store) |
| Encryption | encryptionType, encryptionKey |
| Target | warehouse, database, schema, targetTable, loadColumns |
| Format | fileType, compression, recordDelimiter, fieldDelimiter, skipHeader, skipBlankLines, dateFormat, timeFormat, timestampFormat, escape, escapeUnenclosedField, trimSpace, fieldOptionallyEnclosed, nullIf |
| Error Handling | errorOnColumnCountMismatch, emptyFieldAsNull, replaceInvalidCharacters, encodingType, onError, sizeLimit |
| Options | purge, truncateColumns, force |

**Behavior:**
- Each field change calls `useWorkspaceStore.getState().updateNodeConfig(nodeId, { ...field })`
- Required fields (targetTable, warehouse, database, schema) show inline validation errors via Zod schema
- Authentication dropdown populated from `useCloudCredentialsStore.getState().credentials`

#### 6.2 CloudCredentialWizard

**File:** `frontend/components/pipelines/cloud-credential-wizard.tsx`

A three-step modal dialog:

1. **Select Provider** — Radio buttons (currently only "AWS" enabled)
2. **Configure Credentials** — Form fields: credentialName, awsAccessKeyId, awsSecretAccessKey (masked input), region (dropdown)
3. **Confirm & Add** — Summary display with masked secret, "Add" button

**Behavior:**
- Step 2 validates all required fields before advancing (Zod schema)
- Step 3 "Add" calls `useCloudCredentialsStore.getState().createCredential(data)`
- On API error, displays error toast and remains on current step
- On success, closes modal and credential appears in sidebar dropdown

#### 6.3 Cloud Icon Toolbar Button

**Location:** Canvas toolbar (adjacent to variable and add icons)

```tsx
<ToolbarButton
  icon="cloud"
  tooltip="Cloud Credentials"
  onClick={() => setCloudWizardOpen(true)}
/>
```

### 7. Credential Store (Zustand)

**File:** `frontend/stores/cloud-credentials-store.ts`

```typescript
import { create } from "zustand";
import { apiClient } from "@/lib/api/client";

export interface CloudCredential {
  id: string;
  pipeline_project_id: string;
  provider: string;
  credential_name: string;
  aws_access_key_id: string;
  region: string | null;
  created_at: string;
  updated_at: string;
}

export interface CloudCredentialCreate {
  credential_name: string;
  provider: string;
  aws_access_key_id: string;
  aws_secret_access_key: string;
  region?: string;
}

interface CloudCredentialsState {
  credentials: CloudCredential[];
  loading: boolean;
  error: string | null;
}

interface CloudCredentialsActions {
  fetchCredentials: (projectId: string) => Promise<void>;
  createCredential: (
    projectId: string,
    data: CloudCredentialCreate
  ) => Promise<CloudCredential | null>;
  updateCredential: (
    projectId: string,
    id: string,
    data: Partial<CloudCredentialCreate>
  ) => Promise<void>;
  deleteCredential: (projectId: string, id: string) => Promise<boolean>;
  getById: (id: string) => CloudCredential | undefined;
  reset: () => void;
}

export const useCloudCredentialsStore = create<
  CloudCredentialsState & CloudCredentialsActions
>((set, get) => ({
  credentials: [],
  loading: false,
  error: null,

  fetchCredentials: async (projectId) => {
    set({ loading: true, error: null });
    const res = await apiClient.get<CloudCredential[]>(
      `/pipeline-projects/${projectId}/credentials`
    );
    set({
      credentials: res.data ?? [],
      loading: false,
      error: res.success ? null : res.message,
    });
  },

  createCredential: async (projectId, data) => {
    set({ loading: true, error: null });
    const res = await apiClient.post<CloudCredential>(
      `/pipeline-projects/${projectId}/credentials`,
      data
    );
    if (res.success && res.data) {
      set((s) => ({
        credentials: [...s.credentials, res.data],
        loading: false,
      }));
      return res.data;
    }
    set({ error: res.message, loading: false });
    return null;
  },

  updateCredential: async (projectId, id, data) => {
    set({ loading: true, error: null });
    const res = await apiClient.put<CloudCredential>(
      `/pipeline-projects/${projectId}/credentials/${id}`,
      data
    );
    if (res.success && res.data) {
      set((s) => ({
        credentials: s.credentials.map((c) =>
          c.id === id ? { ...c, ...res.data } : c
        ),
        loading: false,
      }));
    } else {
      set({ error: res.message, loading: false });
    }
  },

  deleteCredential: async (projectId, id) => {
    set({ loading: true, error: null });
    const res = await apiClient.delete(
      `/pipeline-projects/${projectId}/credentials/${id}`
    );
    if (res.success) {
      set((s) => ({
        credentials: s.credentials.filter((c) => c.id !== id),
        loading: false,
      }));
      return true;
    }
    set({ error: res.message, loading: false });
    return false;
  },

  getById: (id) => get().credentials.find((c) => c.id === id),

  reset: () => set({ credentials: [], loading: false, error: null }),
}));
```

### 8. API Client Functions

**File:** `frontend/lib/api/cloud-credentials.ts`

The API client functions are encapsulated within the Zustand store actions (see Section 7). The store uses the existing `apiClient` singleton from `@/lib/api/client` with these endpoints:

| Function | Method | Endpoint |
|----------|--------|----------|
| fetchCredentials | GET | `/pipeline-projects/{projectId}/credentials` |
| createCredential | POST | `/pipeline-projects/{projectId}/credentials` |
| updateCredential | PUT | `/pipeline-projects/{projectId}/credentials/{id}` |
| deleteCredential | DELETE | `/pipeline-projects/{projectId}/credentials/{id}` |

### 9. Zod Validation Schemas

**File:** `frontend/lib/pipeline-workspace/schemas/s3-load-schema.ts`

```typescript
import { z } from "zod";

export const s3LoadConfigSchema = z.object({
  // Stage
  stageName: z.string().min(1, "Stage name is required"),
  s3Prefix: z.string().optional(),
  pattern: z.string().optional(),

  // Authentication
  credentialId: z.string().uuid().optional(),

  // Encryption
  encryptionType: z.string().optional(),
  encryptionKey: z.string().optional(),

  // Target (required)
  warehouse: z.string().min(1, "Warehouse is required"),
  database: z.string().min(1, "Database is required"),
  schema: z.string().min(1, "Schema is required"),
  targetTable: z.string().min(1, "Target table is required"),
  loadColumns: z.string().optional(),

  // Format
  fileType: z.enum(["CSV", "JSON", "AVRO", "ORC", "PARQUET", "XML"]).optional(),
  compression: z.string().optional(),
  recordDelimiter: z.string().optional(),
  fieldDelimiter: z.string().optional(),
  skipHeader: z.coerce.number().int().min(0).optional(),
  skipBlankLines: z.boolean().optional(),
  dateFormat: z.string().optional(),
  timeFormat: z.string().optional(),
  timestampFormat: z.string().optional(),
  escape: z.string().optional(),
  escapeUnenclosedField: z.string().optional(),
  trimSpace: z.boolean().optional(),
  fieldOptionallyEnclosed: z.string().optional(),
  nullIf: z.string().optional(),

  // Error Handling
  errorOnColumnCountMismatch: z.boolean().optional(),
  emptyFieldAsNull: z.boolean().optional(),
  replaceInvalidCharacters: z.boolean().optional(),
  encodingType: z.string().optional(),
  onError: z.enum(["CONTINUE", "SKIP_FILE", "SKIP_FILE_<num>", "ABORT_STATEMENT"]).optional(),
  sizeLimit: z.coerce.number().int().min(0).optional(),

  // Options
  purge: z.boolean().optional(),
  truncateColumns: z.boolean().optional(),
  force: z.boolean().optional(),
});

export type S3LoadConfig = z.infer<typeof s3LoadConfigSchema>;

export const cloudCredentialCreateSchema = z.object({
  credential_name: z.string().min(1, "Credential name is required").max(255),
  provider: z.literal("aws"),
  aws_access_key_id: z.string().min(16, "Access Key ID must be at least 16 characters").max(128),
  aws_secret_access_key: z.string().min(1, "Secret Access Key is required"),
  region: z.string().max(64).optional(),
});

export type CloudCredentialCreateInput = z.infer<typeof cloudCredentialCreateSchema>;
```


## Data Flow

### Credential Creation Flow

```
User fills wizard → Zod validates → POST /credentials → FastAPI validates →
EncryptionService.encrypt(secret) → INSERT cloud_credentials → Return metadata (no secret)
```

### S3 Load Execution Flow

```
Temporal triggers node → S3LoadExecutor.execute(config) →
  1. Generate COPY INTO SQL with {{AWS_KEY_ID}}/{{AWS_SECRET_KEY}} placeholders
  2. Fetch CloudCredential by credential_id
  3. EncryptionService.decrypt(encrypted_secret)
  4. Replace placeholders with real credentials
  5. Execute final SQL via runtime_provider.execute_query()
  6. Return metadata (rows_loaded, files_processed)
```

### Dry Run Flow

```
S3LoadExecutor.execute(config, dry_run=True) →
  1. Validate required config fields
  2. Generate COPY INTO SQL with placeholders (no credential resolution)
  3. Return { sql, executed: false, status: "validated" }
```

## Error Handling

| Scenario | Behavior |
|----------|----------|
| Missing required config fields | `ValueError` with descriptive message |
| Credential not found / deleted | `RuntimeError` with credential ID in message |
| Encryption key env var missing | `RuntimeError` at service initialization |
| Snowflake execution failure | Exception propagated with Snowflake error details |
| Credential deletion while referenced | 409 Conflict response from API |
| Invalid Zod validation (frontend) | Inline field errors displayed in sidebar/wizard |

## Security Considerations

1. **Secret never in responses:** `encrypted_aws_secret_access_key` is excluded from all API response schemas via Pydantic model (field not present in `CloudCredentialResponse`)
2. **Secret never in frontend state:** The Zustand store type `CloudCredential` does not include a secret field; the API never returns it
3. **Encryption at rest:** AES-256-GCM with random nonce per encryption operation
4. **Key management:** Encryption key stored as environment variable, injected via Docker env config
5. **Decryption scope:** Secret decrypted only in `S3LoadExecutor.execute()` during active pipeline execution, never cached
6. **Workspace isolation:** All credential queries include workspace_id filter from auth context

## NodeType Union Extension

Add `"s3-load"` to the `NodeType` union in `frontend/lib/pipeline-workspace/types.ts`:

```typescript
export type NodeType =
  | "source"
  // ... existing types ...
  | "table-update"
  | "s3-load";  // New
```

## Node Configuration Interface Extension

Add S3 Load fields to `NodeConfig` in `types.ts`:

```typescript
export interface NodeConfig {
  // ... existing fields ...

  // S3 Load
  stageName?: string;
  s3Prefix?: string;
  credentialId?: string;
  encryptionType?: string;
  encryptionKey?: string;
  warehouse?: string;
  targetTable?: string;
  loadColumns?: string;
  fileType?: string;
  compression?: string;
  recordDelimiter?: string;
  fieldDelimiter?: string;
  skipHeader?: number;
  skipBlankLines?: boolean;
  dateFormat?: string;
  timeFormat?: string;
  timestampFormat?: string;
  escape?: string;
  escapeUnenclosedField?: string;
  trimSpace?: boolean;
  fieldOptionallyEnclosed?: string;
  nullIf?: string;
  errorOnColumnCountMismatch?: boolean;
  emptyFieldAsNull?: boolean;
  replaceInvalidCharacters?: boolean;
  encodingType?: string;
  onError?: string;
  sizeLimit?: number;
  purge?: boolean;
  truncateColumns?: boolean;
  force?: boolean;
  pattern?: string;
}
```

## Connection Validation

In `connection-validation.ts`, the `s3-load` node type follows the same rules as `import` nodes:
- Accepts incoming connections from any node type (input-output mode)
- Allows outgoing connections to downstream nodes

## Testing Strategy

### Property-Based Tests (Python — pytest + Hypothesis)
- **Encryption round-trip**: Generate arbitrary strings, verify encrypt→decrypt identity
- **SQL generation**: Generate random valid configs, verify structural correctness of output SQL
- **Optional clause inclusion**: Generate configs with random subsets of optional fields, verify presence/absence in SQL
- **Required field validation**: Generate configs with random missing required fields, verify Zod/executor rejects them

### Property-Based Tests (TypeScript — fast-check)
- **Zod schema validation**: Generate random invalid configs, verify schema rejects them
- **Frontend credential store**: Verify store never contains secret fields regardless of operations

### Unit Tests (Example-Based)
- Credential CRUD API: Create, list, update, delete with specific payloads
- Deletion protection: Attempt delete of referenced credential → 409
- Workspace isolation: Attempt cross-workspace access → 404
- Executor dry run: Specific config → expected SQL output
- Executor missing credential: Specific invalid ID → RuntimeError

### Integration Tests
- Full credential lifecycle: Create → use in node → execute → verify Snowflake receives correct SQL
- Alembic migration: Run migration up/down in test database
- Docker compatibility: Verify env var injection and service startup

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Encryption Round-Trip

*For any* valid AWS secret access key string, encrypting it with the EncryptionService and then decrypting the result SHALL produce the original string.

**Validates: Requirements 3.1, 3.4, 4.3**

### Property 2: Secret Key Exclusion from API Responses

*For any* Cloud_Credential stored in the database, all API responses (create, list, get, update) SHALL never include the `encrypted_aws_secret_access_key` field or the plaintext secret value.

**Validates: Requirements 4.1, 4.2, 4.7**

### Property 3: COPY INTO SQL Structure Correctness

*For any* valid S3 Load node configuration with all required fields (database, schema, targetTable, stageName, warehouse), the generated SQL SHALL contain a `COPY INTO {database}.{schema}.{targetTable}` target clause and a `FROM '@{stageName}'` source clause.

**Validates: Requirements 7.1, 7.2, 7.3**

### Property 4: Optional Clause Conditional Inclusion

*For any* S3 Load node configuration, each optional field (pattern, onError, sizeLimit, purge, truncateColumns, force, errorOnColumnCountMismatch, emptyFieldAsNull, replaceInvalidCharacters, encodingType) SHALL appear in the generated SQL if and only if its corresponding config value is non-empty/non-null.

**Validates: Requirements 7.5, 7.7, 7.8**

### Property 5: FILE_FORMAT Clause Construction

*For any* combination of format fields (fileType, compression, recordDelimiter, fieldDelimiter, skipHeader, etc.), the generated SQL SHALL include a FILE_FORMAT clause containing exactly the configured format options with correct Snowflake syntax.

**Validates: Requirements 7.4**

### Property 6: Credential Reference Deletion Protection

*For any* Cloud_Credential that is referenced by at least one S3_Load_Node configuration in the project's pipelines, a DELETE request SHALL return a 409 Conflict status and the credential SHALL remain in the database.

**Validates: Requirements 4.6**

### Property 7: Workspace Scoping Isolation

*For any* API request to the credential endpoints, credentials belonging to a different workspace_id or pipeline_project_id SHALL never be returned or modified.

**Validates: Requirements 4.5**

### Property 8: Soft Delete Semantics

*For any* Cloud_Credential that is successfully deleted, the record SHALL have a non-null `deleted_at` timestamp and SHALL no longer appear in subsequent list queries.

**Validates: Requirements 4.4**

### Property 9: Missing Credential Execution Failure

*For any* S3 Load node execution where the referenced credential_id does not exist or has been soft-deleted, the executor SHALL raise a RuntimeError with a descriptive message containing the credential ID.

**Validates: Requirements 8.6**

### Property 10: Dry Run Returns SQL Without Execution

*For any* valid S3 Load node configuration in dry_run mode, the executor SHALL return the generated SQL template (with credential placeholders unresolved) and SHALL NOT call the runtime provider's execute method.

**Validates: Requirements 8.7**

### Property 11: Required Field Validation

*For any* S3 Load node configuration where one or more required fields (targetTable, warehouse, database, schema) are empty or missing, the Zod validation schema SHALL produce validation errors identifying the missing fields.

**Validates: Requirements 2.10**

### Property 12: Frontend Credential Store Never Contains Secrets

*For any* credential object stored in the `useCloudCredentialsStore` state, the object SHALL NOT contain an `aws_secret_access_key` or `encrypted_aws_secret_access_key` field.

**Validates: Requirements 9.5**

