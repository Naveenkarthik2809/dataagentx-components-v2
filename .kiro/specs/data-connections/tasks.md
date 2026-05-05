# Implementation Plan: Data Connections Wizard

## Overview

This plan implements a 7-step "New Connection" wizard sidebar for the Data > Connections page. The implementation follows a bottom-up approach: mock data and types first, then the Zustand store, then individual UI components, and finally integration/wiring. Each task builds incrementally on previous work so there is no orphaned code.

## Tasks

- [x] 1. Create mock data generators and type definitions
  - [x] 1.1 Create connection wizard mock data generator
    - Create `frontend/lib/mock/generators/connection-wizard.ts`
    - Define and export TypeScript interfaces: `AuthFieldType`, `AuthField`, `AuthMethod`, `ConnectorAuthConfig`, `SourceColumn`, `SourceTable`, `SourceSchema`, `TargetColumn`, `TargetTable`, `EnvironmentStorage`, `EnvironmentConfig`, `ColumnMapping`, `LoadTypeOption`, `ConnectorLoadTypes`, `ConnectionRecord`
    - Generate mock `ConnectorAuthConfig` data for at least 3 installed connectors (e.g., PostgreSQL, Snowflake, Databricks) with multiple auth methods and varied field types (text, password, select, toggle)
    - Generate mock `SourceSchema[]` data with at least 2 schemas, each containing multiple tables with columns including primary keys and nullable columns
    - Generate mock `EnvironmentConfig[]` for Databricks, Snowflake, and DataAgentX environments with storage areas and target tables
    - Generate mock `ConnectorLoadTypes` data defining available load types per connector
    - Export all mock data and re-export from `frontend/lib/mock/generators/index.ts`
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5_

  - [x] 1.2 Create zod schema builder and validation utilities
    - Create `frontend/lib/schemas/connection-wizard.ts`
    - Implement `buildZodSchema(fields: AuthField[]): z.ZodObject` that dynamically constructs a zod schema from field definitions
    - Handle all field types: text (with minLength, maxLength, pattern), password, select, toggle (boolean)
    - Enforce required fields with appropriate error messages
    - Export the builder function and any shared validation utilities
    - _Requirements: 10.2, 2.4_

- [x] 2. Implement the connection wizard Zustand store
  - [x] 2.1 Create the connection wizard store
    - Create `frontend/stores/connection-wizard-store.ts`
    - Define `ConnectionWizardState` and `ConnectionWizardActions` interfaces following the design document
    - Implement `openWizard()`, `closeWizard()`, `resetWizard()` lifecycle actions
    - Implement `nextStep()`, `prevStep()`, `goToStep()` navigation with step clamping (1–7)
    - Implement `setConnector()`, `setAuthMethod()`, `setAuthConfig()` for steps 1–2
    - Implement `loadSourceSchemas()`, `toggleTableSelection()` for step 3
    - Implement `setEnvironment()`, `setTargetSchema()`, `addTargetTable()` for step 4
    - Implement `addMapping()`, `removeMapping()` for step 5
    - Implement `setLoadType()` for step 6
    - Implement `submit()` that creates a `ConnectionRecord` and adds it to the data sources store
    - Implement `canProceed()` validation logic per step
    - Follow the `BaseStoreState<T> & BaseStoreActions<T>` pattern from `frontend/stores/types.ts` where applicable
    - _Requirements: 1.1, 1.3, 1.4, 2.6, 3.4, 3.5, 4.6, 4.7, 5.5, 5.7, 6.3, 6.4, 7.1, 7.2, 7.4, 8.2, 8.3, 8.5, 9.6_

- [x] 3. Implement shared wizard UI components
  - [x] 3.1 Create the wizard panel container
    - Create `frontend/components/data/connection-wizard/connection-wizard-panel.tsx`
    - Implement a fixed-position sidebar panel that slides in from the right
    - Accept `open` and `onClose` props
    - Render `StepIndicator`, dynamic step content, and `NavigationControls`
    - Use the `useConnectionWizardStore` to determine which step component to render
    - Apply Tailwind CSS 4 classes consistent with the project's brutalist design system
    - _Requirements: 1.1, 8.1, 8.4_

  - [x] 3.2 Create the step indicator component
    - Create `frontend/components/data/connection-wizard/step-indicator.tsx`
    - Display current step number, step label, and total steps as a horizontal progress bar
    - Mark completed steps visually
    - Accept `currentStep`, `totalSteps`, and `steps` array props
    - _Requirements: 8.1_

  - [x] 3.3 Create the navigation controls component
    - Create `frontend/components/data/connection-wizard/navigation-controls.tsx`
    - Render "Back" and "Next" buttons (or "Submit" on the last step)
    - Disable "Next"/"Submit" based on `canGoNext` prop
    - Hide "Back" on step 1
    - Accept `canGoBack`, `canGoNext`, `isLastStep`, `onBack`, `onNext`, `onSubmit` props
    - _Requirements: 8.4, 8.5_

  - [x] 3.4 Create the dynamic form renderer component
    - Create `frontend/components/data/connection-wizard/dynamic-form-renderer.tsx`
    - Accept `fields: AuthField[]`, `onSubmit`, and optional `defaultValues` props
    - Use `react-hook-form` with `zodResolver` and the dynamically built zod schema from `buildZodSchema()`
    - Render the correct input component based on `field.type`: text → TextInput, password → PasswordInput, select → SelectDropdown, toggle → Toggle
    - Set validation mode to `"onBlur"` for immediate feedback on field blur
    - Display inline error messages from `formState.errors`
    - _Requirements: 2.1, 2.3, 2.4, 2.5, 10.1, 10.2, 10.3, 10.4_

