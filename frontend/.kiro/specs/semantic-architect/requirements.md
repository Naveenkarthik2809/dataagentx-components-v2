# Requirements Document

## Introduction

The Semantic Architect module adds a new feature section to the DataAgentX application for managing and building enterprise data schemas. The module provides two primary views: a Data Model Management Dashboard for browsing, monitoring, and managing existing data models, and a six-step Model Builder Wizard for creating and configuring new data models. All data is mock-driven with frontend-only state management. The module integrates into the existing AppShell layout, navigation system, RBAC permission model, and Stitch Brutalist Design System without modifying any existing styles, tokens, or components.

## Glossary

- **Dashboard**: The landing page of the Semantic Architect module displaying a summary of data models, a featured model card, a model card grid, and a recent activity feed.
- **Model_Builder**: The six-step wizard interface for creating and configuring a data model, accessible via the builder sub-route.
- **Step_Navigator**: The persistent horizontal step indicator at the top of the Model Builder showing all six steps (Tables, Mapping, Relations, Rules, Metrics, Security) with navigation capability.
- **Model_Card**: A UI card component displaying summary information about a data model including name, version, status, team, and available actions.
- **Featured_Model_Card**: A full-width card with a left accent border highlighting the most recently active data model on the Dashboard.
- **Table_Card**: A selectable card in Step 1 representing a database table, supporting checkbox selection and border highlight.
- **Schema_Browser**: A searchable left-panel tree in Step 2 listing raw schema tables and their typed columns.
- **Business_Mapping_Form**: The main content area in Step 2 for mapping raw schema columns to business entities with name, type, SQL expression, governance tags, retention policy, and access level.
- **Relation_Configurator**: The main content area in Step 3 for defining relationships between entities including cardinality, key mapping, join type, and alias.
- **Rule_Builder**: The main content area in Step 4 for defining validation rules using a visual IF/THEN picker, SQL editor tab, or AI assistant tab.
- **Metric_Editor**: The main content area in Step 5 for defining metrics with aggregation type, data type, code expression, and data preview.
- **Security_Panel**: The full-width content area in Step 6 for configuring row-level security rules, role-based entity access, and column-level masking.
- **Governance_Tag**: A toggleable pill component in Step 2 representing a governance classification (e.g., PII, PHI, Confidential).
- **Activity_Feed**: A list of timestamped commit-style entries on the Dashboard showing recent model changes.
- **Semantic_Architect_Store**: The Zustand store managing all frontend state for the Semantic Architect module.
- **Navigation_Entry**: The configuration object added to the navigation system to register the Semantic Architect section in the SideNav.
- **Permission_Gate**: The existing RBAC component used to control access to Semantic Architect views and actions based on user permissions in "{resource}:{action}" format.
- **Mock_Data**: Static data objects used to populate all views without real API calls.
- **SQL_Display**: A read-only styled div with line numbers and syntax highlighting used to display SQL expressions, not a real code editor.
- **Cardinality_Badge**: A visual badge displaying the relationship type between two entities (e.g., 1:N, N:M).
- **Join_Type_Toggle**: A mutually exclusive button group in Step 3 for selecting Left, Inner, or Right join types.
- **RLS_Rule_Card**: A card in Step 6 representing a row-level security rule definition.
- **Masking_Table**: A table in Step 6 displaying columns with masking pattern dropdown selectors.

## Requirements

### Requirement 1: Navigation Registration

**User Story:** As a user, I want the Semantic Architect module to appear in the SideNav, so that I can navigate to it from anywhere in the application.

#### Acceptance Criteria

1. THE Navigation_Entry SHALL register a new item in the navigation configuration with section "semantic-architect", icon "schema", href "/semantic-architect/dashboard", and resource "semantic-architect.*".
2. THE Navigation_Entry SHALL include child sub-items for "Dashboard" (href "/semantic-architect/dashboard", resource "semantic-architect.dashboard") and "Builder" (href "/semantic-architect/builder", resource "semantic-architect.builder").
3. THE Navigation_Entry SHALL be inserted before the System section divider in the navigation items array.
4. WHEN a user lacks "semantic-architect.*:view" permission, THE SideNav SHALL hide the Semantic Architect section entirely.

### Requirement 2: RBAC Permission Gating

**User Story:** As an administrator, I want Semantic Architect access controlled by RBAC permissions, so that only authorized users can view and interact with the module.

#### Acceptance Criteria

1. WHEN a user navigates to "/semantic-architect/dashboard", THE Dashboard SHALL render only if the user holds "semantic-architect.dashboard:view" permission.
2. WHEN a user navigates to "/semantic-architect/builder", THE Model_Builder SHALL render only if the user holds "semantic-architect.builder:view" permission.
3. WHEN a user clicks "Create New Model" on the Dashboard, THE Dashboard SHALL route to the builder only if the user holds "semantic-architect.builder:create" permission.
4. WHEN a user clicks "Deploy Model" in the Model_Builder, THE Model_Builder SHALL execute the deploy action only if the user holds "semantic-architect.builder:execute" permission.

