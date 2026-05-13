# Requirements Document

## Introduction

This feature adds schema introspection capabilities to the connector framework, replacing mock/hardcoded data in the connection wizard with real backend calls. It extends the BaseConnector abstract class with new abstract methods for fetching schemas, listing tables, and retrieving column-level metadata. The PostgresConnector receives concrete implementations of these methods using `psycopg2`. A set of generic REST API endpoints are added to the connections router that accept raw connection configuration in the request body (not loaded from DB), enabling the connection wizard to query live database metadata before a Connection record is persisted.

## Glossary

- **BaseConnector**: The abstract base class in `backend/app/services/connectors/base.py` that defines the connector contract.
- **PostgresConnector**: The concrete connector implementation for PostgreSQL databases in `backend/app/services/connectors/kinds/postgres_connector.py`.
- **Connector_Factory**: The registry and builder module (`factory.py`) that maps connector type strings to connector classes via `build_connector()`.
- **Connections_Router**: The FastAPI APIRouter at `backend/app/routers/connections.py` that exposes connection-related HTTP endpoints (CRUD, test, discover, and introspection).
- **Schema**: A PostgreSQL namespace (e.g., `public`, `sales`) that groups database objects.
- **Table_Metadata**: Column-level information for a database table including column name, data type, nullability, default value, and primary key membership.
- **Connection_Config**: A dictionary of connection parameters (host, port, database, username, password, schema, ssl_mode) provided in the request body.
- **Introspection_Request**: A Pydantic model representing the request body for introspection endpoints, containing `connector_type` and `config` fields.

## Requirements

### Requirement 1: Abstract Method Extension

**User Story:** As a platform developer, I want the BaseConnector to declare abstract methods for schema introspection, so that all connector implementations provide a consistent interface for fetching schemas, tables, and metadata.

#### Acceptance Criteria

1. THE BaseConnector SHALL declare an abstract method `fetch_schemas(config: dict) -> list[dict]` that returns a list of dictionaries, where each dictionary contains at minimum a `schema_name` key with a string value.
2. THE BaseConnector SHALL declare an abstract method `list_tables(config: dict, schema_name: str) -> list[dict]` that returns a list of dictionaries, where each dictionary contains at minimum `table_name` (str) and `table_type` (str) keys.
3. THE BaseConnector SHALL declare an abstract method `get_table_metadata(config: dict, schema_name: str, table_name: str) -> dict` that returns a dictionary containing `schema_name` (str), `table_name` (str), and `columns` (list of dicts each containing `column_name`, `data_type`, `is_nullable`, `column_default`, and `is_primary_key`).
4. THE BaseConnector SHALL declare an abstract method `get_full_metadata(config: dict) -> dict` that returns a dictionary containing a `schemas` key whose value is a list of dictionaries, each containing `schema_name` (str) and `tables` (list with the same structure as `list_tables` entries, each augmented with a `columns` list matching the structure defined in criterion 3).
5. IF a concrete implementation cannot fulfill an introspection method due to invalid or unreachable connection configuration, THEN the implementation SHALL raise an Exception with a descriptive error message string.

### Requirement 2: PostgresConnector Schema Listing

**User Story:** As a user configuring a PostgreSQL connection, I want to retrieve all available schemas from the database, so that I can select which schema to work with.

#### Acceptance Criteria

1. WHEN `fetch_schemas` is called with a valid Connection_Config, THE PostgresConnector SHALL return a list of schema dictionaries each containing `schema_name` as a string.
2. THE PostgresConnector SHALL exclude PostgreSQL internal schemas (`pg_catalog`, `pg_toast`, `information_schema`) and temporary schemas matching the patterns `pg_temp_*` and `pg_toast_temp_*` from the returned list.
3. IF the Connection_Config contains invalid credentials or the database host is unreachable, THEN THE PostgresConnector SHALL raise an exception with an error message that indicates the nature of the failure (e.g., authentication failure, host unreachable, or connection timeout).
4. THE PostgresConnector SHALL close the database connection after the query completes, regardless of success or failure.
5. IF the database connection is not established within 10 seconds, THEN THE PostgresConnector SHALL raise an exception with an error message indicating a connection timeout.

