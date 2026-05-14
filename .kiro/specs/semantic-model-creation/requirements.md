# Requirements Document

## Introduction

The Semantic Model Creation wizard is a 7-step guided flow in the DataAgentX platform that enables data engineers and analysts to build a business semantic layer on top of raw database schemas. Users select data source tables, map columns to business entities (dimensions/measures), define relationships, configure validation rules, create business metrics, apply security policies, and deploy the model. The wizard supports both new model creation (with lazy persistence using a temporary ID) and editing existing models.

## Glossary

- **Wizard**: The 7-step multi-page flow for creating or editing a semantic model
- **Semantic_Model**: A persisted business semantic layer stored in PostgreSQL with JSONB columns for tables, mappings, relations, validation_rules, metrics, and security
- **Stepper**: The navigation bar displaying all 7 wizard steps with progress indicators
- **Entity_Selector**: Step 1 component where users pick a data source connection and select schema tables
- **Attribute_Mapper**: Step 2 component where users map raw columns to business entities with governance metadata
- **Relation_Configurator**: Step 3 component where users define relationships between entities
- **Rule_Builder**: Step 4 component where users create validation rules with SQL expressions
- **Metric_Editor**: Step 5 component where users define business metrics with aggregation types
- **Security_Manager**: Step 6 component where users configure row-level security and column masking
- **Validation_Panel**: Step 7 component providing a final review summary before deployment
- **Lazy_Persistence**: The pattern where the model is created on the backend only upon the first step save, migrating from a temporary client-side ID to a real UUID
- **RLS**: Row-Level Security — filters that restrict data access per role
- **Column_Masking**: Policies that obfuscate sensitive column values based on user roles
- **Governance_Tag**: Classification labels (PII, PHI, Sensitive, General) applied to mapped entities
- **Dimension**: A categorical attribute used for grouping or filtering data
- **Measure**: A quantitative attribute used for aggregation and calculations
- **Deployment**: The action of transitioning a semantic model from "draft" to "active" status with a version label

## Requirements

### Requirement 1: Wizard Initialization and Navigation

**User Story:** As a data engineer, I want to start a new semantic model wizard or edit an existing one, so that I can create or modify my business semantic layer through a guided multi-step flow.

#### Acceptance Criteria

1. WHEN the user clicks "New Semantic Model", THE Wizard SHALL initialize with a temporary client-side ID, set the mode to "new", and navigate to Step 1
2. WHEN the user clicks "Edit" on an existing model, THE Wizard SHALL load the model data into the store, set the mode to "edit", and navigate to Step 1
3. THE Stepper SHALL display all 7 steps with visual indicators distinguishing completed steps (checkmark icon), the active step (highlighted), and pending steps (muted with step number)
4. WHEN the user clicks a step number in the Stepper that is equal to or less than the highest completed step plus one, THE Wizard SHALL navigate to that step, saving the current step data to the backend only if moving forward
5. WHEN the user clicks "Next" and the current step passes validation, THE Wizard SHALL save the current step data to the backend within 5 seconds and advance to the next step
6. IF the backend save fails when the user clicks "Next", THEN THE Wizard SHALL remain on the current step, preserve all entered data, and display an error message indicating the save failure
7. IF the current step fails validation when the user clicks "Next", THEN THE Wizard SHALL remain on the current step and display inline validation errors for each invalid field
8. WHEN the user clicks "Back", THE Wizard SHALL navigate to the previous step without triggering a save
9. WHEN the user clicks the exit button, THE Wizard SHALL display a confirmation prompt if unsaved changes exist, and upon confirmation, reset all wizard state and navigate to the semantic models listing page

### Requirement 2: Entity Selection (Step 1)

**User Story:** As a data engineer, I want to select a data source connection and pick tables from its schemas, so that I can define which raw data feeds into my semantic model.

#### Acceptance Criteria

1. WHEN Step 1 loads, THE Entity_Selector SHALL display a list of available data source connections for the current workspace, showing each connection's name and connector type
2. IF no data source connections exist for the current workspace, THEN THE Entity_Selector SHALL display an empty state message indicating no connections are available and providing guidance to create one
3. WHEN the user selects a connection, THE Entity_Selector SHALL fetch the full metadata (all schemas, their tables, and column definitions) from the backend using the connection credentials
4. WHILE schemas are loading, THE Entity_Selector SHALL display a loading indicator and disable table selection controls
5. WHEN schema metadata is fetched, THE Entity_Selector SHALL display schemas in a selectable list and show tables for the selected schema with column details including column name, data type, nullability, and primary key status
6. WHEN the user toggles a table checkbox, THE Entity_Selector SHALL add or remove that table from the wizard selection set, requiring at least 1 table selected to proceed to the next step
7. IF the metadata fetch fails, THEN THE Entity_Selector SHALL display an error message indicating the failure reason, retain the user's connection selection, and provide options to retry the fetch or select a different connection
8. IF the selected connection has a pre-configured object list, THEN THE Entity_Selector SHALL filter available tables to only those included in the data source object selection