### Requirement 3: Dashboard Layout and Featured Model

**User Story:** As a user, I want to see a Data Model Management dashboard with a featured model and model grid, so that I can quickly assess the state of enterprise data schemas.

#### Acceptance Criteria

1. THE Dashboard SHALL display a page title "Data Model Management" and subtitle "Manage and deploy enterprise data schemas".
2. THE Dashboard SHALL display a "Create New Model" primary button in the top-right area that routes to "/semantic-architect/builder".
3. THE Dashboard SHALL display a Featured_Model_Card as a full-width card with a left accent border showing the most recently active model.
4. THE Featured_Model_Card SHALL display the model name "Core Patient Schema", version "V2.4.1", status "ACTIVE", team "Clinical Data Team", last activity "2 hours ago", entity count "42 entities", and a description about patient demographics.
5. THE Featured_Model_Card SHALL display an "EDIT" button and a "DEPLOY" button.
6. THE Featured_Model_Card SHALL display a schema diagram placeholder area.
7. THE Dashboard SHALL display a 3-column grid of Model_Card components below the Featured_Model_Card.
8. THE Dashboard SHALL populate the model grid with three mock models: "Global Invoice" (V1.1.0, DRAFT, Finance Ops, REVIEW action), "Inventory Ledger" (V3.0.2, ACTIVE, Supply Chain, MANAGE action), and "Legacy Auth Mapping" (V0.9.0, DEPRECATED, SecOps, VIEW action).

### Requirement 4: Dashboard Activity Feed

**User Story:** As a user, I want to see recent activity on data models, so that I can track changes made by my team.

#### Acceptance Criteria

1. THE Dashboard SHALL display an Activity_Feed section below the model card grid.
2. THE Activity_Feed SHALL display four mock timestamped commit-style entries showing recent model changes.
3. WHEN the Dashboard loads, THE Activity_Feed SHALL render entries in reverse chronological order (most recent first).

### Requirement 5: Model Builder Wizard Step Navigation

**User Story:** As a user, I want a persistent step navigator in the Model Builder, so that I can see my progress and jump between steps.

#### Acceptance Criteria

1. THE Model_Builder SHALL display a persistent Step_Navigator at the top showing six labeled steps: "01 Tables", "02 Mapping", "03 Relations", "04 Rules", "05 Metrics", "06 Security".
2. THE Step_Navigator SHALL visually distinguish the current active step from completed and upcoming steps.
3. WHEN a user clicks a step label in the Step_Navigator, THE Model_Builder SHALL navigate to that step.
4. THE Model_Builder SHALL display a "Save Draft" button and a "Deploy Model" button that remain visible across all steps.
5. WHEN a user clicks a "Next" or "Previous" navigation button within a step, THE Model_Builder SHALL advance or retreat by one step.

### Requirement 6: Step 1 — Tables Selection

**User Story:** As a user, I want to browse data source connections and select tables, so that I can define which tables are included in my data model.

#### Acceptance Criteria

1. THE Model_Builder SHALL display a left panel listing data source connections in Step 1.
2. THE left panel SHALL show mock connections: "Healthcare_DB" (active), "Patient_Analytics", "Legacy_Records", and an "+ Add Connection" action.
3. THE Model_Builder SHALL display a 2-column grid of Table_Card components in the main content area.
4. WHEN a user clicks a Table_Card, THE Table_Card SHALL toggle its selected state by updating the checkbox and applying a border highlight.
5. THE Model_Builder SHALL display a bottom bar showing the count of selected tables that updates reactively as selections change.
6. THE bottom bar SHALL include navigation buttons to proceed to the next step.

### Requirement 7: Step 2 — Business Mapping

**User Story:** As a user, I want to map raw schema columns to business entities, so that I can create a semantic layer over the physical data model.

#### Acceptance Criteria

1. THE Model_Builder SHALL display a searchable Schema_Browser in the left panel in Step 2 listing raw schema tables (FACT_SALES, DIM_CUSTOMERS) with their typed columns.
2. WHEN a user types in the Schema_Browser search input, THE Schema_Browser SHALL filter the displayed columns to match the search query.
3. THE Business_Mapping_Form SHALL provide inputs for Business Name (text input), Data Type (select dropdown), SQL Expression (SQL_Display), Governance tags (toggleable Governance_Tag pills), Retention Policy (select dropdown), and Access Level (select dropdown).
4. WHEN a user clicks a Governance_Tag pill, THE Governance_Tag SHALL toggle between active and inactive states.
5. THE Business_Mapping_Form SHALL display three tabs: "Custom Calculation", "Properties", and "Governance".
6. WHEN a user clicks a tab in the Business_Mapping_Form, THE Business_Mapping_Form SHALL display the content for the selected tab.
7. THE Model_Builder SHALL display a "Mapped Business Entities" list below the Business_Mapping_Form showing previously mapped entities.
8. THE SQL_Display SHALL render as a read-only styled div with line numbers and syntax highlighting without using an external editor library.

