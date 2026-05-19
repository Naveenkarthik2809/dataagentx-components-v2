# Requirements Document

## Introduction

This feature implements a fully functional "Run Transformation" pipeline execution system. A Run Transformation pipeline contains only transformation nodes (no sources or destinations). Column names referenced in transformation SQL are parameterized using `{{variable_name}}` syntax. These variables are defined in the pipeline project's `settings.parameters` object and resolved by the template engine at execution time. The feature spans both frontend (variable management UI, variable resolution during expansion) and backend (API support for reading/writing parameters within settings).

## Glossary

- **Pipeline_Project**: A workspace-scoped container that groups related pipelines, stored in the `pipeline_projects` table with a `settings` JSONB column.
- **Run_Transformation_Node**: A custom canvas node with `action: "run-transformation"` that references a transformation pipeline via `transformationPipelineId`.
- **Transformation_Pipeline**: A pipeline composed exclusively of transform-type nodes, containing no source or destination nodes.
- **Pipeline_Variable**: A named parameter stored in `settings.parameters` on a Pipeline_Project, consisting of a name and a default value.
- **Template_Engine**: The frontend module that resolves `{{placeholder}}` tokens in code templates using node configuration and pipeline variables.
- **Variable_Panel**: A dedicated UI form within pipeline project settings where users define, edit, and delete Pipeline_Variables.
- **Settings_Parameters**: The `parameters` key nested inside the `settings` JSONB column on the `pipeline_projects` table, holding a dictionary of variable name-value pairs.
- **Workspace_Store**: The Zustand store managing pipeline canvas state, node expansion, and execution orchestration.
- **Pipeline_Projects_API**: The FastAPI router providing CRUD endpoints for pipeline projects at `/pipeline-projects`.

## Requirements

### Requirement 1: Variable Storage in Pipeline Project Settings

**User Story:** As a pipeline developer, I want to define named variables with default values on my pipeline project, so that transformation SQL can reference dynamic column names without hardcoding them.

#### Acceptance Criteria

1. THE Pipeline_Project SHALL store Pipeline_Variables as key-value pairs within the `settings.parameters` path of the existing `settings` JSONB column.
2. WHEN a Pipeline_Project is created without explicit parameters, THE Pipeline_Project SHALL initialize `settings.parameters` as an empty object.
3. THE Pipeline_Project SHALL support Pipeline_Variable values of type string.
4. WHEN a Pipeline_Variable name contains characters outside `[a-zA-Z0-9_]`, THE Pipeline_Project SHALL reject the variable name with a validation error.
5. THE Pipeline_Project SHALL allow a maximum of 100 Pipeline_Variables per project.

### Requirement 2: Backend API for Variable Management

**User Story:** As a frontend application, I want to read and update pipeline variables through the existing pipeline project API, so that variable definitions persist across sessions.

#### Acceptance Criteria

1. WHEN the frontend sends a PUT request to update a Pipeline_Project with a `settings.parameters` payload, THE Pipeline_Projects_API SHALL persist the parameters within the settings JSONB column.
2. WHEN the frontend sends a GET request for a Pipeline_Project, THE Pipeline_Projects_API SHALL return the full `settings` object including the `parameters` key in the response.
3. WHEN the frontend sends a partial update to `settings`, THE Pipeline_Projects_API SHALL merge the update with existing settings rather than replacing the entire settings object.
4. IF the `settings.parameters` payload contains a variable name with invalid characters, THEN THE Pipeline_Projects_API SHALL return a 422 validation error with a descriptive message.

### Requirement 3: Frontend Variable Management Panel

**User Story:** As a pipeline developer, I want a dedicated UI panel to define and manage pipeline variables, so that I can configure column name mappings without editing raw JSON.

#### Acceptance Criteria

1. THE Variable_Panel SHALL display within the pipeline project settings area.
2. THE Variable_Panel SHALL render each Pipeline_Variable as an editable row with a name field and a value field.
3. WHEN the user clicks an "Add Variable" button, THE Variable_Panel SHALL append a new empty row for variable entry.
4. WHEN the user removes a variable row, THE Variable_Panel SHALL delete that Pipeline_Variable from the local state.
5. WHEN the user saves the Variable_Panel, THE Variable_Panel SHALL send the updated `settings.parameters` to the Pipeline_Projects_API via a PUT request.
6. WHEN the Variable_Panel loads, THE Variable_Panel SHALL fetch the current Pipeline_Project and populate existing Pipeline_Variables from `settings.parameters`.
7. IF a variable name field is empty or contains invalid characters on save, THEN THE Variable_Panel SHALL display an inline validation error and prevent submission.

### Requirement 4: Template Engine Variable Resolution

**User Story:** As a pipeline developer, I want `{{variable_name}}` placeholders in my transformation SQL to resolve to the values defined in my pipeline project's parameters, so that column names are dynamically injected at execution time.

#### Acceptance Criteria

1. WHEN the Template_Engine resolves placeholders for a node within a Transformation_Pipeline, THE Template_Engine SHALL replace `{{variable_name}}` tokens with matching values from Settings_Parameters.
2. WHEN a `{{variable_name}}` token has no matching Pipeline_Variable in Settings_Parameters, THE Template_Engine SHALL leave the token unresolved as the literal string `{{variable_name}}`.
3. THE Template_Engine SHALL resolve Pipeline_Variables after resolving node-config placeholders, giving node-config values precedence over Pipeline_Variables when names collide.
4. THE Template_Engine SHALL resolve Pipeline_Variables across all supported languages (SQL, Python, YAML, JSON, SnowSQL).

### Requirement 5: Run Transformation Node Expansion with Variables

**User Story:** As a pipeline developer, I want the Run Transformation execution flow to pass pipeline variables to the expanded transformation nodes, so that variable placeholders resolve correctly during execution.

#### Acceptance Criteria

1. WHEN the Workspace_Store expands a Run_Transformation_Node, THE Workspace_Store SHALL retrieve the Settings_Parameters from the parent Pipeline_Project.
2. WHEN the Workspace_Store generates code for expanded transformation nodes, THE Workspace_Store SHALL pass Settings_Parameters to the Template_Engine for placeholder resolution.
3. WHEN a Transformation_Pipeline is executed via a Run_Transformation_Node, THE Workspace_Store SHALL resolve all `{{variable_name}}` tokens in the generated code before creating execution tasks.
4. IF the parent Pipeline_Project has no Settings_Parameters defined, THEN THE Workspace_Store SHALL proceed with expansion using an empty parameters object, leaving unmatched tokens unresolved.

### Requirement 6: Transformation Pipeline Validation

**User Story:** As a pipeline developer, I want the system to validate that a referenced transformation pipeline contains only transform nodes, so that execution does not fail due to incompatible node types.

#### Acceptance Criteria

1. WHEN the Workspace_Store expands a Run_Transformation_Node, THE Workspace_Store SHALL verify that the referenced Transformation_Pipeline contains only transform-type nodes and start nodes.
2. IF the referenced Transformation_Pipeline contains source or destination nodes, THEN THE Workspace_Store SHALL emit a validation error and prevent execution.
3. WHEN a user selects a pipeline for the `transformationPipelineId` field, THE Run_Transformation_Node configuration SHALL only list pipelines of type "transformation".
