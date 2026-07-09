# Requirements Document

## Introduction

This feature adds a multi-step "New Connection" wizard to the Data > Connections page. The wizard guides users through selecting a connector from the marketplace, configuring authentication, discovering source schemas, selecting a target environment, mapping source-to-target tables, choosing a load type, and submitting the connection. All data is mock-driven and state is managed exclusively via Zustand stores.

## Glossary

- **Connection_Wizard**: The multi-step sidebar/panel UI that guides users through creating a new data connection
- **Connector**: A marketplace integration type (e.g., Databricks, Snowflake, DataAgentX) that defines how to connect to an external data source
- **Auth_Configuration**: The set of authentication fields and methods required to establish a connection for a given Connector
- **Schema_Discovery**: The process of retrieving and displaying available schemas, tables, and columns from a connected source
- **Environment**: A target runtime platform (Databricks, Snowflake, or DataAgentX) where data will be loaded
- **Mapping_Plan**: A visual association between source tables/columns and target environment tables/columns
- **Load_Type**: The data loading strategy (e.g., direct load, trigger-based) that determines how data flows from source to target
- **Connection_Store**: The Zustand store responsible for managing connection wizard state and the active connections list
- **Mock_Configuration**: JSON-based mock data that defines connector auth types, fields, schemas, and environment details
- **Form_Renderer**: The component that dynamically generates form fields from Mock_Configuration JSON data

## Requirements

### Requirement 1: Connector Selection Step

**User Story:** As a data engineer, I want to select a connector type from enabled marketplace connectors, so that I can begin configuring a new data connection.

#### Acceptance Criteria

1. WHEN the user clicks the "New Connection" button on the Connections page, THE Connection_Wizard SHALL open as a sidebar panel displaying the first step.
2. THE Connection_Wizard SHALL display only Connectors with a status of "installed" from the connectors store.
3. WHEN the user selects a Connector, THE Connection_Wizard SHALL store the selected Connector in the Connection_Store and advance to the configuration step.
4. WHILE no Connector is selected, THE Connection_Wizard SHALL disable the "Next" navigation control.
5. THE Connection_Wizard SHALL display each Connector with its name, icon, and category.

### Requirement 2: Dynamic Authentication Configuration

**User Story:** As a data engineer, I want to configure authentication for my selected connector using dynamically rendered form fields, so that I can establish a secure connection.

#### Acceptance Criteria

1. WHEN the configuration step is active, THE Form_Renderer SHALL generate form fields from the Mock_Configuration JSON for the selected Connector.
2. THE Mock_Configuration SHALL define one or more authentication methods per Connector, each with a set of required and optional fields.
3. WHEN the user selects an authentication method, THE Form_Renderer SHALL render only the fields applicable to that method.
4. THE Form_Renderer SHALL validate all required fields using react-hook-form and zod schemas before allowing progression to the next step.
5. IF a required field is left empty on form submission, THEN THE Form_Renderer SHALL display an inline validation error message for that field.
6. WHEN all required fields pass validation, THE Connection_Wizard SHALL store the configuration in the Connection_Store and advance to the schema discovery step.

### Requirement 3: Source Schema Discovery

**User Story:** As a data engineer, I want to browse available schemas, tables, and columns from the connected source, so that I can understand the data structure before mapping.

#### Acceptance Criteria

1. WHEN the schema discovery step is active, THE Connection_Wizard SHALL display a hierarchical tree of schemas, tables, and columns from mock data.
2. THE Connection_Wizard SHALL display a calculated record count for each table.
3. THE Connection_Wizard SHALL display column name, data type, and nullable status for each column.
4. WHEN the user selects one or more tables, THE Connection_Wizard SHALL store the selected tables in the Connection_Store.
5. WHILE no tables are selected, THE Connection_Wizard SHALL disable the "Next" navigation control.
6. THE Connection_Wizard SHALL allow the user to expand and collapse schema nodes and table nodes independently.

### Requirement 4: Target Environment Selection

**User Story:** As a data engineer, I want to select a target environment and configure where data will be stored, so that I can control the destination for my connection.

#### Acceptance Criteria

1. WHEN the environment selection step is active, THE Connection_Wizard SHALL display available environments (Databricks, Snowflake, DataAgentX).
2. WHEN the user selects an Environment, THE Connection_Wizard SHALL display available storage areas and schemas for that Environment from mock data.
3. THE Connection_Wizard SHALL provide an option to create a new schema within the selected Environment.
4. THE Connection_Wizard SHALL provide an option to create a new table within the selected schema.
5. THE Connection_Wizard SHALL provide an option to create new columns within a selected table.
6. WHEN the user confirms the target environment configuration, THE Connection_Wizard SHALL store the selection in the Connection_Store and advance to the mapping step.
7. WHILE no Environment is selected, THE Connection_Wizard SHALL disable the "Next" navigation control.

