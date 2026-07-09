# Requirements Document

## Introduction

Refactor the pipeline node execution system to use a factory pattern identical to the existing connector factory. This eliminates the NodeClassifier service, the config_resolver service, the code_generator service, and external JSON code template files. Each pipeline component becomes a self-contained class that owns its config schema, code templates for all supported languages, placeholder resolution, condition building, and config-to-code conversion logic. The database stores only configuration — never executable code. Components are auto-registered via decorators and resolved through a central registry with no fallback behavior. All 138 node types defined in node-type-definitions.json must be explicitly registered.

## Glossary

- **Component_Factory**: The module containing the COMPONENT_REGISTRY dict, the @register_component decorator, and the build_component() builder function
- **BasePipelineComponent**: The abstract base class defining the full contract that every pipeline component implementation must satisfy
- **Component_Registry**: A dictionary mapping Node_Type strings to their implementing classes, populated at import time via the @register_component decorator
- **Pipeline_Orchestrator**: The execution engine that loads pipeline drafts, resolves components via the factory, and dispatches code generation and execution
- **Config**: A JSON-serializable dictionary representing the user-configured parameters for a pipeline node, stored in the database
- **Code_Template**: A language-specific string template owned by a component class, used to generate executable code from config values
- **Supported_Language**: One of the target languages for code generation: sql, python, snowpark, snowsql, yaml, or json
- **Node_Type**: A string identifier for a pipeline node (e.g., "transform-pipeline:filter", "ddl:create-table", "source-table:mysql") used as the registry key
- **Config_Schema**: A declarative definition of the fields, types, constraints, and default values that a component's config must satisfy
- **Component_Capabilities**: A dataclass describing what operations, supported pipeline types, and features a specific component supports
- **Component_Category**: A classification string identifying the component's category for both backend execution grouping and frontend UI panel display. The 12 valid categories are: "bridge", "transform", "prepare", "join-parse", "logic", "rules", "ddl-transaction", "action", "report", "semantic-models", "domain-models", "custom". Each component declares its category via get_category() and this same value is used to group components in the frontend "Add Node" sidebar. Note: "bridge" encompasses all source-table nodes, bridge I/O nodes (table-input, table-output, etc.), and load nodes (s3-load)
- **Placeholder_Map**: A dictionary of template variable names to resolved string values, built from a component's config for template interpolation
- **Condition_Builder**: A language-aware expression generator that converts UI config (rule trees, operators) into executable expressions for any target language
- **Default_Config**: The initial configuration values defined in node-type-definitions for a node type, merged with user config at runtime


## Requirements

### Requirement 1: Base Pipeline Component Abstract Class

**User Story:** As a developer, I want a single abstract base class that defines the full pipeline component contract, so that every component implementation is self-contained and consistent.

#### Acceptance Criteria

1. THE BasePipelineComponent SHALL define abstract methods: config_to_code(config, language), code_to_config(code, language), get_config_schema(), get_capabilities(), get_supported_languages(), get_component_type(), get_execution_role(), get_category(), get_default_config(), get_supported_pipeline_types(), and build_placeholders(config, language)
2. WHEN config_to_code is called with a Config dict and a Supported_Language, THE BasePipelineComponent SHALL return a string containing executable code in that language
3. WHEN code_to_config is called with a code string and a Supported_Language, THE BasePipelineComponent SHALL return a Config dict extracted from the code
4. WHEN get_config_schema is called, THE BasePipelineComponent SHALL return a Config_Schema dict describing all fields, their types, required status, and default values
5. WHEN get_capabilities is called, THE BasePipelineComponent SHALL return a Component_Capabilities dataclass describing the component's supported operations
6. WHEN get_category is called, THE BasePipelineComponent SHALL return the Component_Category string that classifies the component for both backend execution grouping and frontend panel display
7. WHEN get_default_config is called, THE BasePipelineComponent SHALL return the Default_Config dict matching the node-type-definitions entry for that component
8. WHEN get_supported_pipeline_types is called, THE BasePipelineComponent SHALL return a list of pipeline types (orchestration, transformation) the component supports
9. WHEN build_placeholders is called with a Config dict and a Supported_Language, THE BasePipelineComponent SHALL return a Placeholder_Map with all template variables resolved for that language
10. FOR ALL valid Config objects, calling config_to_code then code_to_config SHALL produce a Config equivalent to the original (round-trip property)

