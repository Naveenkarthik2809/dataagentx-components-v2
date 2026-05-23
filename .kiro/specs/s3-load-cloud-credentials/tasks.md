# Implementation Plan: S3 Load Node with Cloud Credentials

## Overview

This plan implements the S3 Load node type and cloud credentials management system. Work is organized into backend infrastructure (database, encryption, API, executor), frontend components (types, store, sidebar, wizard, toolbar), and template engine integration. Property-based tests validate correctness properties from the design.

## Tasks

- [x] 1. Database and encryption infrastructure
  - [x] 1.1 Create Alembic migration for cloud_credentials table
    - Create `backend/alembic/versions/0019_create_cloud_credentials_table.py`
    - Define all columns: id, workspace_id, pipeline_project_id, provider, credential_name, aws_access_key_id, encrypted_aws_secret_access_key, region, created_at, updated_at, created_by, updated_by, deleted_at
    - Add partial indexes: `idx_cloud_credentials_project` and `idx_cloud_credentials_workspace` with `WHERE deleted_at IS NULL`
    - Seed `s3-load` into `node_type_definitions` table
    - _Requirements: 3.5, 3.6, 10.2_

  - [x] 1.2 Create CloudCredential SQLAlchemy model
    - Create `backend/app/models/cloud_credentials.py`
    - Extend `Base` and `BaseModel` with credential-specific columns
    - Define table args with partial indexes
    - Register model in `__init__.py` imports
    - _Requirements: 3.5_

  - [x] 1.3 Implement EncryptionService
    - Create `backend/app/services/encryption_service.py`
    - Implement AES-256-GCM encryption with random 12-byte nonce
    - Read key from `CREDENTIAL_ENCRYPTION_KEY` env var (base64-encoded 32-byte key)
    - Implement `encrypt(plaintext) -> base64(nonce + ciphertext)` and `decrypt(token) -> plaintext`
    - Raise `RuntimeError` if env var missing or key not 32 bytes
    - _Requirements: 3.1, 3.2, 10.1_

  - [ ]* 1.4 Write property test for encryption round-trip
    - **Property 1: Encryption Round-Trip**
    - Use Hypothesis to generate arbitrary strings, verify `decrypt(encrypt(s)) == s`
    - **Validates: Requirements 3.1, 3.4**

- [x] 2. Cloud Credential CRUD API
  - [x] 2.1 Implement Credential CRUD router
    - Create `backend/app/routers/cloud_credentials.py`
    - Implement POST `/pipeline-projects/{project_id}/credentials` — validate, encrypt secret, persist, return metadata
    - Implement GET `/pipeline-projects/{project_id}/credentials` — list non-deleted credentials without secret
    - Implement GET `/pipeline-projects/{project_id}/credentials/{id}` — single credential without secret
    - Implement PUT `/pipeline-projects/{project_id}/credentials/{id}` — re-encrypt secret if provided, update fields
    - Implement DELETE `/pipeline-projects/{project_id}/credentials/{id}` — check references, soft-delete or 409
    - Define Pydantic schemas: `CloudCredentialCreate`, `CloudCredentialUpdate`, `CloudCredentialResponse`
    - Scope all operations to workspace via `get_workspace_context`
    - Register router in FastAPI app
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7_

  - [ ]* 2.2 Write property test for secret key exclusion from API responses
    - **Property 2: Secret Key Exclusion from API Responses**
    - Use Hypothesis to generate credential payloads, verify no response contains `encrypted_aws_secret_access_key` or plaintext secret
    - **Validates: Requirements 4.1, 4.2, 4.7**

  - [ ]* 2.3 Write property test for credential deletion protection
    - **Property 6: Credential Reference Deletion Protection**
    - Generate credentials referenced by s3-load nodes, verify DELETE returns 409 and credential persists
    - **Validates: Requirements 4.6**

  - [ ]* 2.4 Write property test for workspace scoping isolation
    - **Property 7: Workspace Scoping Isolation**
    - Generate credentials across different workspaces/projects, verify cross-scope access is prevented
    - **Validates: Requirements 4.5**

  - [ ]* 2.5 Write property test for soft delete semantics
    - **Property 8: Soft Delete Semantics**
    - Delete credentials and verify `deleted_at` is set and record excluded from list queries
    - **Validates: Requirements 4.4**

