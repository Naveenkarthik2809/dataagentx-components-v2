# Requirements Document

## Introduction

This feature enhances the Semantic Model Builder UI across two wizard steps. Step 2 ("Mapping") is renamed to "Attribute Definition" with updated field labels, a new column-level "Add" action replacing the top-level custom column button, and per-column enabled/disabled toggles with color-coded status dots. Step 3 ("Relationships") receives a constrained relationship panel, a visual relationship summary on the right side, and a dropdown selector replacing the cardinality toggle.

## Glossary

- **Wizard**: The multi-step Semantic Model Builder interface defined in `WIZARD_STEPS` (types.ts), navigated via `StepNavigator`.
- **Step_Navigator**: The component (`step-navigator.tsx`) that renders step labels and handles step transitions in the wizard.
- **Attribute_Definition_Step**: The wizard step (currently labeled "Mapping", step number 2) where users define business attributes for selected entities.
- **Business_Mapping_Form**: The right-panel form component (`business-mapping-form.tsx`) that displays editable fields for a selected mapped entity.
- **Mapped_Entity**: A data object representing a business attribute with properties including `businessName`, `dataType`, `entityType`, `sqlExpression`, governance tags, and source columns.
- **Entity_List**: The left-panel navigation in `step-mapping.tsx` that lists all mapped entities and allows selection, addition, and removal.
- **Enabled_Status**: A boolean property on a Mapped_Entity indicating whether the column is active (green dot) or inactive (grey dot) in the UI.
- **Relationship_Panel**: The `RelationConfigurator` component that displays source/target entity selectors, cardinality, join type, key mapping, and alias fields for a selected relationship.
- **Relationship_Summary_View**: A new visual panel on the right side of Step 3 that displays all defined relationships as connected nodes for validation purposes.
- **Cardinality_Selector**: A dropdown (`<select>`) element replacing the current toggle-based cardinality switcher, offering options "1:1", "1:N", "N:1", and "N:M".
- **Step_Relations**: The wizard step (step number 3) where users define relationships between entities.

## Requirements

### Requirement 1: Rename Step 2 Label from "Mapping" to "Attribute Definition"

**User Story:** As a data modeler, I want the step 2 label to read "Attribute Definition" instead of "Mapping", so that the step name accurately reflects its purpose of defining business attributes.

#### Acceptance Criteria

1. THE Step_Navigator SHALL display the label "Attribute Definition" for wizard step number 2.
2. WHEN the Wizard renders step 2, THE Step_Navigator SHALL show "02 Attribute Definition" as the step indicator text.
3. THE Wizard SHALL preserve all existing step navigation behavior after the label rename, including step accessibility rules and completed-step tracking.

### Requirement 2: Rename "Business Name" Field Label to "Attribute Definition"

**User Story:** As a data modeler, I want the "Business Name" field label in the step 2 form to read "Attribute Definition", so that the terminology is consistent with the step's new name.

#### Acceptance Criteria

1. WHEN a Mapped_Entity is selected in the Attribute_Definition_Step, THE Business_Mapping_Form SHALL display the label "Attribute Definition" instead of "Business Name" for the entity name input field.
2. THE Business_Mapping_Form SHALL continue to read from and write to the `businessName` property of the Mapped_Entity when the user edits the "Attribute Definition" field.

### Requirement 3: Replace Top-Level Add Button with Inline Add Action

**User Story:** As a data modeler, I want an "Add" entry positioned below the existing column list that visually blends with the column names, so that adding new entities feels like a natural extension of the list rather than a separate action.

#### Acceptance Criteria