### Requirement 2: Component Factory with Decorator-Based Registration

**User Story:** As a developer, I want components to auto-register via a decorator so that adding a new component requires only creating a class file with no changes to dispatch logic.

#### Acceptance Criteria

1. THE Component_Factory SHALL maintain a Component_Registry dictionary mapping Node_Type strings to BasePipelineComponent subclasses
2. THE Component_Factory SHALL provide a @register_component(node_type) decorator that adds the decorated class to the Component_Registry at import time
3. THE Component_Factory SHALL provide a build_component(node_type) function that instantiates and returns the registered component for the given Node_Type
4. WHEN build_component is called with a Node_Type that has no registered class and no matching alias, THE Component_Factory SHALL raise a ValueError with a message listing all registered component types
5. THE Component_Factory SHALL NOT implement any fallback or "unknown" resolution behavior
6. WHEN a component class is decorated with @register_component using a Node_Type already present in the Component_Registry, THE Component_Factory SHALL raise a ValueError indicating a duplicate registration
7. THE Component_Factory SHALL maintain a COMPONENT_ALIASES dictionary mapping alternate Node_Type strings to their canonical registered Node_Type
8. WHEN build_component is called with a Node_Type present in COMPONENT_ALIASES, THE Component_Factory SHALL resolve the alias to the canonical type and return the corresponding component
9. THE Component_Factory SHALL provide a get_all_registered_types() function that returns a sorted list of all registered Node_Type strings
10. THE Component_Factory SHALL provide a get_components_by_category(category) function that returns all registered components matching the given Component_Category

### Requirement 3: Elimination of NodeClassifier Service

**User Story:** As a developer, I want to eliminate the NodeClassifier service so that each component is the sole authority on its own classification and execution role.

#### Acceptance Criteria

1. THE BasePipelineComponent SHALL define an abstract method get_execution_role() that returns the execution role string for the component
2. THE Pipeline_Orchestrator SHALL resolve execution roles by calling component.get_execution_role() instead of querying the NodeClassifier
3. THE Component_Factory SHALL NOT depend on the NodeClassifier module or the node_type_definitions database table for runtime dispatch
4. WHEN the Pipeline_Orchestrator needs to determine how to execute a node, THE Pipeline_Orchestrator SHALL call build_component(node_type) and use the returned component's get_execution_role() method
5. THE BasePipelineComponent SHALL NOT use any fallback logic for role resolution — each component explicitly declares its own role

### Requirement 4: Elimination of Config Resolver Service

**User Story:** As a developer, I want to eliminate the config_resolver as a separate service so that each component class owns its own config shape and normalization logic.

#### Acceptance Criteria

1. THE BasePipelineComponent SHALL define a method normalize_config(raw_config) that accepts a raw config dict (with mixed snake_case and camelCase keys) and returns a normalized Config dict
2. WHEN normalize_config is called, THE BasePipelineComponent SHALL convert all keys to the format defined by the component's Config_Schema
3. THE BasePipelineComponent SHALL define a method merge_config(node_data_config, node_config, component_config) that merges multiple config sources in priority order (component_config highest, node_data_config lowest)
4. THE Pipeline_Orchestrator SHALL call component.normalize_config() and component.merge_config() instead of importing the config_resolver module
5. THE BasePipelineComponent SHALL provide a default implementation of normalize_config that converts all keys to snake_case, which subclasses may override

### Requirement 5: Elimination of Code Generator Service

**User Story:** As a developer, I want to eliminate the code_generator service so that each component owns its own template resolution, placeholder building, and code interpolation logic.

#### Acceptance Criteria

1. THE BasePipelineComponent SHALL define an abstract method build_placeholders(config, language) that returns a Placeholder_Map for template interpolation
2. THE BasePipelineComponent SHALL define a method interpolate_template(template, placeholders) that replaces {{placeholder}} tokens in the template with resolved values
3. WHEN config_to_code is called, THE BasePipelineComponent implementation SHALL call build_placeholders() to resolve config values, then interpolate its own template for the requested language
4. THE Pipeline_Orchestrator SHALL NOT import or reference the code_generator module
5. THE BasePipelineComponent SHALL provide a default implementation of interpolate_template using regex-based {{key}} replacement

### Requirement 6: Condition Builder as Component Method

**User Story:** As a developer, I want condition-building logic available as a utility within components so that language-aware expression generation is co-located with the component that uses it.