### Requirement 3: PostgresConnector Table Listing

**User Story:** As a user configuring a PostgreSQL connection, I want to list all tables within a specific schema, so that I can select which tables to include in my data pipeline.

#### Acceptance Criteria

1. WHEN `list_tables` is called with a valid Connection_Config and a schema_name, THE PostgresConnector SHALL return a list of table dictionaries each containing `table_name` (str) and `table_type` (str, one of "BASE TABLE" or "VIEW"), sorted alphabetically by `table_name`.
2. IF the specified schema_name does not exist, THEN THE PostgresConnector SHALL return an empty list.
3. IF the Connection_Config contains invalid credentials or the database is unreachable, THEN THE PostgresConnector SHALL raise an exception with a descriptive error message indicating the connection failure reason.
4. THE PostgresConnector SHALL close the database connection after the query completes, regardless of success or failure.

### Requirement 4: PostgresConnector Table Metadata

**User Story:** As a user configuring a PostgreSQL connection, I want to retrieve column-level metadata for a specific table, so that I can understand the table structure before building a pipeline.

#### Acceptance Criteria

1. WHEN `get_table_metadata` is called with a valid Connection_Config, schema_name, and table_name, THE PostgresConnector SHALL return a dictionary containing `schema_name`, `table_name`, and a `columns` list ordered by the columns' ordinal position in the table.
2. THE PostgresConnector SHALL include the following fields in each entry of the `columns` list: `column_name` (str), `data_type` (str), `is_nullable` (bool), `column_default` (str or null), and `is_primary_key` (bool).
3. IF the specified table does not exist in the specified schema, THEN THE PostgresConnector SHALL return a dictionary containing the provided `schema_name`, `table_name`, and an empty `columns` list.
4. IF the specified schema does not exist, THEN THE PostgresConnector SHALL return a dictionary containing the provided `schema_name`, `table_name`, and an empty `columns` list.
5. IF the database connection fails or the query raises an exception, THEN THE PostgresConnector SHALL raise an exception with a descriptive error message indicating the cause of the failure.
6. THE PostgresConnector SHALL close the database connection after the query completes, regardless of success or failure.

### Requirement 5: PostgresConnector Full Metadata

**User Story:** As a user configuring a PostgreSQL connection, I want to retrieve a combined metadata dump of all schemas, tables, and columns, so that I can get a complete picture of the database structure in a single call.

#### Acceptance Criteria

1. WHEN `get_full_metadata` is called with a valid Connection_Config, THE PostgresConnector SHALL return a dictionary containing a `schemas` list where each entry includes `schema_name` (str) and a `tables` list.
2. Each entry in the `tables` list SHALL contain `table_name` (str), `table_type` (str, e.g., "BASE TABLE" or "VIEW"), and a `columns` list where each column entry contains: `column_name` (str), `data_type` (str), `is_nullable` (bool), `column_default` (str or null), and `is_primary_key` (bool).
3. THE PostgresConnector SHALL exclude PostgreSQL internal schemas (`pg_catalog`, `pg_toast`, `information_schema`) from the result.
4. IF the Connection_Config contains invalid credentials or the database is unreachable, THEN THE PostgresConnector SHALL raise an exception with a descriptive error message.
5. IF no user-defined schemas exist after excluding internal schemas, THEN THE PostgresConnector SHALL return a dictionary with an empty `schemas` list.
6. THE PostgresConnector SHALL close the database connection after the query completes, regardless of success or failure.

### Requirement 6: Test Connection Endpoint

**User Story:** As a user setting up a connection, I want to test database connectivity using raw config before saving, so that I can validate credentials without persisting a Connection record.

#### Acceptance Criteria

