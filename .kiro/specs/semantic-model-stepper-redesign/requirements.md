# Requirements Document

## Introduction

This document specifies the requirements for a comprehensive UI redesign of the Semantic Models wizard (7-step stepper) in the DataAgentX frontend. The redesign targets compact layout, consistent step structure, unified editor tabs, sidebar progressive disclosure, description removal, Step 2 mapping simplification, Step 6 security scope changes, dynamic Step 7 validation flowchart, and centralized mock data connectivity across all steps.

## Glossary

- **Wizard**: The 7-step stepper flow for creating or editing a Semantic Model, rendered at `frontend/app/(authenticated)/models/semantic/builder/page.tsx`.
- **Step_Component**: A React component responsible for rendering one step of the Wizard (e.g., `StepTables`, `StepMapping`, `StepRelations`, `StepRules`, `StepMetrics`, `StepSecurity`, `StepValidation`).
- **Sidebar**: The left navigation panel rendered by `SemanticSidebar` (`frontend/components/semantic-architect/semantic-sidebar.tsx`).
- **Step_Navigator**: The horizontal step indicator bar rendered by `StepNavigator` (`frontend/components/semantic-architect/step-navigator.tsx`).
- **Left_Panel**: The left portion of a step's split layout containing a scrollable list of items and an Add button.
- **Right_Editor**: The right portion of a step's split layout containing the editor or configurator for the selected item.
- **Editor_Tab_Switcher**: A tab bar with three tabs — Visual Picker, SQL Editor, and AI Assistant — displayed at the top of the Right_Editor.
- **Topology_Canvas**: The interactive ER diagram canvas rendered by `TopologyCanvas` (`frontend/components/semantic-architect/topology-canvas.tsx`) in Step 7.
- **Store**: The Zustand store at `frontend/lib/semantic-architect/store.ts` managing all Wizard state.
- **Mock_Data**: The centralized mock data files in `frontend/lib/semantic-architect/mock-data/` that seed the Store.
- **Column_Masking**: The per-column data masking configuration (pattern selection) currently rendered in both `BusinessMappingForm` (Step 2) and referenced in Step 6 security state.
- **Role_Assignments**: The role-to-entity access matrix stored in the Store under `roleAssignments`, currently empty in mock data.
- **RLS_Rule**: A row-level security rule consisting of a name, target entity, SQL condition, and role.
- **Mapped_Entity**: A business entity definition in Step 2 with business name, data type, entity type, SQL expression, governance tags, retention policy, access level, and source columns.
- **Compact_Layout**: A layout style with reduced padding, margins, and card spacing to maximize information density.

## Requirements

### Requirement 1: Compact Layout Across All Steps

**User Story:** As a data modeler, I want the Wizard layout and cards to be compact across all steps, so that I can see more information without excessive scrolling.

#### Acceptance Criteria

1. THE Wizard SHALL render all Step_Component layouts with reduced outer padding of no more than 16px (p-4) on the main content area.
2. THE Wizard SHALL render all cards and list items with reduced inner padding of no more than 8px vertically and 12px horizontally.
3. THE Left_Panel SHALL use a maximum width of 240px (w-60) across all steps that use the split layout pattern.
4. THE Step_Navigator SHALL render step buttons with reduced horizontal padding of no more than 12px (px-3).
5. THE TableCard component in Step 1 SHALL render with reduced padding of no more than 12px (p-3) and a gap of no more than 8px between the checkbox and content.
6. THE Right_Editor SHALL render form fields with reduced vertical gap of no more than 12px (gap-3) between fields.
7. WHEN the Wizard renders any step, THE Step_Component SHALL use no more than 4px (gap-1) spacing between list items in the Left_Panel.

### Requirement 2: Sidebar Progressive Step Disclosure

**User Story:** As a data modeler, I want completed step names to appear in the Sidebar as I progress through the Wizard, so that I can track my progress at a glance.

#### Acceptance Criteria

1. WHEN a Wizard step is marked complete, THE Sidebar SHALL display that step's label with a check icon in the completed-steps section below the model name.
2. THE Sidebar SHALL display completed steps in their original step order (Step 1 through Step 7), regardless of the order in which steps were completed.
3. WHILE no steps are completed, THE Sidebar SHALL display only the model name and mode label without any step entries.
4. WHEN all seven steps are completed, THE Sidebar SHALL display all seven step labels with check icons.
5. THE Sidebar SHALL update the completed-steps list immediately when the Store's `completedSteps` set changes, without requiring a page reload.