#### Acceptance Criteria

1. THE BasePipelineComponent SHALL provide a method build_condition(rules, combinator, language) that recursively compiles a rule tree into a condition expression in the target language
2. THE BasePipelineComponent SHALL provide helper methods: column_ref(name, language), literal(value, language), comparison(column, operator, value, language), and case_when(condition, then_val, else_val, alias, language)
3. WHEN build_condition is called with language "sql", THE BasePipelineComponent SHALL produce SQL expressions using standard SQL operators
4. WHEN build_condition is called with language "python", THE BasePipelineComponent SHALL produce pandas-compatible expressions
5. WHEN build_condition is called with language "snowpark", THE BasePipelineComponent SHALL produce Snowpark col/lit/when expressions

### Requirement 7: Code Templates Owned by Component Classes

**User Story:** As a developer, I want each component class to own its code templates for all supported languages so that templates are co-located with the logic that uses them.

#### Acceptance Criteria

1. THE BasePipelineComponent SHALL define an abstract method get_templates() that returns a dictionary mapping each Supported_Language to its code template string
2. WHEN config_to_code is called, THE BasePipelineComponent implementation SHALL use its own internal template for the requested language, not an external JSON file
3. THE Component_Factory module SHALL NOT import or reference the sql-templates.json, python-templates.json, or snowpark-templates.json files
4. WHEN a component does not support a requested Supported_Language, THE BasePipelineComponent SHALL raise a ValueError indicating the unsupported language and listing the component's supported languages

### Requirement 8: Database Stores Only Config

**User Story:** As a developer, I want the database to store only configuration data for pipeline nodes so that executable code is always generated at runtime from the component's templates.

#### Acceptance Criteria

1. THE Pipeline_Orchestrator SHALL persist only Config dicts to the pipeline_components database table, never executable code strings
2. WHEN the Pipeline_Orchestrator needs executable code for a node, THE Pipeline_Orchestrator SHALL call component.config_to_code(stored_config, target_language) at runtime
3. IF a pipeline_components record contains a code field with non-empty content, THEN THE Pipeline_Orchestrator SHALL call component.code_to_config(code, language) to extract the config and store only the resulting Config dict going forward

### Requirement 9: Component Kinds Folder Structure

**User Story:** As a developer, I want each component implementation in its own file within a kinds/ folder so that the codebase is organized identically to the connector pattern.

#### Acceptance Criteria

1. THE Component_Factory module SHALL reside at backend/app/services/pipelines/components/factory.py
2. THE BasePipelineComponent class SHALL reside at backend/app/services/pipelines/components/base.py
3. THE Component_Factory module SHALL contain a wildcard import from a kinds/ subpackage that triggers all component registrations at import time
4. WHEN a new component type is added, THE developer SHALL create a single file in the kinds/ folder containing the component class decorated with @register_component
5. THE kinds/ folder SHALL organize component files by category subfolder: kinds/bridge/, kinds/transform/, kinds/prepare/, kinds/join-parse/, kinds/logic/, kinds/rules/, kinds/ddl-transaction/, kinds/action/, kinds/report/, kinds/semantic-models/, kinds/domain-models/, kinds/custom/

### Requirement 10: Source Table Components (29 node types)

**User Story:** As a developer, I want all 29 source-table node types registered in the factory so that every database and service connector source generates correct code.

#### Acceptance Criteria

1. THE Component_Factory SHALL have registered components for all source-table node types: source-table:mysql, source-table:postgresql, source-table:mssql, source-table:oracle, source-table:mongodb, source-table:snowflake, source-table:bigquery, source-table:redshift, source-table:synapse, source-table:hana, source-table:databricks, source-table:s3, source-table:gcs, source-table:azure-blob, source-table:sftp, source-table:adls, source-table:onedrive, source-table:sharepoint, source-table:smartsheet, source-table:google-sheets, source-table:excel, source-table:kafka, source-table:kinesis, source-table:salesforce, source-table:google-analytics, source-table:hubspot, source-table:stripe, source-table:quickbooks, source-table:rest-api
2. WHEN config_to_code is called on any source-table component, THE component SHALL generate a SELECT statement or connector-specific read operation using the connector, schema, and table from the Config
3. THE source-table components SHALL all return Component_Category "bridge" from get_category()
4. WHEN get_default_config is called on any source-table component, THE component SHALL return a dict containing the "connector" key matching the node-type-definitions entry

