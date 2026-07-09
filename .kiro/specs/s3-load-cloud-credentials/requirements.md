# Requirements Document

## Introduction

This feature adds an S3 Load node type and a cloud credentials management system to the pipeline builder. The S3 Load node generates a Snowflake `COPY INTO` SQL statement from its configuration fields and executes it against the Snowflake runtime. AWS cloud credentials are stored encrypted in PostgreSQL at the pipeline project level, decrypted only at execution time, and never returned in API responses. A frontend configuration sidebar exposes all Snowflake COPY INTO options, and a cloud credential wizard allows users to create, view, update, and delete AWS credentials scoped to their pipeline projects.

## Glossary

- **S3_Load_Node**: A dedicated canvas node type (`s3-load`) in the NodeType union that generates and executes a Snowflake COPY INTO SQL statement to load data from an S3 bucket into a Snowflake table.
- **Cloud_Credential**: An encrypted record in PostgreSQL containing AWS access key ID and secret access key, scoped to a Pipeline_Project.
- **Pipeline_Project**: A workspace-scoped container that groups related pipelines, stored in the `pipeline_projects` table.
- **Credential_API**: The FastAPI router providing CRUD operations for Cloud_Credentials scoped to a Pipeline_Project.
- **Credential_Store**: The Zustand store managing cloud credential state on the frontend.
- **S3_Load_Sidebar**: The React sidebar panel that renders all configuration fields for the S3_Load_Node.
- **Cloud_Credential_Wizard**: A three-step modal dialog (Select Provider → Configure Credentials → Add) for creating new Cloud_Credentials.
- **Template_Engine**: The module that resolves placeholder tokens in code templates using node configuration values.
- **Node_Executor**: A backend Python class that receives node configuration, generates SQL, and executes it against the Snowflake runtime.
- **Encryption_Service**: A backend utility that encrypts sensitive credential values before storage and decrypts them at execution time using a server-side encryption key.

## Requirements

### Requirement 1: S3 Load Node Type Registration

**User Story:** As a pipeline developer, I want an S3 Load node available in the canvas toolbar, so that I can visually add S3-to-Snowflake data loading steps to my pipelines.

#### Acceptance Criteria

1. THE S3_Load_Node SHALL be registered as a new entry `"s3-load"` in the NodeType union type.
2. THE S3_Load_Node SHALL appear in the canvas node palette under a "Load" or "Import" category.
3. WHEN a user drags an S3_Load_Node onto the canvas, THE Pipeline_Builder SHALL create a node with type `"s3-load"` and default configuration values.
4. THE S3_Load_Node SHALL support incoming connections from upstream nodes and outgoing connections to downstream nodes following existing connection validation rules.
5. THE Template_Engine SHALL map the `"s3-load"` node type to a dedicated template key `"s3_load"` for code generation.

### Requirement 2: S3 Load Node Configuration Sidebar

**User Story:** As a pipeline developer, I want a configuration sidebar with all Snowflake COPY INTO options when I select an S3 Load node, so that I can fully control how data is loaded from S3.

#### Acceptance Criteria

1. WHEN a user selects an S3_Load_Node on the canvas, THE S3_Load_Sidebar SHALL open and display all configuration fields organized into logical sections.
2. THE S3_Load_Sidebar SHALL include a "Stage" section with fields for: Stage name, S3 object prefix, and Pattern (regex).
3. THE S3_Load_Sidebar SHALL include an "Authentication" section with a dropdown to select an existing Cloud_Credential from the current Pipeline_Project.
4. THE S3_Load_Sidebar SHALL include an "Encryption" section with fields for: Encryption type and encryption key.
5. THE S3_Load_Sidebar SHALL include a "Target" section with fields for: Warehouse, Database, Schema, Target table, and Load columns.
6. THE S3_Load_Sidebar SHALL include a "Format" section with fields for: File type, Compression, Record delimiter, Field delimiter, Skip header, Skip blank lines, Date format, Time format, Timestamp format, Escape, Escape unenclosed field, Trim space, Field optionally enclosed, and Null if.
7. THE S3_Load_Sidebar SHALL include an "Error Handling" section with fields for: Error on column count mismatch, Empty field as null, Replace invalid characters, Encoding type, On error, and Size limit (bytes).
8. THE S3_Load_Sidebar SHALL include an "Options" section with fields for: Purge files, Truncate columns, and Force load.
9. WHEN the user modifies any field in the S3_Load_Sidebar, THE S3_Load_Sidebar SHALL update the node configuration in the Workspace_Store.
10. THE S3_Load_Sidebar SHALL validate required fields (Target table, Warehouse, Database, Schema) and display inline validation errors when values are missing.