### Requirement 3: Attribute Definition (Step 2)

**User Story:** As a data engineer, I want to map raw schema columns to business entities with governance metadata, so that I can define the semantic meaning and compliance properties of each attribute.

#### Acceptance Criteria

1. WHEN Step 2 loads, THE Attribute_Mapper SHALL display the raw schema panel on the left side showing all columns from the tables selected in Step 1, grouped by table name
2. WHEN the user clicks "+ Add Mapping" or clicks a column in the raw schema panel, THE Attribute_Mapper SHALL open a mapping form pre-populated with the source column name and its original data type
3. THE Attribute_Mapper SHALL require the user to specify the following fields before allowing save: business name (maximum 128 characters), data type, SQL expression (maximum 1024 characters), entity type (dimension or measure), governance tags (one or more of PII, PHI, Sensitive, or General), retention policy, and access level
4. IF the user attempts to save a mapping with any required field empty or business name exceeding 128 characters or SQL expression exceeding 1024 characters, THEN THE Attribute_Mapper SHALL prevent the save and display a validation error indicating which fields are invalid
5. WHEN the user saves a valid mapping, THE Attribute_Mapper SHALL add the mapped entity to the model mappings store and display it in the right panel within 1 second
6. WHEN the user edits an existing mapping, THE Attribute_Mapper SHALL update the corresponding entry in the model mappings store and reflect the changes in the right panel
7. WHEN the user removes a mapping, THE Attribute_Mapper SHALL delete the entry from the model mappings store and remove it from the right panel
8. WHEN the user saves Step 2, THE Attribute_Mapper SHALL persist column masking configuration to the security sub-resource alongside existing RLS rules without overwriting them
9. IF the save operation for mappings or column masking fails, THEN THE Attribute_Mapper SHALL display an error message indicating the failure reason and retain all unsaved data in the form

### Requirement 4: Relationship Definition (Step 3)

**User Story:** As a data engineer, I want to define relationships between entities with cardinality and join configuration, so that the semantic model accurately represents how data entities connect.

#### Acceptance Criteria

1. WHEN Step 3 loads, THE Relation_Configurator SHALL display all existing relationships for the current model, showing source entity, target entity, cardinality, primary key, foreign key, and join type for each relationship
2. WHEN the user adds a new relationship, THE Relation_Configurator SHALL require: source entity, target entity, cardinality (1:1, 1:N, N:1, N:M), primary key, foreign key, and join type (inner, left, right), where source entity and target entity are selectable only from the model's existing mapped entities
3. WHEN the user saves a relationship, THE Relation_Configurator SHALL add the relationship to the model relations store
4. IF saving a relationship to the backend fails, THEN THE Relation_Configurator SHALL display an error message indicating the failure reason and preserve the user's entered relationship data in the form
5. WHEN the user edits an existing relationship, THE Relation_Configurator SHALL update the corresponding entry in the model relations store
6. WHEN the user removes a relationship, THE Relation_Configurator SHALL delete the entry from the model relations store
7. THE Relation_Configurator SHALL derive the join condition string from the primary key and foreign key fields in the format "primaryKey = foreignKey" when saving to the backend
8. IF the user attempts to add a relationship where an identical source entity, target entity, primary key, and foreign key combination already exists, THEN THE Relation_Configurator SHALL prevent the addition and display an error message indicating the duplicate relationship

### Requirement 5: Validation Rules (Step 4)

**User Story:** As a data engineer, I want to create validation rules with SQL expressions and actions, so that data quality constraints are enforced on the semantic model.

#### Acceptance Criteria