### Requirement 11: Transform Pipeline Components (9 node types)

**User Story:** As a developer, I want all transform-pipeline node types registered in the factory so that data transformation operations generate correct multi-language code.

#### Acceptance Criteria

1. THE Component_Factory SHALL have registered components for: transform-pipeline:deduplication, transform-pipeline:null-handling, transform-pipeline:pii-masking, transform-pipeline:aggregation, transform-pipeline:filter, transform-pipeline:rename-columns, transform-pipeline:type-cast, transform-pipeline:pivot, transform-pipeline:unpivot
2. WHEN config_to_code is called on any transform-pipeline component with language "sql", THE component SHALL return valid SQL code
3. WHEN config_to_code is called on any transform-pipeline component with language "python", THE component SHALL return valid Python code using pandas
4. WHEN config_to_code is called on any transform-pipeline component with language "snowpark", THE component SHALL return valid Snowpark Python code
5. THE transform-pipeline components SHALL all return Component_Category "transform" from get_category()
6. WHEN build_placeholders is called on the deduplication component, THE component SHALL resolve key_columns, keep_rule, and dedup_order from the Config

### Requirement 12: Prepare/Transform Components (12 node types)

**User Story:** As a developer, I want all prepare/transform node types registered in the factory so that data preparation operations are self-contained.

#### Acceptance Criteria

1. THE Component_Factory SHALL have registered components for: transform:data-cleansing, transform:data-masking, transform:deduplicate, transform:filter, transform:find-duplicates, transform:generate-rows, transform:limit, transform:multi-column-edit, transform:multi-column-rename, transform:order-by, transform:record-id, transform:reformat
2. WHEN config_to_code is called on any prepare component, THE component SHALL return valid code in the requested Supported_Language
3. THE prepare components SHALL all return Component_Category "prepare" from get_category()
4. WHEN get_config_schema is called on the filter prepare component, THE component SHALL return a schema including filterColumn, filterOperator, and filterValue fields

### Requirement 13: Join and Set Operation Components (8 node types)

**User Story:** As a developer, I want join and set operation components registered in the factory so that multi-input operations are handled consistently.

#### Acceptance Criteria

1. THE Component_Factory SHALL have registered components for: join:join, transform:except, transform:intersect, transform:union, transform:union-by-name, transform:regex, transform:text-to-columns, mapping
2. WHEN config_to_code is called on the join component, THE component SHALL use the joinType, leftKey, and rightKey from the Config to generate the join code
3. WHEN get_default_config is called on the join component, THE component SHALL return {"joinType": "inner", "leftKey": "", "rightKey": ""}
4. THE join and set operation components SHALL all return Component_Category "join-parse" from get_category()
5. WHEN get_config_schema is called on the mapping component, THE component SHALL return a schema including mappingConfig with sourceSchema, targetSchema, and mappings fields

### Requirement 14: Logic and Control Flow Components (12 node types)

**User Story:** As a developer, I want all logic components registered in the factory so that orchestration control flow is handled by self-contained component classes.

#### Acceptance Criteria

1. THE Component_Factory SHALL have registered components for: logic:and, logic:or, logic:if, logic:start, logic:retry, logic:end-failure, logic:end-success, logic:file-iterator, logic:fixed-iterator, logic:state-table-iterator, logic:loop-iterator, logic:table-iterator
2. WHEN get_execution_role is called on any logic component, THE component SHALL return "logic"
3. WHEN get_category is called on any logic component, THE component SHALL return "logic"
4. WHEN config_to_code is called on the if-condition component, THE component SHALL generate a conditional expression using the logic_condition from the Config
5. WHEN config_to_code is called on the start component, THE component SHALL generate a pipeline entry point marker

### Requirement 15: DDL Components (8 node types)

**User Story:** As a developer, I want all DDL components registered in the factory so that schema operations generate correct DDL statements.

#### Acceptance Criteria

1. THE Component_Factory SHALL have registered components for: ddl:create-table, ddl:alter-table, ddl:create-external-table, ddl:create-stream, ddl:delete-tables, ddl:refresh-external-table, ddl:sql-script, ddl:truncate-table
2. WHEN config_to_code is called on any DDL component with language "sql", THE component SHALL return a valid DDL statement
3. WHEN get_category is called on any DDL component, THE component SHALL return "ddl-transaction"
4. WHEN get_default_config is called on any DDL component, THE component SHALL return a dict containing the "subtype" key matching the node-type-definitions entry
5. WHEN config_to_code is called on the create-table component, THE component SHALL generate a CREATE TABLE statement using schema, table name, column definitions, and optional clauses from the Config