### Requirement 3: Cloud Credential Encrypted Storage

**User Story:** As a platform administrator, I want AWS credentials stored encrypted in the database, so that sensitive access keys are protected at rest.

#### Acceptance Criteria

1. THE Encryption_Service SHALL encrypt the `aws_secret_access_key` field using AES-256 encryption before persisting to PostgreSQL.
2. THE Encryption_Service SHALL derive the encryption key from a server-side environment variable (`CREDENTIAL_ENCRYPTION_KEY`).
3. WHEN a Cloud_Credential is created or updated, THE Credential_API SHALL pass the secret key through the Encryption_Service before database storage.
4. WHEN a Cloud_Credential is read for execution, THE Encryption_Service SHALL decrypt the `aws_secret_access_key` in memory and provide it to the Node_Executor.
5. THE Cloud_Credential database table SHALL store: id, pipeline_project_id, provider (enum: "aws"), credential_name, aws_access_key_id, encrypted_aws_secret_access_key, region, created_at, updated_at, and deleted_at (soft delete).
6. THE Cloud_Credential table SHALL include a database migration created via Alembic.

### Requirement 4: Cloud Credential CRUD API

**User Story:** As a frontend application, I want API endpoints to create, list, update, and delete AWS credentials scoped to a pipeline project, so that users can manage their cloud access configurations.

#### Acceptance Criteria

1. WHEN the frontend sends a POST request to create a Cloud_Credential, THE Credential_API SHALL validate the payload, encrypt the secret key, persist the record, and return the credential metadata without the secret key value.
2. WHEN the frontend sends a GET request to list Cloud_Credentials for a Pipeline_Project, THE Credential_API SHALL return credential metadata (id, name, provider, aws_access_key_id, region, created_at) without the encrypted secret key.
3. WHEN the frontend sends a PUT request to update a Cloud_Credential, THE Credential_API SHALL re-encrypt the new secret key if provided and update the record.
4. WHEN the frontend sends a DELETE request for a Cloud_Credential, THE Credential_API SHALL perform a soft delete by setting the `deleted_at` timestamp.
5. THE Credential_API SHALL scope all operations to the authenticated user's workspace and the specified Pipeline_Project.
6. IF a Cloud_Credential is referenced by an S3_Load_Node configuration, THEN THE Credential_API SHALL prevent deletion and return a 409 conflict error.
7. THE Credential_API SHALL never include `encrypted_aws_secret_access_key` in any response payload.

### Requirement 5: Cloud Credential Frontend Wizard

**User Story:** As a pipeline developer, I want a guided wizard to add new AWS credentials, so that I can configure cloud access without navigating away from the pipeline builder.

#### Acceptance Criteria

1. WHEN the user clicks the cloud icon in the canvas toolbar, THE Cloud_Credential_Wizard SHALL open as a modal dialog.
2. THE Cloud_Credential_Wizard SHALL present three sequential steps: Select Provider, Configure Credentials, and Confirm & Add.
3. WHEN the user selects "AWS" in step 1, THE Cloud_Credential_Wizard SHALL advance to step 2 showing fields for: Credential name, AWS Access Key ID, AWS Secret Access Key, and AWS Region.
4. WHEN the user completes step 2 and clicks "Next", THE Cloud_Credential_Wizard SHALL validate that all required fields are filled and advance to step 3 showing a summary.
5. WHEN the user clicks "Add" in step 3, THE Cloud_Credential_Wizard SHALL send a POST request to the Credential_API and close the wizard on success.
6. IF the Credential_API returns a validation error, THEN THE Cloud_Credential_Wizard SHALL display the error message and remain on the current step.
7. THE Cloud_Credential_Wizard SHALL mask the AWS Secret Access Key input field and the summary display.

### Requirement 6: Cloud Icon in Canvas Toolbar

**User Story:** As a pipeline developer, I want a cloud icon in the canvas toolbar near the variable and add icons, so that I can quickly access cloud credential management.

#### Acceptance Criteria

1. THE Pipeline_Builder SHALL display a cloud icon button in the canvas toolbar positioned adjacent to the existing variable and add (+) icons.
2. WHEN the user clicks the cloud icon, THE Pipeline_Builder SHALL open the Cloud_Credential_Wizard.
3. THE cloud icon SHALL display a tooltip with the text "Cloud Credentials" on hover.
4. THE cloud icon SHALL use the Material Symbols `cloud` icon consistent with the existing toolbar icon style.

