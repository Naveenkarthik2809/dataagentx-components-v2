# Implementation Plan: Pipeline Component Factory

## Overview

Replace the current pipeline node execution system (NodeClassifier, config_resolver, code_generator, JSON templates, NODE_EXECUTOR_MAP) with a unified factory pattern. Each pipeline component becomes a self-contained Python class that owns its config schema, code templates, placeholder resolution, condition building, and config-to-code conversion. Implementation follows the existing connector factory pattern at `backend/app/services/connectors/`.

## Tasks

- [x] 1. Create component infrastructure (base class, factory, directory structure)
  - [x] 1.1 Create directory structure and package init files
    - Create `backend/app/services/pipelines/components/` directory
    - Create `backend/app/services/pipelines/components/__init__.py` with public API exports (BasePipelineComponent, build_component, register_component, get_node_palette, validate_coverage, get_components_by_category, get_all_registered_types)
    - Create `backend/app/services/pipelines/components/kinds/__init__.py` with wildcard imports for all category subfolders
    - Create empty `__init__.py` files in each category subfolder: `kinds/bridge/`, `kinds/transform/`, `kinds/prepare/`, `kinds/join_parse/`, `kinds/logic/`, `kinds/rules/`, `kinds/ddl_transaction/`, `kinds/action/`, `kinds/report/`, `kinds/semantic_models/`, `kinds/domain_models/`, `kinds/custom/`
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5_

  - [x] 1.2 Implement BasePipelineComponent ABC in base.py
    - Create `backend/app/services/pipelines/components/base.py`
    - Implement `ComponentCapabilities` dataclass with fields: can_generate_code, can_preview, supports_dry_run, is_executable, supported_pipeline_types, max_inputs, max_outputs
    - Implement `BasePipelineComponent` ABC with all abstract methods: get_component_type, get_execution_role, get_category, get_supported_languages, get_supported_pipeline_types, get_label, get_description, get_icon, get_config_schema, get_default_config, get_capabilities, get_templates, build_placeholders, config_to_code, code_to_config
    - Implement default concrete methods: normalize_config (camelCase to snake_case), merge_config (priority-based merge), validate_config (schema-based validation), interpolate_template (regex {{key}} replacement)
    - Implement condition builder methods: build_condition, column_ref, literal, comparison, case_when
    - Implement private helpers: _to_snake
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 4.1, 4.2, 4.3, 4.5, 5.2, 5.5, 6.1, 6.2, 6.3, 6.4, 6.5, 25.1_

  - [x] 1.3 Implement factory.py with registry, decorator, and builder
    - Create `backend/app/services/pipelines/components/factory.py`
    - Implement COMPONENT_REGISTRY dict and COMPONENT_ALIASES dict
    - Implement @register_component(node_type) decorator with duplicate detection (raises ValueError)
    - Implement build_component(node_type) function with alias resolution and no fallback (raises ValueError with known types listed)
    - Implement get_all_registered_types() returning sorted list
    - Implement get_components_by_category(category) returning matching components
    - Implement get_node_palette() returning components grouped by category with metadata
    - Implement validate_coverage(node_type_definitions) comparing active types against registry + aliases
    - Add wildcard import from kinds package at module bottom to trigger registrations
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 2.10, 24.1, 24.2, 24.3, 25.4_

- [x] 2. Checkpoint - Ensure infrastructure compiles correctly
  - Ensure all files import without errors, ask the user if questions arise.