### Requirement 8: Step 3 — Relations Configuration

**User Story:** As a user, I want to define relationships between entities, so that I can model how data entities connect to each other.

#### Acceptance Criteria

1. THE Model_Builder SHALL display a left panel listing active relationships with Cardinality_Badge indicators in Step 3.
2. WHEN a user clicks a relationship in the left panel, THE Relation_Configurator SHALL update to display the selected relationship details.
3. THE Relation_Configurator SHALL display two entity cards connected by a Cardinality_Badge (e.g., 1:N).
4. THE Relation_Configurator SHALL provide Key Mapping configuration with primary key and foreign key select dropdowns.
5. THE Relation_Configurator SHALL provide Cardinality configuration with source and target select dropdowns.
6. THE Relation_Configurator SHALL provide a Join_Type_Toggle with three mutually exclusive options: Left, Inner, and Right.
7. WHEN a user clicks a Join_Type_Toggle option, THE Join_Type_Toggle SHALL activate only the clicked option and deactivate the others.
8. THE Relation_Configurator SHALL provide an Alias Generator text input.
9. THE Relation_Configurator SHALL display a footer with a "Remove Link" danger button, a "Cancel" button, and a "Confirm Relation" primary button.

### Requirement 9: Step 4 — Rules Engine

**User Story:** As a user, I want to define validation rules for my data model, so that I can enforce data quality constraints.

#### Acceptance Criteria

1. THE Model_Builder SHALL display a left panel listing rules with status badges and colored left borders (green for active, red for failing) in Step 4.
2. WHEN a user clicks a rule in the left panel, THE Rule_Builder SHALL update to display the selected rule details.
3. THE Rule_Builder SHALL display three tabs: "Visual Picker", "SQL Editor", and "AI Assistant".
4. WHEN a user clicks a tab in the Rule_Builder, THE Rule_Builder SHALL display the content for the selected tab.
5. THE "Visual Picker" tab SHALL provide a Target Entity select dropdown, an IF condition section with condition chips, a THEN action section with a "RAISE VIOLATION" action, and controls to build the rule visually.
6. THE "SQL Editor" tab SHALL display a SQL_Display component showing the rule as a SQL expression.
7. THE "AI Assistant" tab SHALL display a placeholder interface for AI-assisted rule generation.

### Requirement 10: Step 5 — Metrics Engine

**User Story:** As a user, I want to define metrics for my data model, so that I can create calculated measures over the semantic layer.

#### Acceptance Criteria

1. THE Model_Builder SHALL display a left panel listing defined metrics with a filter input in Step 5.
2. WHEN a user clicks a metric in the left panel, THE Metric_Editor SHALL update to display the selected metric details.
3. THE Metric_Editor SHALL display the associated entity as a tag, an aggregation type select dropdown, a data type select dropdown, and a SQL_Display code editor for the metric expression.
4. THE Metric_Editor SHALL display a collapsible "Data Preview" table showing sample calculated results with green-highlighted computed values.
5. WHEN a user expands or collapses the Data Preview section, THE Metric_Editor SHALL toggle the visibility of the preview table.

### Requirement 11: Step 6 — Security Definitions

**User Story:** As a user, I want to configure security policies for my data model, so that I can control data access at the row, role, and column levels.

#### Acceptance Criteria

1. THE Security_Panel SHALL render as a full-width layout without a left panel in Step 6.
2. THE Security_Panel SHALL display a "Row-Level Security" section with RLS_Rule_Card components.
3. THE Security_Panel SHALL display a "Role Assignments" section with entity access toggles for each role.
4. WHEN a user clicks a role entity toggle, THE toggle SHALL switch between enabled and disabled states.
5. THE Security_Panel SHALL display a "Column-Level Masking" section as a Masking_Table with masking pattern dropdown selectors for each column.
6. WHEN a user selects a masking pattern from a dropdown in the Masking_Table, THE Masking_Table SHALL update the masking configuration for that column.

### Requirement 12: State Management

**User Story:** As a developer, I want all Semantic Architect state managed in a dedicated Zustand store, so that the module follows the established codebase pattern and state is centralized.

#### Acceptance Criteria