### Requirement 5: Source-to-Target Table Mapping

**User Story:** As a data engineer, I want to visually map source tables and columns to target tables and columns, so that I can define how data flows between systems.

#### Acceptance Criteria

1. WHEN the mapping step is active, THE Connection_Wizard SHALL display source tables on the left and target tables on the right.
2. THE Connection_Wizard SHALL allow the user to create mappings between source columns and target columns using drag-and-drop or interactive selection.
3. THE Connection_Wizard SHALL visually indicate established mappings with connecting lines between source and target columns.
4. WHEN the user removes a mapping, THE Connection_Wizard SHALL remove the visual connection and update the Connection_Store.
5. THE Connection_Wizard SHALL validate that all required source columns have a target mapping before allowing progression.
6. IF a required source column has no target mapping, THEN THE Connection_Wizard SHALL display a warning indicator on that column.
7. WHEN all mappings are confirmed, THE Connection_Wizard SHALL store the Mapping_Plan in the Connection_Store and advance to the load type step.

### Requirement 6: Load Type Selection

**User Story:** As a data engineer, I want to choose a data loading strategy, so that I can control how and when data is transferred.

#### Acceptance Criteria

1. WHEN the load type step is active, THE Connection_Wizard SHALL display available Load_Type options applicable to the selected Connector.
2. THE Connection_Wizard SHALL display a description for each Load_Type option explaining its behavior.
3. WHEN the user selects a Load_Type, THE Connection_Wizard SHALL store the selection in the Connection_Store.
4. WHILE no Load_Type is selected, THE Connection_Wizard SHALL disable the "Submit" control.
5. THE Mock_Configuration SHALL define which Load_Type options are available per Connector type.

### Requirement 7: Connection Submission and Listing

**User Story:** As a data engineer, I want to submit my configured connection and see it immediately in the active connections list, so that I can confirm the connection was created successfully.

#### Acceptance Criteria

1. WHEN the user clicks "Submit" on the final step, THE Connection_Wizard SHALL create a new connection record in the Connection_Store.
2. WHEN the connection is created, THE Connection_Wizard SHALL close the sidebar panel.
3. WHEN the connection is created, THE Connections page SHALL immediately display the new connection in the active connections list without a page refresh.
4. THE new connection record SHALL include the connector type, environment, mapping summary, load type, creation timestamp, and a status of "healthy".
5. IF the submission fails, THEN THE Connection_Wizard SHALL display an error message and remain open on the final step.

### Requirement 8: Wizard Navigation and State Persistence

**User Story:** As a data engineer, I want to navigate back and forth between wizard steps without losing my progress, so that I can review and adjust my configuration.

#### Acceptance Criteria

1. THE Connection_Wizard SHALL display a step indicator showing the current step and total steps.
2. WHEN the user navigates to a previous step, THE Connection_Wizard SHALL preserve all data entered in subsequent steps.
3. WHEN the user closes the Connection_Wizard without submitting, THE Connection_Store SHALL reset the wizard state.
4. THE Connection_Wizard SHALL support navigation via "Back" and "Next" controls on each step.
5. WHILE the current step has incomplete required fields, THE Connection_Wizard SHALL disable the "Next" control.

### Requirement 9: Mock Data Architecture

**User Story:** As a developer, I want all connection wizard data sourced from structured mock files, so that the feature can be developed and tested independently of backend services.

#### Acceptance Criteria

1. THE Mock_Configuration files SHALL reside in the `frontend/lib/mock/generators/` directory following the existing project pattern.
2. THE Mock_Configuration SHALL define connector authentication methods with field names, types, labels, and validation rules as typed TypeScript interfaces.
3. THE Mock_Configuration SHALL define source schemas with tables, columns, data types, and record counts.
4. THE Mock_Configuration SHALL define environment storage areas, schemas, and tables.
5. THE Mock_Configuration SHALL define available load types per connector with descriptions.
6. THE Connection_Store SHALL follow the BaseStoreState and BaseStoreActions pattern used by existing stores in the project.

### Requirement 10: Form Handling and Validation

**User Story:** As a developer, I want form handling powered by react-hook-form with zod validation, so that the wizard forms are consistent with the rest of the application.

#### Acceptance Criteria

1. THE Form_Renderer SHALL use react-hook-form for all form state management within the Connection_Wizard.
2. THE Form_Renderer SHALL use zod schemas for field validation, dynamically constructed from Mock_Configuration field definitions.
3. WHEN a field loses focus with an invalid value, THE Form_Renderer SHALL display the validation error immediately.
4. THE Form_Renderer SHALL support text input, password input, select dropdown, and toggle field types as defined in Mock_Configuration.