- [x] 4. Implement wizard step components (Steps 1–3)
  - [x] 4.1 Create the connector select step
    - Create `frontend/components/data/connection-wizard/steps/connector-select-step.tsx`
    - Read installed connectors from the connectors store (filter by `status === "installed"`)
    - Display each connector with name, icon, and category
    - Highlight the selected connector
    - Call `setConnector()` on the wizard store when a connector is selected
    - _Requirements: 1.2, 1.3, 1.5_

  - [x] 4.2 Create the auth config step
    - Create `frontend/components/data/connection-wizard/steps/auth-config-step.tsx`
    - Load the `ConnectorAuthConfig` for the selected connector from mock data
    - Display auth method selector if multiple methods are available
    - Render `DynamicFormRenderer` with the selected auth method's fields
    - Call `setAuthMethod()` and `setAuthConfig()` on the wizard store
    - _Requirements: 2.1, 2.2, 2.3, 2.6_

  - [x] 4.3 Create the schema discovery step with schema tree
    - Create `frontend/components/data/connection-wizard/steps/schema-discovery-step.tsx`
    - Create `frontend/components/data/connection-wizard/schema-tree.tsx`
    - Call `loadSourceSchemas()` on mount to populate schemas from mock data
    - Render a collapsible tree: schemas → tables → columns
    - Display record count per table, and column name/data type/nullable per column
    - Allow expand/collapse of schema and table nodes independently
    - Allow multi-select of tables via checkboxes
    - Call `toggleTableSelection()` on the wizard store
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.6_

- [x] 5. Implement wizard step components (Steps 4–7)
  - [x] 5.1 Create the environment select step
    - Create `frontend/components/data/connection-wizard/steps/environment-select-step.tsx`
    - Display available environments (Databricks, Snowflake, DataAgentX) from mock data
    - On environment selection, display storage areas and schemas
    - Provide options to create new schema, new table, and new columns
    - Call `setEnvironment()`, `setTargetSchema()`, `addTargetTable()` on the wizard store
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6_

  - [x] 5.2 Create the mapping step with @xyflow/react
    - Create `frontend/components/data/connection-wizard/steps/mapping-step.tsx`
    - Create `frontend/components/data/connection-wizard/mapping-flow/mapping-flow.tsx`
    - Create `frontend/components/data/connection-wizard/mapping-flow/source-table-node.tsx`
    - Create `frontend/components/data/connection-wizard/mapping-flow/target-table-node.tsx`
    - Render source tables as left-side nodes (x=0) with output handles per column
    - Render target tables as right-side nodes (x=600) with input handles per column
    - Allow edge creation by connecting source handles to target handles
    - Allow edge deletion to remove mappings
    - Call `addMapping()` and `removeMapping()` on the wizard store
    - Display warning indicators on required (primary key) columns without mappings
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6_

  - [x] 5.3 Create the load type step
    - Create `frontend/components/data/connection-wizard/steps/load-type-step.tsx`
    - Display available load types for the selected connector from mock data
    - Show name, description, and icon for each load type option
    - Highlight the selected load type
    - Call `setLoadType()` on the wizard store
    - _Requirements: 6.1, 6.2, 6.3, 6.5_

  - [x] 5.4 Create the review and submit step
    - Create `frontend/components/data/connection-wizard/steps/review-submit-step.tsx`
    - Display a summary of all wizard selections: connector, auth method, selected tables, environment, mapping summary, load type
    - Render a "Submit" button that calls `submit()` on the wizard store
    - Display `submitError` as an error banner if submission fails
    - On successful submission, close the wizard panel
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_

- [x] 6. Wire wizard into the Connections page
  - [x] 6.1 Integrate wizard panel with the Connections page
    - Modify `frontend/app/(authenticated)/data/connections/page.tsx`
    - Import and render `ConnectionWizardPanel` with `open` bound to `useConnectionWizardStore.isOpen`
    - Wire the "New Connection" button's `onClick` to call `openWizard()` on the wizard store
    - Ensure the new connection appears in the connections list immediately after submission (already handled by store integration with `useDataSourcesStore`)
    - _Requirements: 1.1, 7.2, 7.3_

## Notes

- Each task references specific requirements for traceability
- All code uses TypeScript with the project's existing patterns (Zustand 5, react-hook-form 7, zod 4, @xyflow/react, Tailwind CSS 4)