1. WHEN Step 4 loads, THE Rule_Builder SHALL display all existing validation rules for the current model as a list showing each rule's name, target entity, action, and status
2. WHEN the user adds a new rule, THE Rule_Builder SHALL require: rule name (1 to 100 characters), target entity selected from entities defined in Step 2, a condition via Visual Picker or SQL expression (1 to 5000 characters), action (one of: Reject Record, Flag for Review, Set Default Value, Log Warning), and status (one of: active, failing, disabled)
3. WHEN the user selects an editor mode, THE Rule_Builder SHALL display one of three mutually exclusive tabs: Visual Picker for building conditions by selecting entity fields and operators, SQL Editor for free-text SQL expression input, or AI Assistant for generating SQL from a natural-language description
4. IF any required field (rule name, target entity, condition or SQL expression, action) is empty or invalid WHEN the user attempts to save, THEN THE Rule_Builder SHALL display an inline error message indicating which fields require correction and SHALL NOT persist the rule to the store
5. WHEN the user saves a rule with all required fields valid, THE Rule_Builder SHALL add the rule to the model rules store
6. WHEN the user requests to remove a rule, THE Rule_Builder SHALL display a confirmation prompt before deleting the entry from the model rules store
7. WHEN the step is saved to the backend, THE Rule_Builder SHALL serialize each rule with name, expression (the SQL expression or condition text), severity (mapped from the rule status), and description fields

### Requirement 6: Business Metrics (Step 5)

**User Story:** As a data engineer, I want to define business metrics with aggregation types and expressions, so that key performance indicators are computed from the semantic model.

#### Acceptance Criteria

1. WHEN Step 5 loads, THE Metric_Editor SHALL display all existing metrics for the current model in a scrollable list panel, showing each metric by name
2. WHEN the user adds a new metric, THE Metric_Editor SHALL require: a metric name (1 to 100 characters, unique within the current model), a target entity selected from the model's selected tables, an aggregation type (SUM, COUNT, AVG, MIN, MAX, MEDIAN), a data type (currency, integer, decimal, percentage), and a SQL expression (1 to 5000 characters)
3. IF no tables are selected in the current model, THEN THE Metric_Editor SHALL disable the add-metric action and prevent metric creation
4. WHEN the user saves a metric with all required fields populated, THE Metric_Editor SHALL add the metric to the model metrics store and display it in the metrics list
5. WHEN the user edits an existing metric, THE Metric_Editor SHALL update the corresponding entry in the model metrics store and reflect the changes in the metrics list
6. WHEN the user removes a metric, THE Metric_Editor SHALL delete the entry from the model metrics store and remove it from the metrics list
7. WHEN the step is saved to the backend, THE Metric_Editor SHALL serialize each metric as an object containing name, expression, entity, and a description field formatted as "{aggregation} · {dataType}"
8. IF the user attempts to save a metric with a name that already exists in the current model, THEN THE Metric_Editor SHALL display an error message indicating the metric name must be unique and prevent the save

### Requirement 7: Security Configuration (Step 6)

**User Story:** As a data engineer, I want to configure row-level security rules and column masking policies, so that sensitive data is protected based on user roles.

#### Acceptance Criteria

1. WHEN Step 6 loads, THE Security_Manager SHALL display a list of existing RLS rules showing rule name, target entity, filter condition, and applicable role, and a list of column masking policies showing column name, entity, and current masking pattern for the current model
2. WHEN the user adds an RLS rule, THE Security_Manager SHALL require: a rule name (1 to 100 characters), a target entity selected from entities defined in Step 2, a filter condition (1 to 500 characters), and an applicable role selected from available roles
3. IF the user submits an RLS rule with a name that duplicates an existing rule name within the same model, THEN THE Security_Manager SHALL reject the submission and display an error message indicating the rule name must be unique
4. WHEN the user configures column masking, THE Security_Manager SHALL allow selecting exactly one masking pattern (none, full, partial, hash, or redact) for each sensitive column per entity
5. WHEN the user saves the step, THE Security_Manager SHALL persist both RLS rules and column masking policies as a combined security object to the backend within 3 seconds
6. IF the save operation fails, THEN THE Security_Manager SHALL display an error message indicating the failure reason and retain all unsaved configuration in the form
7. WHEN the user removes an RLS rule, THE Security_Manager SHALL prompt for confirmation before deleting the entry from the model RLS store
8. THE Security_Manager SHALL format each RLS rule with name, condition, entity, role, and enabled fields when serializing to the backend

### Requirement 8: Validation and Deployment (Step 7)

**User Story:** As a data engineer, I want to review the complete semantic model configuration and deploy it, so that I can verify correctness before making the model active.

#### Acceptance Criteria