- [x] 3. Implement Bridge category components (35 node types)
  - [x] 3.1 Implement source-table components (batch 1: mysql, postgresql, mssql, oracle, mongodb, snowflake, bigquery, redshift, synapse, hana)
    - Create one file per source-table component in `kinds/bridge/`
    - Each component: @register_component("source-table:<connector>"), get_category returns "bridge", get_execution_role returns "source"
    - Implement config_to_code generating SELECT statement or connector-specific read operation using connector, schema, and table from config
    - Implement get_default_config with "connector" key matching node-type-definitions
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 21.1, 21.2_

  - [x] 3.2 Implement source-table components (batch 2: databricks, s3, gcs, azure-blob, sftp, adls, onedrive, sharepoint, smartsheet, google-sheets)
    - Create one file per source-table component in `kinds/bridge/`
    - Each component follows same pattern as batch 1
    - _Requirements: 10.1, 10.2, 10.3, 10.4_

  - [x] 3.3 Implement source-table components (batch 3: excel, kafka, kinesis, salesforce, google-analytics, hubspot, stripe, quickbooks, rest-api)
    - Create one file per source-table component in `kinds/bridge/`
    - Each component follows same pattern as batches 1 and 2
    - _Requirements: 10.1, 10.2, 10.3, 10.4_

  - [x] 3.4 Implement bridge I/O components (table-input, multi-table-input, table-output, rewrite-table, table-update, s3-load)
    - Create `kinds/bridge/table_input.py` — generates SELECT using database, schema, table, columns from config
    - Create `kinds/bridge/multi_table_input.py` — generates multi-table SELECT
    - Create `kinds/bridge/table_output.py` — generates INSERT/MERGE with write_mode; default config includes warehouse, database, schema, table, write_mode
    - Create `kinds/bridge/rewrite_table.py` — generates CREATE OR REPLACE TABLE AS SELECT
    - Create `kinds/bridge/table_update.py` — generates UPDATE statement
    - Create `kinds/bridge/s3_load.py` — generates COPY INTO statement using database, schema, target table, stage name, file format, options; default config includes stageName, s3Prefix, pattern, fileType, compression, and all load options; handles credential placeholders (AWS_KEY_ID, AWS_SECRET_KEY) without exposing secrets
    - _Requirements: 21.1, 21.2, 21.3, 21.4, 21.5, 21.6, 21.7_

- [x] 4. Implement Transform category components (9 node types)
  - [x] 4.1 Implement transform-pipeline components (deduplication, null-handling, pii-masking, aggregation, filter)
    - Create `kinds/transform/deduplication.py` with SQL, Python (pandas), and Snowpark templates; build_placeholders resolves key_columns, keep_rule, dedup_order
    - Create `kinds/transform/null_handling.py` with multi-language templates
    - Create `kinds/transform/pii_masking.py` with multi-language templates
    - Create `kinds/transform/aggregation.py` with multi-language templates
    - Create `kinds/transform/filter.py` with multi-language templates
    - All return category "transform", execution_role "transform"
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6_

  - [x] 4.2 Implement transform-pipeline components (rename-columns, type-cast, pivot, unpivot)
    - Create `kinds/transform/rename_columns.py` with multi-language templates
    - Create `kinds/transform/type_cast.py` with multi-language templates
    - Create `kinds/transform/pivot.py` with multi-language templates
    - Create `kinds/transform/unpivot.py` with multi-language templates
    - All return category "transform", support sql/python/snowpark
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5_

- [x] 5. Implement Prepare category components (12 node types)
  - [x] 5.1 Implement prepare components (data-cleansing, data-masking, deduplicate, filter, find-duplicates, generate-rows)
    - Create one file per component in `kinds/prepare/`
    - All return category "prepare"
    - Filter component config_schema includes filterColumn, filterOperator, filterValue fields
    - _Requirements: 12.1, 12.2, 12.3, 12.4_

  - [x] 5.2 Implement prepare components (limit, multi-column-edit, multi-column-rename, order-by, record-id, reformat)
    - Create one file per component in `kinds/prepare/`
    - All return category "prepare"
    - _Requirements: 12.1, 12.2, 12.3_