- [x] 3. Checkpoint - Backend infrastructure
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. S3 Load Node Executor
  - [x] 4.1 Implement S3LoadExecutor
    - Create `backend/app/services/pipelines/node_executors/s3_load_executor.py`
    - Implement `execute(config, dry_run)` method with required field validation
    - Implement `_generate_copy_into_sql(config)` for full COPY INTO SQL generation
    - Implement `_build_file_format(config)` for FILE_FORMAT clause construction
    - Implement `_resolve_credential(credential_id)` for credential lookup and validation
    - Integrate EncryptionService for credential decryption at execution time
    - Inject decrypted credentials into SQL placeholders
    - Execute final SQL via runtime provider
    - Return execution metadata (rows_loaded, files_processed)
    - Register `"s3-load": S3LoadExecutor` in the node executor dispatch map
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8_

  - [ ]* 4.2 Write property test for COPY INTO SQL structure correctness
    - **Property 3: COPY INTO SQL Structure Correctness**
    - Use Hypothesis to generate valid configs, verify SQL contains `COPY INTO {db}.{schema}.{table}` and `FROM '@{stage}'`
    - **Validates: Requirements 7.1, 7.2, 7.3**

  - [ ]* 4.3 Write property test for optional clause conditional inclusion
    - **Property 4: Optional Clause Conditional Inclusion**
    - Generate configs with random subsets of optional fields, verify each appears in SQL iff non-empty/non-null
    - **Validates: Requirements 7.5, 7.7, 7.8**

  - [ ]* 4.4 Write property test for FILE_FORMAT clause construction
    - **Property 5: FILE_FORMAT Clause Construction**
    - Generate random combinations of format fields, verify FILE_FORMAT clause contains exactly configured options
    - **Validates: Requirements 7.4**

  - [ ]* 4.5 Write property test for missing credential execution failure
    - **Property 9: Missing Credential Execution Failure**
    - Generate non-existent or soft-deleted credential IDs, verify RuntimeError raised with credential ID in message
    - **Validates: Requirements 8.6**

  - [ ]* 4.6 Write property test for dry run behavior
    - **Property 10: Dry Run Returns SQL Without Execution**
    - Generate valid configs in dry_run mode, verify SQL returned with placeholders and no runtime execution
    - **Validates: Requirements 8.7**

- [x] 5. Template engine integration
  - [x] 5.1 Add s3_load template to SQL templates and code generator
    - Add `"s3_load"` template entry to `backend/seed_data/code-templates/sql-templates.json`
    - Add `"s3_load"` template entry to `frontend/lib/pipeline-workspace/code-templates/sql-templates.json`
    - Add `"s3-load": "s3_load"` mapping in `backend/app/services/pipelines/code_generator.py` `get_template_key()`
    - Add S3 Load placeholder resolution in `build_placeholders()` for the `s3-load` node type
    - Add `case "s3-load": return "s3_load"` in `frontend/lib/pipeline-workspace/code-templates/template-engine.ts` `getTemplateKey()`
    - _Requirements: 1.5, 7.1_

- [x] 6. Checkpoint - Backend complete
  - Ensure all tests pass, ask the user if questions arise.

- [x] 7. Frontend types and validation schemas
  - [x] 7.1 Extend NodeType union and NodeConfig interface
    - Add `"s3-load"` to the `NodeType` union in `frontend/lib/pipeline-workspace/types.ts`
    - Add all S3 Load config fields to `NodeConfig` interface (stageName, s3Prefix, credentialId, encryptionType, encryptionKey, warehouse, targetTable, loadColumns, fileType, compression, recordDelimiter, fieldDelimiter, skipHeader, skipBlankLines, dateFormat, timeFormat, timestampFormat, escape, escapeUnenclosedField, trimSpace, fieldOptionallyEnclosed, nullIf, errorOnColumnCountMismatch, emptyFieldAsNull, replaceInvalidCharacters, encodingType, onError, sizeLimit, purge, truncateColumns, force, pattern)
    - Add `s3-load` to connection validation rules (same as import nodes)
    - _Requirements: 1.1, 1.4, 2.9_

  - [x] 7.2 Create Zod validation schemas
    - Create `frontend/lib/pipeline-workspace/schemas/s3-load-schema.ts`
    - Implement `s3LoadConfigSchema` with required fields (stageName, warehouse, database, schema, targetTable) and optional fields
    - Implement `cloudCredentialCreateSchema` with credential validation rules
    - Export inferred types `S3LoadConfig` and `CloudCredentialCreateInput`
    - _Requirements: 2.10, 5.4_

  - [ ]* 7.3 Write property test for required field validation (Zod)
    - **Property 11: Required Field Validation**
    - Use fast-check to generate configs with missing required fields, verify Zod produces validation errors
    - **Validates: Requirements 2.10**