### Requirement 16: Transaction Components (3 node types)

**User Story:** As a developer, I want transaction components registered in the factory so that transaction control operations are self-contained.

#### Acceptance Criteria

1. THE Component_Factory SHALL have registered components for: transaction:begin, transaction:commit, transaction:rollback
2. WHEN config_to_code is called on the begin component with language "sql", THE component SHALL generate a BEGIN TRANSACTION statement with the isolation level from the Config
3. WHEN get_category is called on any transaction component, THE component SHALL return "ddl-transaction"
4. WHEN get_default_config is called on any transaction component, THE component SHALL return a dict containing the "subtype" key (begin, commit, or rollback)

### Requirement 17: Action Components (18 node types)

**User Story:** As a developer, I want all action node types registered in the factory so that side-effect operations and integrations are encapsulated in their own classes.

#### Acceptance Criteria

1. THE Component_Factory SHALL have registered components for: custom:alter-warehouse, custom:assert-external-table, custom:assert-state-variables, custom:assert-table, custom:azure-queue-message, custom:cloud-pubsub, custom:cloudwatch-publish, custom:create-file-format, custom:print-variables, custom:python-pushdown, custom:run-orchestration, custom:run-shared-pipeline, custom:run-transformation, custom:send-email, custom:sns-message, custom:sqs-message, custom:update-state, custom:webhook-post
2. WHEN get_category is called on any action component, THE component SHALL return "action"
3. WHEN get_default_config is called on any action component, THE component SHALL return a dict containing the "action" key matching the node-type-definitions entry
4. WHEN config_to_code is called on the run-transformation component, THE component SHALL generate a pipeline invocation call using the pipeline_id from the Config

### Requirement 18: Report Components (4 node types)

**User Story:** As a developer, I want report and visualization components registered in the factory so that reporting nodes are self-contained.

#### Acceptance Criteria

1. THE Component_Factory SHALL have registered components for: custom:email-report, custom:powerbi-write, custom:tableau-write, custom:visualize
2. WHEN get_category is called on any report component, THE component SHALL return "report"

### Requirement 32: Custom Utility Components (10 node types)

**User Story:** As a developer, I want custom utility components registered in the factory so that general-purpose nodes are self-contained.

#### Acceptance Criteria

1. THE Component_Factory SHALL have registered components for: custom:condition, custom:directory, custom:dynamic-input, custom:macro, custom:pipeline, custom:rest-api, custom:run-stored-procedure, custom:script, custom:sql-statement, custom:todo
2. WHEN get_category is called on any custom utility component, THE component SHALL return "custom"

### Requirement 19: Semantic Model and Domain Model Components (13 node types)

**User Story:** As a developer, I want semantic model and domain model components registered in the factory so that data modeling nodes are self-contained.

#### Acceptance Criteria

1. THE Component_Factory SHALL have registered components for: semantic-model:core-patient-schema, semantic-model:global-invoice, semantic-model:inventory-ledger, semantic-model:customer-dimension, semantic-model:sales-fact, domain-model:healthcare, domain-model:insurance, domain-model:manufacturing, domain-model:retail, domain-model:finance, domain-model:logistics, domain-model:energy, domain-model:telecommunications
2. WHEN get_category is called on any semantic-model component, THE component SHALL return "semantic-models"
3. WHEN get_category is called on any domain-model component, THE component SHALL return "domain-models"
4. WHEN get_default_config is called on a semantic-model component, THE component SHALL return a dict containing "modelId" and "version" keys
5. WHEN get_default_config is called on a domain-model component, THE component SHALL return a dict containing the "industry" key

### Requirement 20: Rules Components (6 node types)

**User Story:** As a developer, I want all rules components registered in the factory so that data quality and compliance operations are self-contained.

#### Acceptance Criteria

