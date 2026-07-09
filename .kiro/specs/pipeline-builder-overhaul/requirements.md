# Requirements Document

## Introduction

This feature overhauls the Pipeline Builder section of the DataAgentX application with five targeted changes: a new landing page before the canvas, replacing the left sidebar node panel with a right sidebar opened from the top toolbar, a multi-step source/target connector type picker rendered in the right sidebar, renaming "Model" to "Semantic Models", and wiring the full pipeline canvas state with mock data through the existing Zustand store. All changes preserve existing routes, global layout, sidebar navigation, design tokens, and dark mode. No new npm packages are introduced.

## Glossary

- **Builder_Landing_Page**: The new page displayed when the user clicks "Builder" in the sidebar, showing a pipeline creation form and a list of existing pipelines before entering the canvas.
- **Pipeline_Canvas**: The existing visual ETL builder canvas where nodes and connections are rendered and manipulated.
- **Pipeline_List**: The table/card list on the Builder_Landing_Page showing all pipelines with metadata and action buttons.
- **Create_Pipeline_Form**: The form at the top of the Builder_Landing_Page with fields for Project, Pipeline Name, Type, Version, and Environment.
- **Top_Toolbar**: The existing horizontal tab bar above the Pipeline_Canvas containing node-type buttons (SOURCE, TRANSFORM, TARGET, SEMANTIC MODELS, TEST, SNAPSHOT, BROWSE).
- **Node_Sidebar**: A right sidebar panel opened by clicking a tab in the Top_Toolbar, used to select and add a node type to the Pipeline_Canvas. All node selection flows (Source, Transform, Target, Semantic Models) render inside this sidebar.
- **Source_Sidebar**: The multi-step content rendered inside the Node_Sidebar when the SOURCE tab is active, with steps: Type, Source Location, Properties, Preview.
- **Target_Sidebar**: The multi-step content rendered inside the Node_Sidebar when the TARGET tab is active, following the same structure as the Source_Sidebar.
- **Transform_Sidebar**: The single-step content rendered inside the Node_Sidebar when the TRANSFORM tab is active, showing transform operation options.
- **Semantic_Models_Sidebar**: The content rendered inside the Node_Sidebar when the SEMANTIC MODELS tab is active, listing semantic models with metadata and an "Add to Canvas" button.
- **Connector_Type_Picker**: Step 1 of the Source_Sidebar and Target_Sidebar, displaying a grid of connector icons grouped by category.
- **Workspace_Store**: The existing Zustand store at `frontend/lib/pipeline-workspace/workspace-store.ts` managing all pipeline canvas state.
- **Pipeline_Builder_Store**: The new Zustand store slice managing the pipeline list, currently open pipeline, and landing page state.
- **Mock_Data_File**: A dedicated file in `frontend/lib/pipeline-workspace/` containing all mock data for the pipeline builder overhaul.
- **StatusBadge**: The existing reusable UI component for rendering status indicators (e.g., DRAFT, ACTIVE, DEPRECATED).
- **WorkspaceModal**: The existing shared modal shell component used for all pipeline workspace modals.
- **DataTable**: The existing TanStack-based table component used for rendering tabular data.
- **ConfirmDialog**: The existing confirmation dialog component used for destructive actions.

## Requirements

### Requirement 1: Builder Landing Page Navigation

**User Story:** As a pipeline engineer, I want clicking "Builder" in the sidebar to show a landing page with a creation form and pipeline list, so that I can manage pipelines before entering the canvas.

#### Acceptance Criteria

1. WHEN the user navigates to the Builder route, THE Builder_Landing_Page SHALL render a Create_Pipeline_Form section and a Pipeline_List section instead of directly entering the Pipeline_Canvas.
2. THE Create_Pipeline_Form SHALL display the following fields: a Project dropdown with options "Healthcare Analytics", "Finance Ops", "Supply Chain", and "Customer Data Platform"; a Pipeline Name text input; a Type dropdown with options ETL, ELT, Ingestion, Transformation, and Streaming; a Version text input defaulting to "1.0"; and an Environment dropdown with options DEV, STAGING, and PROD.
3. WHEN the user fills in the Create_Pipeline_Form and clicks the "Create Pipeline" button, THE Builder_Landing_Page SHALL add the new pipeline to the Pipeline_List and navigate the user into the Pipeline_Canvas for that pipeline.
4. THE Pipeline_List SHALL display each pipeline with: Pipeline Name, Project, Type, Version, Environment, a status badge (DRAFT, ACTIVE, or DEPRECATED), and Last Updated timestamp.
5. THE Pipeline_List SHALL provide an "Open" action button for each pipeline that navigates the user into the Pipeline_Canvas for that pipeline.
6. THE Pipeline_List SHALL provide a "Delete" action button for each pipeline that removes the pipeline from the list after confirmation via the ConfirmDialog.
7. THE Builder_Landing_Page SHALL render using existing UI components (DataTable or equivalent card list, StatusBadge, ConfirmDialog) and existing design tokens without introducing new npm packages.