### Requirement 7: S3 Load Node SQL Generation

**User Story:** As a pipeline developer, I want the S3 Load node to generate a valid Snowflake COPY INTO SQL statement from my configuration, so that I can load S3 data into Snowflake tables.

#### Acceptance Criteria

1. WHEN the Template_Engine generates code for an S3_Load_Node, THE Template_Engine SHALL produce a Snowflake `COPY INTO` SQL statement using the node configuration fields.
2. THE generated SQL SHALL include the target table reference formatted as `database.schema.table_name`.
3. THE generated SQL SHALL include the stage and S3 object prefix in the `FROM` clause.
4. THE generated SQL SHALL include a `FILE_FORMAT` clause constructed from the Format section fields (file type, compression, record delimiter, field delimiter, skip header, skip blank lines, date format, time format, timestamp format, escape, escape unenclosed field, trim space, field optionally enclosed, null if).
5. THE generated SQL SHALL include `PATTERN` when the pattern field is configured.
6. THE generated SQL SHALL include `CREDENTIALS` placeholder tokens that are resolved at execution time from the referenced Cloud_Credential.
7. THE generated SQL SHALL include optional clauses for: ON_ERROR, SIZE_LIMIT, PURGE, TRUNCATECOLUMNS, FORCE, ERROR_ON_COLUMN_COUNT_MISMATCH, EMPTY_FIELD_AS_NULL, REPLACE_INVALID_CHARACTERS, and ENCODING_TYPE when configured.
8. WHEN the Load columns field is configured, THE generated SQL SHALL include a column list in the `COPY INTO` target specification.

### Requirement 8: S3 Load Node Backend Executor

**User Story:** As a pipeline execution engine, I want a dedicated executor for S3 Load nodes that resolves credentials and runs the COPY INTO statement, so that S3 data loading executes correctly within pipeline runs.

#### Acceptance Criteria

1. THE Node_Executor for `s3-load` SHALL be registered in the backend node executor dispatch map.
2. WHEN the Node_Executor executes an S3_Load_Node, THE Node_Executor SHALL retrieve the referenced Cloud_Credential from the database using the credential ID stored in the node configuration.
3. WHEN the Node_Executor retrieves the Cloud_Credential, THE Node_Executor SHALL decrypt the `aws_secret_access_key` using the Encryption_Service.
4. THE Node_Executor SHALL inject the decrypted AWS access key ID and secret access key into the generated COPY INTO SQL credentials clause.
5. THE Node_Executor SHALL execute the final SQL statement against the Snowflake runtime using the existing runtime provider interface.
6. IF the referenced Cloud_Credential does not exist or has been deleted, THEN THE Node_Executor SHALL raise an execution error with a descriptive message.
7. WHEN dry_run mode is active, THE Node_Executor SHALL validate the configuration and return the generated SQL without executing it and without resolving credentials.
8. THE Node_Executor SHALL log execution metadata (rows loaded, files processed) from the Snowflake COPY INTO response.

### Requirement 9: Credential Store Frontend State Management

**User Story:** As a frontend application, I want a Zustand store to manage cloud credentials state, so that credential data is available across the pipeline builder components.

#### Acceptance Criteria

1. THE Credential_Store SHALL provide actions to fetch, create, update, and delete Cloud_Credentials for a given Pipeline_Project.
2. WHEN the pipeline builder loads for a Pipeline_Project, THE Credential_Store SHALL fetch the list of Cloud_Credentials for that project.
3. THE Credential_Store SHALL expose a selector to retrieve credentials by ID for use in the S3_Load_Sidebar authentication dropdown.
4. WHEN a Cloud_Credential is created via the wizard, THE Credential_Store SHALL append the new credential to the local state without requiring a full refetch.
5. THE Credential_Store SHALL never store the `aws_secret_access_key` value in frontend state.

### Requirement 10: Docker Compatibility

**User Story:** As a DevOps engineer, I want the S3 Load feature to work within the existing Docker deployment, so that no additional infrastructure is required.

#### Acceptance Criteria

1. THE Encryption_Service SHALL read the `CREDENTIAL_ENCRYPTION_KEY` from environment variables compatible with Docker container configuration.
2. THE Alembic migration for the Cloud_Credential table SHALL execute successfully within the existing database migration Docker workflow.
3. THE S3_Load_Node executor SHALL operate within the existing Python backend Docker container without additional system dependencies.
4. THE frontend Cloud_Credential_Wizard and S3_Load_Sidebar SHALL be included in the standard Next.js build output without additional build configuration.