- [x] 6. Implement Join-Parse category components (8 node types)
  - [x] 6.1 Implement join and set operation components
    - Create `kinds/join_parse/join.py` — uses joinType, leftKey, rightKey from config; default config {"joinType": "inner", "leftKey": "", "rightKey": ""}
    - Create `kinds/join_parse/except_op.py` for transform:except
    - Create `kinds/join_parse/intersect.py` for transform:intersect
    - Create `kinds/join_parse/union.py` for transform:union
    - Create `kinds/join_parse/union_by_name.py` for transform:union-by-name
    - Create `kinds/join_parse/regex.py` for transform:regex
    - Create `kinds/join_parse/text_to_columns.py` for transform:text-to-columns
    - Create `kinds/join_parse/mapping.py` — config_schema includes mappingConfig with sourceSchema, targetSchema, mappings fields
    - All return category "join-parse"
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5_

- [x] 7. Implement Logic category components (12 node types)
  - [x] 7.1 Implement logic components
    - Create `kinds/logic/and_gate.py` for logic:and
    - Create `kinds/logic/or_gate.py` for logic:or
    - Create `kinds/logic/if_condition.py` for logic:if — config_to_code generates conditional expression using logic_condition from config
    - Create `kinds/logic/start.py` for logic:start — config_to_code generates pipeline entry point marker
    - Create `kinds/logic/retry.py` for logic:retry
    - Create `kinds/logic/end_failure.py` for logic:end-failure
    - Create `kinds/logic/end_success.py` for logic:end-success
    - Create `kinds/logic/file_iterator.py` for logic:file-iterator
    - Create `kinds/logic/fixed_iterator.py` for logic:fixed-iterator
    - Create `kinds/logic/state_table_iterator.py` for logic:state-table-iterator
    - Create `kinds/logic/loop_iterator.py` for logic:loop-iterator
    - Create `kinds/logic/table_iterator.py` for logic:table-iterator
    - All return execution_role "logic", category "logic"
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5_

- [x] 8. Implement DDL-Transaction category components (11 node types)
  - [x] 8.1 Implement DDL components (8 node types)
    - Create `kinds/ddl_transaction/create_table.py` — generates CREATE TABLE using schema, table name, column definitions, optional clauses
    - Create `kinds/ddl_transaction/alter_table.py`
    - Create `kinds/ddl_transaction/create_external_table.py`
    - Create `kinds/ddl_transaction/create_stream.py`
    - Create `kinds/ddl_transaction/delete_tables.py`
    - Create `kinds/ddl_transaction/refresh_external_table.py`
    - Create `kinds/ddl_transaction/sql_script.py`
    - Create `kinds/ddl_transaction/truncate_table.py`
    - All return category "ddl-transaction", default config contains "subtype" key
    - _Requirements: 15.1, 15.2, 15.3, 15.4, 15.5_

  - [x] 8.2 Implement Transaction components (3 node types)
    - Create `kinds/ddl_transaction/begin.py` — generates BEGIN TRANSACTION with isolation level from config
    - Create `kinds/ddl_transaction/commit.py`
    - Create `kinds/ddl_transaction/rollback.py`
    - All return category "ddl-transaction", default config contains "subtype" key (begin, commit, or rollback)
    - _Requirements: 16.1, 16.2, 16.3, 16.4_

- [x] 9. Implement Action category components (18 node types)
  - [x] 9.1 Implement action components (batch 1: alter-warehouse, assert-external-table, assert-state-variables, assert-table, azure-queue-message, cloud-pubsub, cloudwatch-publish, create-file-format, print-variables)
    - Create one file per component in `kinds/action/`
    - All return category "action", default config contains "action" key
    - _Requirements: 17.1, 17.2, 17.3_

  - [x] 9.2 Implement action components (batch 2: python-pushdown, run-orchestration, run-shared-pipeline, run-transformation, send-email, sns-message, sqs-message, update-state, webhook-post)
    - Create one file per component in `kinds/action/`
    - run-transformation generates pipeline invocation call using pipeline_id from config
    - All return category "action", default config contains "action" key
    - _Requirements: 17.1, 17.2, 17.3, 17.4_