### Requirement 3: Remove Descriptions Throughout Wizard

**User Story:** As a data modeler, I want the Wizard to show only names, labels, and data without description text, so that the interface remains minimal and focused.

#### Acceptance Criteria

1. THE Step_Navigator SHALL render step buttons showing only the step number and label, without any description or subtitle text.
2. THE Sidebar SHALL render navigation items and step entries showing only labels and icons, without description paragraphs.
3. THE StepValidation component SHALL render the header area without the "Model Blueprint Preview" heading description, showing only the topology canvas and statistics.
4. THE TableCard component SHALL render showing only the table name, column count, and row count, without any additional description text.
5. THE Left_Panel item entries across all steps SHALL display only the item name and a minimal type badge or status indicator, without description text.

### Requirement 4: Step 2 Mapping Unified List

**User Story:** As a data modeler, I want Step 2 to show a single unified entity list without separate tabs or a "Mapped Business Entities" section, so that the mapping workflow is simpler.

#### Acceptance Criteria

1. THE StepMapping component SHALL render the Left_Panel as a single scrollable list of Mapped_Entity items without any tab switcher (no "Custom Calculation", "Properties", "Governance" tabs).
2. THE StepMapping component SHALL NOT render a separate "Mapped Business Entities" summary section.
3. THE BusinessMappingForm component SHALL render all entity fields (business name, data type, entity type, governance tags, retention policy, access level, source columns, Column_Masking) in a single scrollable form within the Right_Editor.
4. THE Store SHALL remove the `mappingActiveTab` state property and the `setMappingActiveTab` action, since tabs are no longer used in Step 2.
5. WHEN a user selects a Mapped_Entity from the Left_Panel list, THE BusinessMappingForm SHALL display all editable fields for that entity in the Right_Editor.

### Requirement 5: Consistent Left-Right Layout for Steps 2 Through 6

**User Story:** As a data modeler, I want all steps from Step 2 through Step 6 to follow the same layout pattern as Step 3 (left list panel with Add button, right editor panel), so that the Wizard has a consistent and predictable structure.

#### Acceptance Criteria

1. THE StepMapping component (Step 2) SHALL render with a Left_Panel containing the entity list and an Add Entity button, and a Right_Editor containing the BusinessMappingForm.
2. THE StepRelations component (Step 3) SHALL render with a Left_Panel containing the relationship list and an Add Relation button, and a Right_Editor containing the RelationConfigurator.
3. THE StepRules component (Step 4) SHALL render with a Left_Panel containing the rule list and an Add Rule button, and a Right_Editor containing the RuleBuilder.
4. THE StepMetrics component (Step 5) SHALL render with a Left_Panel containing the metric list and an Add Metric button, and a Right_Editor containing the MetricEditor.
5. THE StepSecurity component (Step 6) SHALL render with a Left_Panel containing the RLS rule list and an Add Rule button, and a Right_Editor containing the RLS rule editor.
6. THE StepTables component (Step 1) SHALL render with a Left_Panel containing the connection list and a main area containing the table selection grid, maintaining its current distinct layout.
7. WHEN no item is selected in the Left_Panel for Steps 2 through 6, THE Right_Editor SHALL display a centered placeholder icon and message prompting the user to select or add an item.

### Requirement 6: Editor Tab Switcher on All Editor Panels

**User Story:** As a data modeler, I want the Visual Picker, SQL Editor, and AI Assistant tabs available on every Right_Editor panel across Steps 2 through 6, so that I have consistent editing options regardless of the step.

#### Acceptance Criteria

1. THE BusinessMappingForm (Step 2) SHALL render the Editor_Tab_Switcher with Visual Picker, SQL Editor, and AI Assistant tabs at the top of the Right_Editor.
2. THE RelationConfigurator (Step 3) SHALL render the Editor_Tab_Switcher with Visual Picker, SQL Editor, and AI Assistant tabs at the top of the Right_Editor.
3. THE RuleBuilder (Step 4) SHALL render the Editor_Tab_Switcher with Visual Picker, SQL Editor, and AI Assistant tabs at the top of the Right_Editor.
4. THE MetricEditor (Step 5) SHALL render the Editor_Tab_Switcher with Visual Picker, SQL Editor, and AI Assistant tabs at the top of the Right_Editor.
5. THE StepSecurity RLS rule editor (Step 6) SHALL render the Editor_Tab_Switcher with Visual Picker, SQL Editor, and AI Assistant tabs at the top of the Right_Editor.
6. WHEN the user switches between Editor_Tab_Switcher tabs, THE Right_Editor SHALL display the corresponding tab content (visual form, SQL textarea, or AI prompt interface) without losing unsaved edits in other tabs.
7. THE Editor_Tab_Switcher SHALL use a consistent visual style across all steps: active tab with primary background and on-primary text, inactive tabs with surface-container-low background and on-surface-variant text.