1. WHEN Step 7 loads, THE Validation_Panel SHALL display a summary of all configured steps including table count, mapping count, relationship count, rule count, metric count, and security rule count
2. WHEN Step 7 loads, THE Validation_Panel SHALL list each step that has zero configured items as a pending issue, identifying the step number, step name, and the minimum required configuration (at least one item per step)
3. WHEN the user clicks "Deploy", THE Wizard SHALL display a version input panel requesting a version label
4. IF the user submits a version label that is empty or contains only whitespace, THEN THE Wizard SHALL keep the version input panel open and disable the confirm action until a non-empty version label is entered
5. WHEN the user confirms deployment with a non-empty version label of at most 50 characters, THE Wizard SHALL save all steps sequentially, update the model status to "active", set the version, and navigate to the models listing page
6. IF any step save fails during deployment, THEN THE Wizard SHALL stop the sequential save, display an error message indicating which step failed, and remain on the validation step without changing the model status
7. IF the model is in edit mode, THEN THE Wizard SHALL label the primary action as "Save" instead of "Deploy"
8. IF any step has pending issues, THEN THE Validation_Panel SHALL list the pending items and provide a control for each item that navigates the user back to the affected step

### Requirement 9: Lazy Model Persistence

**User Story:** As a data engineer, I want the model to be created on the backend only when I first save a step, so that abandoned wizard sessions do not create empty records in the database.

#### Acceptance Criteria

1. WHEN the wizard starts in "new" mode, THE Wizard SHALL assign a temporary client-side ID with the prefix "sm-" followed by a timestamp suffix (e.g., "sm-1700000000000")
2. WHEN saveCurrentStep is invoked for any step and the current model ID starts with "sm-", THE Wizard SHALL create the model on the backend via POST /semantic-models including the current wizard model name and table count, and receive a real UUID
3. WHEN the real UUID is received from the backend, THE Wizard SHALL replace the temporary ID with the real UUID in the wizardModelId state and migrate all accumulated local data (modelTables, modelMappings, modelRelations, modelRules, modelMetrics, modelRls, and modelMasking) from the temporary ID key to the real UUID key
4. WHILE the model has a temporary ID (prefix "sm-"), THE Wizard SHALL prevent all sub-resource PUT calls to the backend (tables, mappings, relations, rules, metrics, and security endpoints)
5. IF model creation via POST /semantic-models fails, THEN THE Wizard SHALL set the wizardStepSaveError state with the error message, abort the current step save without persisting sub-resource data, and retain all local data under the temporary ID so that the next saveCurrentStep invocation can retry model creation
6. IF the wizard session is abandoned without any step save being triggered, THEN THE Wizard SHALL not create any backend record, leaving only the discardable client-side state

### Requirement 10: Step Data Serialization

**User Story:** As a data engineer, I want each wizard step to save its data to the correct backend sub-resource endpoint, so that the semantic model is persisted incrementally.

#### Acceptance Criteria

1. WHEN the user triggers save on Step 1, THE Wizard SHALL serialize selected tables as an array of objects each containing name, schema_name, and columns fields and PUT the array to /semantic-models/{id}/tables
2. WHEN the user triggers save on Step 2, THE Wizard SHALL serialize mappings as an array of objects each containing source, target, transform, and description fields and PUT the array to /semantic-models/{id}/mappings
3. WHEN the user triggers save on Step 3, THE Wizard SHALL serialize relations as an array of objects each containing name, source_entity, target_entity, cardinality, and join_condition fields and PUT the array to /semantic-models/{id}/relations
4. WHEN the user triggers save on Step 4, THE Wizard SHALL serialize rules as an array of objects each containing name, expression, severity, and description fields and PUT the array to /semantic-models/{id}/rules
5. WHEN the user triggers save on Step 5, THE Wizard SHALL serialize metrics as an array of objects each containing name, expression, entity, and description fields and PUT the array to /semantic-models/{id}/metrics
6. WHEN the user triggers save on Step 6, THE Wizard SHALL serialize security as an object containing rls_rules and column_masking arrays and PUT the object to /semantic-models/{id}/security
7. WHEN any step is saved, THE Wizard SHALL update last_activity_at with the current ISO-8601 timestamp on the model via PUT /semantic-models/{id}
8. WHEN a step save is triggered and no persisted model exists yet, THE Wizard SHALL create the semantic model via POST /semantic-models before saving the sub-resource, and use the returned model id for all subsequent PUT requests
9. IF a PUT request to a sub-resource endpoint fails, THEN THE Wizard SHALL set the step save error state with the error message, stop the save sequence, and preserve the unsaved data in local state so the user can retry without data loss
10. WHILE a step save request is in progress, THE Wizard SHALL indicate a saving state and disable the save trigger to prevent duplicate submissions