1. THE Component_Factory SHALL have registered components for: rules:validation-rule, rules:business-rule, rules:quality-check, rules:compliance-rule, rules:schema-validation, rules:error-handler
2. WHEN get_category is called on any rules component, THE component SHALL return "rules"
3. WHEN get_default_config is called on any rules component, THE component SHALL return a dict containing "ruleSet" and "failAction" keys matching the node-type-definitions entry
4. WHEN config_to_code is called on any rules component, THE component SHALL return code that evaluates the rule conditions defined in the Config

### Requirement 21: Bridge Components (35 node types)

**User Story:** As a developer, I want all bridge components (source-table I/O, table I/O, and load nodes) registered in the factory under the bridge category so that all data ingress/egress nodes are grouped together.

#### Acceptance Criteria

1. THE Component_Factory SHALL have registered components for: table-input, multi-table-input, table-output, rewrite-table, table-update, s3-load
2. WHEN get_category is called on any bridge component (including table-input, multi-table-input, table-output, rewrite-table, table-update, and s3-load), THE component SHALL return "bridge"
3. WHEN config_to_code is called on the table-input component, THE component SHALL generate a SELECT statement using the database, schema, table, and columns from the Config
4. WHEN get_default_config is called on the table-output component, THE component SHALL return a dict containing warehouse, database, schema, table, write_mode, and other fields matching the node-type-definitions entry
5. WHEN config_to_code is called on the s3-load component with language "sql", THE component SHALL generate a COPY INTO statement using the database, schema, target table, stage name, file format, and options from the Config
6. WHEN get_default_config is called on the s3-load component, THE component SHALL return the full default config including stageName, s3Prefix, pattern, fileType, compression, and all load options matching the node-type-definitions entry
7. WHEN the s3-load Config contains credential placeholders (AWS_KEY_ID, AWS_SECRET_KEY), THE component SHALL include them in the generated COPY INTO statement without exposing actual secret values

### Requirement 23: Pipeline Orchestrator Integration (Run Mode)

**User Story:** As a developer, I want the pipeline orchestrator to use the component factory exclusively for full execution so that the execution flow is simplified and the old dispatch map is eliminated.

#### Acceptance Criteria

1. THE Pipeline_Orchestrator SHALL call build_component(node_type) for each node in the pipeline draft to obtain the component instance
2. THE Pipeline_Orchestrator SHALL call component.merge_config(node_data_config, node_config, component_config) to combine all config sources
3. THE Pipeline_Orchestrator SHALL call component.normalize_config(merged_config) to normalize the merged config
4. THE Pipeline_Orchestrator SHALL call component.config_to_code(normalized_config, target_language) to generate executable code
5. THE Pipeline_Orchestrator SHALL send the generated code to the runtime provider for execution
6. THE Pipeline_Orchestrator SHALL NOT import or reference the NODE_EXECUTOR_MAP, NodeClassifier, config_resolver, or code_generator modules
7. THE Pipeline_Orchestrator SHALL use component.get_supported_pipeline_types() to validate that a node is allowed in the current pipeline type (orchestration or transformation)
8. THE Pipeline_Orchestrator SHALL process nodes in topological order derived from the pipeline draft's connections

### Requirement 26: Dry Run Mode Integration

**User Story:** As a developer, I want the dry run mode to use the component factory so that validation generates code via the same path as execution without side effects.

#### Acceptance Criteria

1. WHEN the Pipeline_Orchestrator executes in dry_run mode, THE Pipeline_Orchestrator SHALL call build_component(node_type) and component.config_to_code() for each node identically to run mode
2. WHEN the Pipeline_Orchestrator executes in dry_run mode, THE Pipeline_Orchestrator SHALL pass the generated code to the runtime provider's validate_query() method instead of execute_query()
3. WHEN the Pipeline_Orchestrator executes in dry_run mode, THE Pipeline_Orchestrator SHALL NOT send any code to the runtime for execution
4. THE BasePipelineComponent SHALL define a method validate_config(config) that returns a list of validation errors without generating code
5. WHEN validate_config is called, THE BasePipelineComponent SHALL check the config against the Config_Schema and return field-level errors for missing required fields, invalid types, or constraint violations

### Requirement 27: Code Generation API Endpoint Integration

**User Story:** As a developer, I want the code generation REST API endpoint to use the component factory so that the /code-generation route produces code via the same path as execution.

#### Acceptance Criteria

1. THE code generation router SHALL call build_component(node_type) to obtain the component instance
2. THE code generation router SHALL call component.config_to_code(config, language) for each requested language to produce the code output
3. THE code generation router SHALL NOT import or reference the code_generator module's generate_code function
4. WHEN the code generation endpoint receives a request with node_type, config, and label, THE router SHALL use the component factory to generate code for all supported languages and return a LanguageMap response