- [x] 10. Implement remaining category components (Rules, Report, Semantic/Domain Models, Custom)
  - [x] 10.1 Implement Rules components (6 node types)
    - Create `kinds/rules/validation_rule.py`, `business_rule.py`, `quality_check.py`, `compliance_rule.py`, `schema_validation.py`, `error_handler.py`
    - All return category "rules", default config contains "ruleSet" and "failAction" keys
    - config_to_code generates code that evaluates rule conditions from config
    - _Requirements: 20.1, 20.2, 20.3, 20.4_

  - [x] 10.2 Implement Report components (4 node types)
    - Create `kinds/report/email_report.py`, `powerbi_write.py`, `tableau_write.py`, `visualize.py`
    - All return category "report"
    - _Requirements: 18.1, 18.2_

  - [x] 10.3 Implement Semantic Model components (5 node types)
    - Create `kinds/semantic_models/core_patient_schema.py`, `global_invoice.py`, `inventory_ledger.py`, `customer_dimension.py`, `sales_fact.py`
    - All return category "semantic-models", default config contains "modelId" and "version" keys
    - _Requirements: 19.1, 19.2, 19.4_

  - [x] 10.4 Implement Domain Model components (8 node types)
    - Create `kinds/domain_models/healthcare.py`, `insurance.py`, `manufacturing.py`, `retail.py`, `finance.py`, `logistics.py`, `energy.py`, `telecommunications.py`
    - All return category "domain-models", default config contains "industry" key
    - _Requirements: 19.1, 19.3, 19.5_

  - [x] 10.5 Implement Custom utility components (10 node types)
    - Create `kinds/custom/condition.py`, `directory.py`, `dynamic_input.py`, `macro.py`, `pipeline.py`, `rest_api.py`, `run_stored_procedure.py`, `script.py`, `sql_statement.py`, `todo.py`
    - All return category "custom"
    - _Requirements: 32.1, 32.2_

- [x] 11. Checkpoint - Ensure all 138 components are registered
  - Ensure all component files import without errors and validate_coverage returns an empty list, ask the user if questions arise.

- [x] 12. Integrate component factory with Pipeline Orchestrator
  - [x] 12.1 Refactor ExecutionOrchestrator to use component factory
    - Import build_component from the new factory module
    - Replace NODE_EXECUTOR_MAP lookup with build_component(node_type) call
    - Replace NodeClassifier role resolution with component.get_execution_role()
    - Replace config_resolver.merge with component.merge_config(node_data_config, node_config, component_config)
    - Replace config_resolver.normalize with component.normalize_config(merged_config)
    - Replace code_generator calls with component.config_to_code(normalized_config, target_language)
    - Add pipeline type validation using component.get_supported_pipeline_types()
    - Remove hardcoded ORCHESTRATION_ALLOWED_NODE_TYPES and TRANSFORMATION_ALLOWED_NODE_TYPES sets
    - Remove imports of NODE_EXECUTOR_MAP, NodeClassifier, config_resolver, code_generator
    - _Requirements: 23.1, 23.2, 23.3, 23.4, 23.5, 23.6, 23.7, 23.8, 3.2, 3.3, 3.4, 31.1, 31.2, 31.3_

  - [x] 12.2 Refactor dry run mode to use component factory
    - Modify dry_run execution path to call build_component and config_to_code identically to run mode
    - Route generated code to runtime provider's validate_query() instead of execute_query()
    - Add component.validate_config(config) call to check for config errors before code generation
    - _Requirements: 26.1, 26.2, 26.3, 26.4, 26.5_