### Requirement 7: Remove Column Masking and Role Assignments from Step 6

**User Story:** As a data modeler, I want Column Masking to be configured only in Step 2 and Role Assignments removed entirely from Step 6, so that Step 6 focuses exclusively on row-level security rules.

#### Acceptance Criteria

1. THE StepSecurity component (Step 6) SHALL NOT render any Column_Masking configuration UI.
2. THE StepSecurity component (Step 6) SHALL NOT render a Role Assignments card or section.
3. THE BusinessMappingForm (Step 2) SHALL render the Column_Masking configuration for each selected source column of the active Mapped_Entity.
4. THE Store SHALL retain the `columnMaskings` state and `updateColumnMasking` action for use by Step 2 only.
5. THE Store SHALL retain the `roleAssignments` state for backward compatibility, but no Step_Component SHALL render a Role Assignments UI.
6. WHEN a user configures Column_Masking in Step 2 for a source column, THE Store SHALL persist the masking pattern so that it is reflected in the Step 7 validation summary.

### Requirement 8: Dynamic Validation Flowchart in Step 7

**User Story:** As a data modeler, I want the Step 7 validation flowchart to be dynamically generated from the tables selected in Step 1 and connected via relationships defined in Step 3, so that the final preview accurately reflects my model.

#### Acceptance Criteria

1. THE Topology_Canvas SHALL render one node for each table that has `selected: true` in the Store's `tables` array.
2. THE Topology_Canvas SHALL render a directed edge for each relationship in the Store's `relationships` array where both `sourceEntity` and `targetEntity` match selected table names.
3. WHEN a table is deselected in Step 1 after previously being selected, THE Topology_Canvas SHALL remove that table's node and all associated edges on the next render of Step 7.
4. WHEN a new relationship is added in Step 3, THE Topology_Canvas SHALL render the corresponding edge between the source and target nodes on the next render of Step 7.
5. THE Topology_Canvas SHALL display the cardinality label (e.g., "1:N") on each edge between connected nodes.
6. THE Topology_Canvas SHALL display each node with the table name as header and the table's columns listed below.
7. THE StepValidation component SHALL display model statistics (total entities, relationships, computed metrics, total columns, security rules, validation rules) that reflect the current Store state from all previous steps.

### Requirement 9: Centralized Mock Data and Full Step Connectivity

**User Story:** As a data modeler, I want all Wizard steps to use centralized mock data and be fully connected so that data flows from step to step and the final validation reflects all choices made in previous steps.

#### Acceptance Criteria

1. THE Mock_Data module SHALL export all mock data from a single index file (`frontend/lib/semantic-architect/mock-data/index.ts`) that re-exports from per-step data files.
2. THE Store SHALL initialize all step state from the centralized Mock_Data module at store creation time.
3. WHEN tables are selected in Step 1, THE StepMapping component (Step 2) SHALL use those selected tables to populate the source column picker in the BusinessMappingForm.
4. WHEN Mapped_Entity items are created in Step 2, THE StepRelations component (Step 3) SHALL use the selected tables from Step 1 to populate source and target entity dropdowns.
5. WHEN relationships are defined in Step 3, THE Topology_Canvas in Step 7 SHALL render edges corresponding to those relationships.
6. WHEN validation rules are created in Step 4, THE StepValidation component (Step 7) SHALL include those rules in the validation rule count statistic.
7. WHEN metrics are created in Step 5, THE StepValidation component (Step 7) SHALL include those metrics in the computed metrics count statistic.
8. WHEN RLS rules are created in Step 6, THE StepValidation component (Step 7) SHALL include those rules in the security rules count statistic.
9. THE StepValidation component (Step 7) SHALL report validation errors for any step that has zero configured items (zero selected tables, zero mapped entities, zero relationships, zero rules, zero metrics, or zero RLS rules).
10. THE Mock_Data SHALL provide pre-populated data for Steps 1 through 6 so that the Wizard is functional with realistic sample data immediately after initialization.