- [x] 8. Frontend credential store
  - [x] 8.1 Implement Zustand cloud credentials store
    - Create `frontend/stores/cloud-credentials-store.ts`
    - Implement state: credentials array, loading, error
    - Implement actions: fetchCredentials, createCredential, updateCredential, deleteCredential, getById, reset
    - Use existing `apiClient` for API calls to credential endpoints
    - Ensure store type never includes secret key fields
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5_

  - [ ]* 8.2 Write property test for credential store never containing secrets
    - **Property 12: Frontend Credential Store Never Contains Secrets**
    - Use fast-check to generate credential objects, verify store state never contains `aws_secret_access_key` or `encrypted_aws_secret_access_key`
    - **Validates: Requirements 9.5**

- [x] 9. Frontend S3 Load Sidebar
  - [x] 9.1 Implement S3LoadSidebar component
    - Create `frontend/components/pipelines/s3-load-sidebar.tsx`
    - Implement collapsible sections: Stage, Authentication, Encryption, Target, Format, Error Handling, Options
    - Wire credential dropdown from `useCloudCredentialsStore` for Authentication section
    - Integrate Zod validation for required fields with inline error display
    - Update node config in workspace store on field changes
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 2.10_

  - [x] 9.2 Register S3LoadSidebar in pipeline sidebar dispatch
    - Add `"s3-load"` case to the sidebar component dispatch in `pipeline-sidebar.tsx` or equivalent
    - Ensure sidebar opens when an s3-load node is selected on canvas
    - _Requirements: 2.1_

- [x] 10. Frontend Cloud Credential Wizard and Toolbar
  - [x] 10.1 Implement CloudCredentialWizard component
    - Create `frontend/components/pipelines/cloud-credential-wizard.tsx`
    - Implement Step 1: Select Provider (radio buttons, AWS only)
    - Implement Step 2: Configure Credentials (credentialName, awsAccessKeyId, awsSecretAccessKey masked, region dropdown)
    - Implement Step 3: Confirm & Add (summary with masked secret, Add button)
    - Validate step 2 fields with Zod schema before advancing
    - Call `createCredential` from store on submit, handle errors
    - Close modal on success
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7_

  - [x] 10.2 Add cloud icon toolbar button
    - Add cloud icon button to canvas toolbar adjacent to variable and add icons
    - Use Material Symbols `cloud` icon
    - Add tooltip "Cloud Credentials" on hover
    - Wire onClick to open CloudCredentialWizard modal
    - _Requirements: 6.1, 6.2, 6.3, 6.4_

- [x] 11. S3 Load node registration and canvas integration
  - [x] 11.1 Register s3-load node in canvas palette and defaults
    - Add `s3-load` node to the canvas node palette under a "Load" or "Import" category
    - Define default configuration values for new s3-load nodes
    - Ensure drag-and-drop creates node with type `"s3-load"` and defaults
    - _Requirements: 1.2, 1.3_

- [x] 12. Docker environment configuration
  - [x] 12.1 Add CREDENTIAL_ENCRYPTION_KEY to Docker env configuration
    - Add `CREDENTIAL_ENCRYPTION_KEY` variable to `env/local.env` with a placeholder/generated value
    - Document the env var in any relevant Docker compose or env template files
    - _Requirements: 10.1, 10.3_

- [x] 13. Final checkpoint - Full integration
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate the 12 universal correctness properties from the design
- Unit tests validate specific examples and edge cases
- Backend uses Python with pytest + Hypothesis for property-based tests
- Frontend uses TypeScript with fast-check for property-based tests
- The EncryptionService requires `cryptography` Python package (already in project dependencies)

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3", "12.1"] },
    { "id": 1, "tasks": ["1.4", "2.1", "7.1", "7.2"] },
    { "id": 2, "tasks": ["2.2", "2.3", "2.4", "2.5", "4.1", "5.1", "7.3", "8.1"] },
    { "id": 3, "tasks": ["4.2", "4.3", "4.4", "4.5", "4.6", "8.2", "9.1"] },
    { "id": 4, "tasks": ["9.2", "10.1", "10.2", "11.1"] }
  ]
}
```