1. WHEN a POST request is sent to `/api/connections/test` with a valid Introspection_Request body, THE Connections_Router SHALL use the Connector_Factory to build the appropriate connector and call `test_connection`.
2. WHEN `test_connection` returns successfully, THE Connections_Router SHALL return a success_response envelope whose `data` field contains `success` (bool), `message` (str), and `latency_ms` (non-negative integer representing elapsed milliseconds).
3. IF the `connector_type` is not registered in the Connector_Factory, THEN THE Connections_Router SHALL return an error_response with status code 400 and a message indicating the unsupported connector type.
4. IF `test_connection` raises an exception, THEN THE Connections_Router SHALL return an error_response with status code 400 and a message containing the exception description.
5. THE Connections_Router SHALL require a valid Keycloak JWT token via the `get_current_user` dependency.

### Requirement 7: Fetch Schemas Endpoint

**User Story:** As a user setting up a connection, I want to list database schemas using raw config, so that I can select which schema to work with using real data instead of mock values.

#### Acceptance Criteria

1. WHEN a POST request is sent to `/api/connections/schemas` with a valid Introspection_Request body, THE Connections_Router SHALL use the Connector_Factory to build the appropriate connector and call `fetch_schemas` with the provided `config` dictionary.
2. WHEN `fetch_schemas` returns successfully, THE Connections_Router SHALL return a success_response envelope with the `data` field containing the list of schema dictionaries as returned by the connector.
3. IF the `connector_type` in the request body is not registered in the Connector_Factory, THEN THE Connections_Router SHALL return an error_response with status code 400 and a message indicating the unsupported connector type.
4. IF the connector raises an exception during `fetch_schemas`, THEN THE Connections_Router SHALL return an error_response with status code 400 and the `message` field set to the string representation of the exception.
5. THE Connections_Router SHALL require a valid Keycloak JWT token via the `get_current_user` dependency.

### Requirement 8: List Tables Endpoint

**User Story:** As a user setting up a connection, I want to list tables within a schema using raw config, so that I can browse real table names instead of mock data.

#### Acceptance Criteria

1. WHEN a POST request is sent to `/api/connections/tables` with a valid Introspection_Request body that includes a `schema_name` field, THE Connections_Router SHALL use the Connector_Factory to build the appropriate connector and call `list_tables` with the provided `schema_name`.
2. WHEN `list_tables` completes successfully, THE Connections_Router SHALL return a success_response envelope containing the list of table dictionaries, each including `table_name` and `table_type`.
3. IF the `schema_name` field is missing from the request body, THEN THE Connections_Router SHALL return an error_response with status code 422.
4. IF the connector raises an exception during `list_tables`, THEN THE Connections_Router SHALL return an error_response with status code 400 and the exception message.
5. IF the `connector_type` is not registered in the Connector_Factory, THEN THE Connections_Router SHALL return an error_response with status code 400.
6. THE Connections_Router SHALL require a valid Keycloak JWT token via the `get_current_user` dependency.

### Requirement 9: Table Metadata Endpoint

**User Story:** As a user setting up a connection, I want to retrieve column-level metadata for a specific table, so that I can inspect real table structure (columns, types, keys) instead of mock data.

#### Acceptance Criteria

1. WHEN a POST request is sent to `/api/connections/metadata` with a valid Introspection_Request body that includes `connector_type`, `config`, `schema_name`, and `table_name` fields, THE Connections_Router SHALL use the Connector_Factory to build the appropriate connector and call `get_table_metadata` with the provided `config`, `schema_name`, and `table_name`.
2. WHEN `get_table_metadata` returns successfully, THE Connections_Router SHALL return a success_response envelope containing the table metadata dictionary with `schema_name`, `table_name`, and a `columns` list.
3. IF `schema_name` or `table_name` is missing from the request body, THEN THE Connections_Router SHALL return an error_response with status code 422 and a message indicating which required fields are missing.
4. IF the `connector_type` is not registered in the Connector_Factory, THEN THE Connections_Router SHALL return an error_response with status code 400 and a message indicating the unsupported connector type.
5. IF the connector raises an exception during `get_table_metadata` execution, THEN THE Connections_Router SHALL return an error_response with status code 400 and a message containing the exception description.
6. THE Connections_Router SHALL require a valid Keycloak JWT token via the `get_current_user` dependency.