1. THE Semantic_Architect_Store SHALL be implemented as a Zustand store in "frontend/lib/semantic-architect/store.ts" following the existing workspace-store pattern.
2. THE Semantic_Architect_Store SHALL manage the current wizard step, selected tables, mapped business entities, relationships, rules, metrics, security definitions, and UI state (active tabs, selected list items).
3. WHEN a user interacts with any wizard step, THE Semantic_Architect_Store SHALL update the relevant state slice reactively.
4. THE Semantic_Architect_Store SHALL initialize with Mock_Data for all six wizard steps and the Dashboard.

### Requirement 13: Mock Data Population

**User Story:** As a developer, I want all views populated with realistic mock data maintained in a dedicated folder, so that the module can be demonstrated without a backend and mock data is cleanly separated from UI code.

#### Acceptance Criteria

1. THE Mock_Data SHALL be defined exclusively in files under "frontend/lib/semantic-architect/mock-data/" as static typed objects, with each file covering a logical domain (e.g., dashboard mock data, step-1 tables mock data, step-2 mapping mock data, etc.).
2. THE Mock_Data SHALL NOT be defined inline within page components, layout files, or component files under "frontend/app/" or "frontend/components/". Pages and components SHALL import mock data from the "frontend/lib/semantic-architect/mock-data/" folder.
3. THE Mock_Data SHALL include data for the Dashboard (featured model, three grid models, four activity feed entries).
4. THE Mock_Data SHALL include data for Step 1 (data source connections and table cards), Step 2 (schema tables with typed columns, governance tags), Step 3 (relationships with cardinality), Step 4 (rules with status), Step 5 (metrics with preview data), and Step 6 (RLS rules, role assignments, column masking configurations).
5. THE Mock_Data SHALL populate all select dropdowns with realistic option values.
6. THE Mock_Data folder SHALL export a barrel file ("frontend/lib/semantic-architect/mock-data/index.ts") re-exporting all mock data for convenient imports.

### Requirement 14: Design System Compliance

**User Story:** As a designer, I want the Semantic Architect module to use the existing Stitch Brutalist Design System, so that the module is visually consistent with the rest of the application.

#### Acceptance Criteria

1. THE Semantic Architect module SHALL use only existing CSS variable tokens from globals.css for colors, shadows, typography, and spacing.
2. THE Semantic Architect module SHALL use existing Tailwind utility classes mapped to the design system tokens (e.g., bg-surface, text-on-surface, shadow-brutalist, border-outline-variant).
3. THE Semantic Architect module SHALL apply zero border-radius (the brutalist default) to all card and container elements.
4. THE Semantic Architect module SHALL NOT introduce new CSS custom properties, override existing design tokens, or modify globals.css.
5. THE Semantic Architect module SHALL support dark mode via the existing .dark class overrides without adding new dark-mode token definitions.
6. THE Semantic Architect module SHALL use Material Symbols Outlined for all icons.

### Requirement 15: Accessibility Compliance

**User Story:** As a user with assistive technology, I want the Semantic Architect module to be keyboard navigable and screen-reader friendly, so that I can use the module effectively.

#### Acceptance Criteria

1. THE Semantic Architect module SHALL support keyboard navigation for all interactive elements including the Step_Navigator, Table_Card selection, tab switching, toggle buttons, and dropdown selects.
2. THE Semantic Architect module SHALL provide visible focus indicators using the existing :focus-visible styles.
3. THE Semantic Architect module SHALL respect the prefers-reduced-motion media query by disabling animations when the user preference is set.
4. THE Semantic Architect module SHALL use semantic HTML elements (nav, main, section, button, table) and ARIA attributes where appropriate for screen reader compatibility.

### Requirement 16: No New Dependencies

**User Story:** As a developer, I want the Semantic Architect module to use only existing project dependencies, so that the bundle size is not increased and the dependency tree remains stable.

#### Acceptance Criteria

1. THE Semantic Architect module SHALL NOT add new entries to package.json dependencies or devDependencies.
2. THE Semantic Architect module SHALL use existing dependencies (React, Zustand, Tailwind CSS, zod, react-hook-form, sonner, @tanstack/react-table, next-themes) for all functionality.
3. THE SQL_Display components SHALL be implemented as styled divs with line numbers and syntax highlighting without importing @monaco-editor/react or any other editor library.

### Requirement 17: File Structure Convention

**User Story:** As a developer, I want the Semantic Architect module to follow the established file organization pattern, so that the codebase remains consistent and maintainable.

#### Acceptance Criteria

1. THE Semantic Architect route pages SHALL be located under "frontend/app/(authenticated)/semantic-architect/" with a dashboard page and a builder sub-route page.
2. THE Semantic Architect components SHALL be located under "frontend/components/semantic-architect/".
3. THE Semantic Architect store, types, and mock data SHALL be located under "frontend/lib/semantic-architect/".
4. THE Semantic Architect types SHALL be defined in "frontend/lib/semantic-architect/types.ts" using TypeScript interfaces.