### Requirement 2: Replace Left Sidebar Node Panel with Right Sidebar

**User Story:** As a pipeline engineer, I want to add nodes to the canvas through a right sidebar opened from the top toolbar tabs, so that I have more canvas workspace and can browse node options alongside the canvas.

#### Acceptance Criteria

1. WHEN the Pipeline_Canvas is displayed, THE Pipeline_Canvas SHALL NOT render a left sidebar node panel.
2. THE Top_Toolbar SHALL display the following tabs: SOURCE, TRANSFORM, TARGET, SEMANTIC MODELS, TEST, SNAPSHOT, and BROWSE.
3. WHEN the user clicks a tab in the Top_Toolbar, THE Top_Toolbar SHALL open a right sidebar panel displaying the corresponding node selection content.
4. WHEN the user clicks the same active tab again or clicks a close button on the right sidebar, THE right sidebar SHALL close.
5. WHEN the user selects a node type inside the right sidebar and confirms the selection, THE right sidebar SHALL add the selected node to the Pipeline_Canvas and close the sidebar.
6. THE right sidebar SHALL overlay or push the canvas content from the right side, matching the existing application panel patterns (e.g., InspectorPanel).

### Requirement 3: Source Node Right Sidebar — Connector Type Picker

**User Story:** As a pipeline engineer, I want a multi-step source connector picker in the right sidebar, so that I can select and configure source connections in a guided workflow alongside the canvas.

#### Acceptance Criteria

1. WHEN the user clicks SOURCE in the Top_Toolbar, THE Source_Sidebar SHALL render inside the Node_Sidebar with a breadcrumb showing four steps: "1. Type", "2. Source Location", "3. Properties", and "4. Preview".
2. THE Connector_Type_Picker (Step 1) SHALL display connector icons grouped into three categories: Table Connectors (Bigquery, Databricks, Hana, Mongodb, Mssql, Oracle, Postgres, Redshift, Salesforce, Snowflake, Synapse), File Connectors (Adls, Databricks, Gcs, Onedrive, S3, Sftp, Sharepoint, Smartsheet, Snowflake), and Semantic Models ("Core Patient Schema", "Global Invoice", "Inventory Ledger", "Customer Dimension", "Sales Fact").
3. WHEN the user selects a connector in the Connector_Type_Picker, THE Connector_Type_Picker SHALL highlight the selected connector with a blue border.
4. THE Connector_Type_Picker SHALL provide a filter dropdown defaulting to "All Types" and a search text input at the top right for filtering connectors.
5. WHEN the user filters or searches connectors, THE Connector_Type_Picker SHALL display only connectors matching the filter criteria.
6. THE Source_Sidebar SHALL display Cancel and Next footer buttons, where Next is disabled until a connector is selected.
7. WHEN the user clicks Next from Step 1, THE Source_Sidebar SHALL advance to Step 2 (Source Location) which displays a placeholder form.
8. WHEN the user completes all steps and confirms, THE Source_Sidebar SHALL add a source node to the Pipeline_Canvas and close the sidebar.
9. THE Target_Sidebar SHALL follow the same multi-step structure as the Source_Sidebar with the same Connector_Type_Picker in Step 1.
10. WHEN the user clicks TRANSFORM in the Top_Toolbar, THE Transform_Sidebar SHALL render inside the Node_Sidebar as a single-step view displaying transform operations: Deduplication, Null Handling, Join, PII Masking, Aggregation, Filter, Rename Columns, Type Cast, Pivot, and Unpivot.

### Requirement 4: Rename Model Tab to Semantic Models

**User Story:** As a pipeline engineer, I want the "MODEL" tab renamed to "SEMANTIC MODELS" with a dedicated right sidebar view listing available models, so that I can browse and add semantic models to the canvas.

#### Acceptance Criteria