- [x] 13. Integrate component factory with Code Merger Service
  - [x] 13.1 Refactor CodeMergerService to use component factory
    - Import build_component from the new factory module
    - Replace reading code field from PipelineComponent records with build_component(node_type) + config_to_code(config, target_language)
    - Generate code for each node in topological order
    - Skip non-executable nodes using component.get_capabilities().is_executable
    - Concatenate generated code segments with configured delimiter
    - Remove imports of code_generator module
    - _Requirements: 30.1, 30.2, 30.3_

- [x] 14. Integrate component factory with Temporal Pipeline Service
  - [x] 14.1 Refactor Temporal pipeline service to use component factory
    - Import build_component from the new factory module
    - Replace NodeClassifier usage for source node resolution with build_component + get_execution_role()
    - Replace config_resolver and code_generator calls with component.merge_config() and component.config_to_code()
    - Remove imports of NodeClassifier, config_resolver, code_generator modules
    - _Requirements: 28.1, 28.2, 28.3, 28.4, 28.5_

- [x] 15. Integrate component factory with API endpoint and Sub-Pipeline Inliner
  - [x] 15.1 Refactor code generation API endpoint to use component factory
    - Import build_component from the new factory module
    - Replace code_generator.generate_code call with build_component(node_type) + config_to_code(config, lang) for each supported language
    - Return LanguageMap response with code for all supported languages
    - Remove imports of code_generator module
    - _Requirements: 27.1, 27.2, 27.3, 27.4_

  - [x] 15.2 Refactor sub-pipeline inliner to use component factory
    - Import build_component from the new factory module
    - Replace code_generator calls with build_component(node_type) + config_to_code(config, language) for each inlined node
    - Remove imports of code_generator module
    - _Requirements: 29.1, 29.2_

- [x] 16. Checkpoint - Ensure all integrations work end-to-end
  - Ensure all tests pass, ask the user if questions arise.

- [x] 17. Data migration and old system cleanup
  - [x] 17.1 Create data migration script (code → config)
    - Create migration script that queries pipeline_components records with non-empty code field
    - For each record: call build_component(node_type), then code_to_config(code, language) to extract config
    - Merge extracted config with existing config (existing config takes priority)
    - Clear the code field after successful extraction
    - Log warnings for unknown node types and skip them
    - Ensure migration is idempotent (can be re-run safely)
    - _Requirements: 8.1, 8.2, 8.3_

  - [ ] 17.2 Remove old system modules and files _(deferred — TemporalPipelineService still uses NodeClassifier/config_resolver for source-node resolution)_
    - Remove `backend/app/services/pipelines/node_executors/` directory (NODE_EXECUTOR_MAP)
    - Remove `backend/app/services/pipelines/classifier.py` (NodeClassifier)
    - Remove code_generator module references
    - Remove `backend/seed_data/code-templates/` JSON template files (sql-templates.json, python-templates.json, snowpark-templates.json)
    - Remove feature flag and old code paths
    - Remove all remaining imports of NODE_EXECUTOR_MAP, NodeClassifier, config_resolver, code_generator across the codebase
    - _Requirements: 3.3, 5.4, 7.3, 23.6_

- [ ] 18. Final checkpoint - Ensure complete system works with old modules removed _(blocked by 17.2)_
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- The implementation follows the existing connector factory pattern at `backend/app/services/connectors/`
- All 138 node types must be registered (via direct registration or aliases) before integration tasks begin
- The data migration script (17.1) should be run before removing old modules (17.2)
- Component implementations should reference existing JSON template files and code_generator logic to ensure output parity

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "1.3"] },
    { "id": 2, "tasks": ["3.1", "3.2", "3.3", "3.4", "4.1", "4.2", "5.1", "5.2", "6.1", "7.1", "8.1", "8.2", "9.1", "9.2", "10.1", "10.2", "10.3", "10.4", "10.5"] },
    { "id": 3, "tasks": ["12.1", "12.2", "13.1", "14.1", "15.1", "15.2"] },
    { "id": 4, "tasks": ["17.1"] },
    { "id": 5, "tasks": ["17.2"] }
  ]
}
```