### Requirement 10: Full Metadata Endpoint

**User Story:** As a user setting up a connection, I want to retrieve a combined metadata dump of all schemas and tables in one call, so that I can get a complete picture of the database structure using real data.

#### Acceptance Criteria

1. WHEN a POST request is sent to `/api/connections/full-metadata` with a valid Introspection_Request body, THE Connections_Router SHALL use the Connector_Factory to build the appropriate connector and call `get_full_metadata`.
2. WHEN `get_full_metadata` returns successfully, THE Connections_Router SHALL return a success_response envelope with the `data` field containing the full metadata dictionary as defined in Requirement 5 (a dictionary with a `schemas` list, each entry containing `schema_name`, `tables`, and nested `columns`).
3. IF the `connector_type` in the request body is not registered in the Connector_Factory, THEN THE Connections_Router SHALL return an error_response with status code 400 and a message indicating the unrecognized connector type.
4. IF the connector raises an exception during `get_full_metadata` execution, THEN THE Connections_Router SHALL return an error_response with status code 400 and the exception message as the response message.
5. THE Connections_Router SHALL require a valid Keycloak JWT token via the `get_current_user` dependency.

### Requirement 11: Single Table Full Metadata Endpoint

**User Story:** As a user setting up a connection, I want to retrieve full metadata for a single table (schema + columns), so that I can see detailed column info for a selected table using real data.

#### Acceptance Criteria

1. WHEN a POST request is sent to `/api/connections/full-metadata/table` with a valid Introspection_Request body that includes `schema_name` and `table_name` fields, THE Connections_Router SHALL use the Connector_Factory to build the appropriate connector and call `get_table_metadata`.
2. WHEN `get_table_metadata` returns successfully, THE Connections_Router SHALL return a success_response envelope containing the table metadata dictionary with `schema_name`, `table_name`, and a `columns` list.
3. IF `schema_name` or `table_name` is missing from the request body, THEN THE Connections_Router SHALL return an error_response with status code 422.
4. IF the connector raises an exception during `get_table_metadata`, THEN THE Connections_Router SHALL return an error_response with status code 400 and the exception message.
5. IF the `connector_type` is not registered in the Connector_Factory, THEN THE Connections_Router SHALL return an error_response with status code 400.
6. THE Connections_Router SHALL require a valid Keycloak JWT token via the `get_current_user` dependency.

### Requirement 12: PostgresConnector Connection Management

**User Story:** As a platform developer, I want the PostgresConnector to establish real PostgreSQL connections using psycopg2, so that introspection methods query actual database metadata.

#### Acceptance Criteria

1. WHEN `test_connection` is called with a valid Connection_Config, THE PostgresConnector SHALL establish a TCP connection to the PostgreSQL server, execute a `SELECT 1` query, and return a dictionary containing `success: true`, `message` as a string, and `latency_ms` as an integer representing the round-trip time in milliseconds from connection open to query completion.
2. IF the PostgreSQL server is unreachable, credentials are invalid, or the connection is not established within 10 seconds, THEN THE PostgresConnector SHALL return a dictionary containing `success: false` and a `message` string that includes the error type (e.g., authentication failure, timeout, connection refused).
3. THE PostgresConnector SHALL use the `psycopg2` library for all database interactions.
4. THE PostgresConnector SHALL support the `ssl_mode` parameter from Connection_Config when establishing connections, passing it directly to the psycopg2 connection as the `sslmode` argument.
5. THE PostgresConnector SHALL close the database connection after `test_connection` completes, regardless of success or failure.
6. IF the `ssl_mode` parameter is not provided in Connection_Config, THEN THE PostgresConnector SHALL default to `prefer` when establishing the connection.