1. THE Top_Toolbar SHALL display "SEMANTIC MODELS" in place of the previous "MODEL" label.
2. WHEN the user clicks SEMANTIC MODELS in the Top_Toolbar, THE Semantic_Models_Sidebar SHALL render inside the Node_Sidebar displaying a list of semantic models.
3. THE Semantic_Models_Sidebar SHALL display each model with: model name, version, status badge (ACTIVE or DRAFT), and entity count.
4. THE Semantic_Models_Sidebar SHALL display the following mock models: "Core Patient Schema" (V2.4.1, ACTIVE, 42 entities), "Global Invoice" (V1.1.0, DRAFT, 18 entities), "Inventory Ledger" (V3.0.2, ACTIVE, 31 entities), "Customer Dimension" (V2.0.0, ACTIVE, 12 entities), and "Sales Fact" (V1.5.0, ACTIVE, 24 entities).
5. WHEN the user clicks "Add to Canvas" for a semantic model, THE Semantic_Models_Sidebar SHALL add a model node to the Pipeline_Canvas and close the sidebar.

### Requirement 5: Full Pipeline Canvas State Wired with Mock Data

**User Story:** As a pipeline engineer, I want the pipeline canvas to be fully functional with mock data managed through the Zustand store, so that I can interact with a realistic pipeline building experience.

#### Acceptance Criteria

1. THE Pipeline_Builder_Store SHALL manage the following state: list of all pipelines, the currently open pipeline, all nodes for the current pipeline, all edges/connections for the current pipeline, and each node's configuration.
2. THE Pipeline_Builder_Store SHALL follow the same Zustand store pattern as other store slices in the application (using `BaseStoreState<T>` and `BaseStoreActions<T>` interfaces where applicable).
3. THE Mock_Data_File SHALL contain the following mock pipelines: "Customer ETL Pipeline" (Healthcare Analytics, ETL, 2.4.1, PROD, ACTIVE, 2 hours ago), "Invoice Ingestion" (Finance Ops, Ingestion, 1.1.0, DEV, DRAFT, 1 day ago), "Stock Sync" (Supply Chain, ELT, 3.0.2, STAGING, ACTIVE, 3 hours ago), "User Identity Transform" (Customer Data Platform, Transformation, 0.9.0, DEV, DEPRECATED, 5 days ago), and "Claims Streaming" (Healthcare Analytics, Streaming, 1.2.0, PROD, ACTIVE, 30 minutes ago).
4. WHEN the "Customer ETL Pipeline" is opened, THE Pipeline_Canvas SHALL display seven nodes: "users" (SOURCE TABLE, left column top), "orders" (SOURCE TABLE, left column bottom), "Deduplicate Users" (DEDUPLICATION, connected from "users"), "Handle Nulls" (NULL HANDLING, connected from "orders"), "Join Users & Orders" (JOIN, connected from "Deduplicate Users" and "Handle Nulls"), "Mask PII" (PII MASKING, connected from "Join Users & Orders"), and "dim_customers" (TARGET TABLE, connected from "Mask PII").
5. WHEN the user clicks a node on the Pipeline_Canvas, THE Pipeline_Canvas SHALL open a configuration view in the right sidebar for that node.
6. WHEN the user hovers over a node on the Pipeline_Canvas, THE Pipeline_Canvas SHALL display a delete button on the node.
7. THE Pipeline_Canvas SHALL render edges between connected nodes as smooth curved lines.
8. THE Mock_Data_File SHALL be located in the same directory pattern as other mock files in the application.
9. WHEN a node is deleted from the Pipeline_Canvas, THE Workspace_Store SHALL remove the node and all associated connections from the state.
10. WHEN a new connection is drawn between two nodes, THE Workspace_Store SHALL validate that the connection does not create a cycle before adding the connection to the state.

### Requirement 6: General Constraints

**User Story:** As a developer, I want the overhaul to respect existing application conventions, so that the codebase remains consistent and maintainable.

#### Acceptance Criteria

1. THE Builder_Landing_Page SHALL NOT modify existing routes, global layout, sidebar navigation, or design tokens.
2. THE Mock_Data_File SHALL be placed in a dedicated file following the same directory and naming pattern as other mock files in the application.
3. THE Pipeline_Builder_Store SHALL follow the same store slice pattern as other Zustand store slices in the application.
4. THE Builder_Landing_Page and all new right sidebar panels SHALL preserve dark mode compatibility by using existing design tokens and Tailwind CSS classes.
5. THE implementation SHALL NOT introduce new npm package dependencies.
6. THE implementation SHALL use existing UI components (WorkspaceModal, ModalCancelButton, ModalPrimaryButton, StatusBadge, DataTable, ConfirmDialog, Icon) from the application's component library.