### Requirement 28: Temporal Pipeline Service Integration

**User Story:** As a developer, I want the Temporal pipeline service to use the component factory so that source node resolution, code generation, and config merging all go through the unified component path.

#### Acceptance Criteria

1. THE Temporal pipeline service SHALL call build_component(node_type) to resolve source nodes instead of using the NodeClassifier
2. THE Temporal pipeline service SHALL call component.get_execution_role() to determine if a node is a source, transform, bridge, or other role
3. THE Temporal pipeline service SHALL call component.merge_config() and component.config_to_code() instead of importing config_resolver and code_generator
4. THE Temporal pipeline service SHALL NOT import or reference the NodeClassifier, config_resolver, or code_generator modules
5. WHEN the Temporal pipeline service needs to regenerate code for a node (e.g., when templates contain unresolved placeholders), THE service SHALL call component.config_to_code(merged_config, target_language)

### Requirement 29: Sub-Pipeline Inliner Integration

**User Story:** As a developer, I want the sub-pipeline inliner to use the component factory so that inlined node code generation uses the same path as direct execution.

#### Acceptance Criteria

1. THE sub_pipeline_inliner module SHALL call build_component(node_type) and component.config_to_code() to generate code for inlined nodes
2. THE sub_pipeline_inliner module SHALL NOT import or reference the code_generator module

### Requirement 30: Code Merger Service Integration

**User Story:** As a developer, I want the code merger service to use the component factory so that merged pipeline code is always generated from config at merge time rather than reading stored code.

#### Acceptance Criteria

1. THE CodeMergerService SHALL call build_component(node_type) for each node in topological order
2. THE CodeMergerService SHALL call component.config_to_code(component_config, target_language) to generate code for each node instead of reading the code field from PipelineComponent records
3. THE CodeMergerService SHALL concatenate the generated code segments in topological order with the configured delimiter

### Requirement 31: Pipeline Type Validation via Components

**User Story:** As a developer, I want pipeline type validation to use component metadata so that the allowed node type lists are derived from component registrations rather than hardcoded sets.

#### Acceptance Criteria

1. THE Pipeline_Orchestrator SHALL validate pipeline type constraints by calling component.get_supported_pipeline_types() for each node
2. IF a node's component returns a supported_pipeline_types list that does not include the current pipeline type, THEN THE Pipeline_Orchestrator SHALL raise a ValueError indicating the node is not allowed in that pipeline type
3. THE Pipeline_Orchestrator SHALL NOT maintain hardcoded ORCHESTRATION_ALLOWED_NODE_TYPES or TRANSFORMATION_ALLOWED_NODE_TYPES sets

### Requirement 24: Complete Node Type Coverage Validation

**User Story:** As a developer, I want a validation mechanism that ensures all 138 node types from node-type-definitions.json are registered in the factory so that no node type is accidentally omitted.

#### Acceptance Criteria

1. THE Component_Factory SHALL provide a validate_coverage(node_type_definitions) function that accepts the list of node type definitions and returns any unregistered node types
2. WHEN validate_coverage is called, THE Component_Factory SHALL compare all active node_type values from the definitions against the Component_Registry and COMPONENT_ALIASES
3. IF any active node type is not found in either the Component_Registry or COMPONENT_ALIASES, THEN THE validate_coverage function SHALL return those missing types as a list
4. THE Component_Factory SHALL register exactly 138 node types (via direct registration or aliases) matching all entries in node-type-definitions.json

### Requirement 25: Component Metadata Preservation

**User Story:** As a developer, I want each component to expose its metadata (label, description, icon, sort_order) so that the UI can render node palettes without querying the database.

#### Acceptance Criteria

1. THE BasePipelineComponent SHALL define methods get_label(), get_description(), and get_icon() that return the component's display metadata
2. WHEN get_label is called, THE BasePipelineComponent SHALL return the human-readable label matching the node-type-definitions entry
3. WHEN get_description is called, THE BasePipelineComponent SHALL return the description string matching the node-type-definitions entry
4. THE Component_Factory SHALL provide a get_node_palette() function that returns all registered components grouped by Component_Category with their metadata, matching the panel grouping used by the frontend "Add Node" sidebar