1. THE Entity_List SHALL NOT display the current top-level "Add Entity" button in the border-separated header area.
2. THE Entity_List SHALL display an "Add" text entry below the last item in the entity list, styled to match the same font size, padding, and row height as existing column name entries so it blends seamlessly into the list.
3. THE "Add" entry SHALL use a muted or secondary text color (e.g., on-surface-variant) and a "+" icon prefix to distinguish it as an action while maintaining visual consistency with column rows.
4. WHEN the user clicks the "Add" entry, THE Entity_List SHALL replace it with an inline input field for entering the new entity name, styled consistently with the column list rows.
5. WHEN the user confirms the new entity name (by pressing Enter or clicking a confirm action), THE Entity_List SHALL create a new Mapped_Entity and append it to the list.
6. WHEN the user cancels the inline input (by pressing Escape or clicking a cancel action), THE Entity_List SHALL hide the input field and restore the "Add" entry without creating a new entity.
7. IF no tables are selected in Step 1, THEN THE Entity_List SHALL disable the "Add" entry and display a message indicating that tables must be selected first.

### Requirement 4: Per-Column Enabled/Disabled Toggle with Status Dot

**User Story:** As a data modeler, I want each column in the entity list to show an enabled/disabled toggle with a color-coded dot, so that I can quickly see and control which columns are active.

#### Acceptance Criteria

1. THE Entity_List SHALL display a status indicator dot next to each Mapped_Entity name.
2. WHILE a Mapped_Entity has Enabled_Status set to true, THE Entity_List SHALL display a green dot (using the primary or a green color token) next to the entity name.
3. WHILE a Mapped_Entity has Enabled_Status set to false, THE Entity_List SHALL display a grey dot (using the on-surface-variant color token) next to the entity name.
4. WHEN the user clicks the status dot of a Mapped_Entity, THE Entity_List SHALL toggle the Enabled_Status between true and false.
5. THE Mapped_Entity data type SHALL include an `enabled` boolean property that defaults to true for newly created entities.
6. THE Entity_List SHALL persist the Enabled_Status in the Zustand store so that toggling is reflected across re-renders.

### Requirement 5: Constrained Relationship Panel Dimensions

**User Story:** As a data modeler, I want the "New Relationship" panel to have a fixed, reasonable size instead of spanning the full viewport, so that the layout looks consistent across different screen resolutions.

#### Acceptance Criteria

1. THE Relationship_Panel SHALL render with a fixed maximum width that does not exceed 600 pixels.
2. THE Relationship_Panel SHALL render with a fixed maximum height that does not exceed 70% of the viewport height.
3. THE Relationship_Panel SHALL be scrollable vertically when its content exceeds the fixed maximum height.
4. THE Relationship_Panel SHALL remain visually centered or left-aligned within the main content area of Step_Relations.

### Requirement 6: Visual Relationship Summary View

**User Story:** As a data modeler, I want to see a visual summary of all defined relationships on the right side of the relationships step, so that I can validate the connections between entities at a glance.

#### Acceptance Criteria

1. THE Step_Relations SHALL display a Relationship_Summary_View panel on the right side of the layout, alongside the Relationship_Panel.
2. THE Relationship_Summary_View SHALL display each defined relationship as a visual connection showing source entity, cardinality, and target entity.
3. WHEN a new relationship is added, THE Relationship_Summary_View SHALL update to include the new connection.
4. WHEN a relationship is removed, THE Relationship_Summary_View SHALL update to remove the corresponding connection.
5. WHEN no relationships are defined, THE Relationship_Summary_View SHALL display an empty state message indicating no relationships exist.
6. THE Relationship_Summary_View SHALL visually distinguish each relationship using the cardinality label and join type.

### Requirement 7: Replace Cardinality Toggle with Dropdown Selector

**User Story:** As a data modeler, I want to select the relationship cardinality from a dropdown menu instead of cycling through a toggle, so that I can directly choose the cardinality type I need.

#### Acceptance Criteria

1. THE Relationship_Panel SHALL display a Cardinality_Selector as a `<select>` dropdown element instead of the current toggle-based `CardinalityBadge` click-to-cycle control.
2. THE Cardinality_Selector SHALL present the options "1:1", "1:N", "N:1", and "N:M" when opened.
3. WHEN the user selects a cardinality option from the Cardinality_Selector, THE Relationship_Panel SHALL update the relationship's cardinality property in the store.
4. THE Cardinality_Selector SHALL display the currently selected cardinality value as its default selection.
