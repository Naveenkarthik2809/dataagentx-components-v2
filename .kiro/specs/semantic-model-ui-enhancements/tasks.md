# Implementation Plan: Semantic Model UI Enhancements

## Overview

This plan implements a series of UI refinements to the Semantic Model Builder wizard. Changes target Step 2 (renaming, field label update, inline add action, per-column toggle) and Step 3 (constrained panel, visual relationship summary, cardinality dropdown cleanup). All work is scoped to `frontend/components/semantic-architect/` and `frontend/lib/semantic-architect/`.

## Tasks

- [x] 1. Update types, constants, and store for new data model fields
  - [x] 1.1 Rename Step 2 label in WIZARD_STEPS and add `enabled` field to MappedEntity type
    - In `frontend/lib/semantic-architect/types.ts`, change the step 2 entry in `WIZARD_STEPS` from `label: "Mapping"` to `label: "Attribute Definition"`
    - Add `enabled: boolean` property to the `MappedEntity` interface
    - _Requirements: 1.1, 1.2, 4.5_

  - [x] 1.2 Update store actions for enabled toggle and default
    - In `frontend/lib/semantic-architect/store.ts`, update `addMappedEntity` to default `enabled: true` on new entities
    - Add a new `toggleMappedEntityEnabled(id: string)` action that flips the `enabled` boolean for the given entity
    - _Requirements: 4.5, 4.6_

  - [x] 1.3 Update mock data to include `enabled` field
    - In `frontend/lib/semantic-architect/mock-data/`, add `enabled: true` to every existing `MappedEntity` mock entry so the data matches the updated type
    - _Requirements: 4.5_

  - [x] 1.4 Write unit tests for store changes
    - Test that `addMappedEntity` defaults `enabled` to `true`
    - Test that `toggleMappedEntityEnabled` flips `enabled` from `true` to `false` and back
    - _Requirements: 4.5, 4.6_

- [x] 2. Implement Step 2 UI changes — label rename, inline add, and status dot toggle
  - [x] 2.1 Rename "Business Name" label to "Attribute Definition" in the mapping form
    - In `frontend/components/semantic-architect/business-mapping-form.tsx`, change the label text from "Business Name" to "Attribute Definition"
    - Ensure the input still reads from and writes to `entity.businessName`
    - _Requirements: 2.1, 2.2_

  - [x] 2.2 Replace top-level add button with inline "Add" row in entity list
    - In `frontend/components/semantic-architect/step-mapping.tsx`, remove the current top-level "Add Entity" button from the header area
    - Add an inline "Add" row at the bottom of the entity list, styled to match existing entity row font size, padding, and row height
    - Use muted/secondary text color (`text-on-surface-variant`) with a `+` icon prefix
    - On click, replace the "Add" text with an inline input field for the new entity name
    - On Enter or confirm action, call `addMappedEntity` and reset to default state
    - On Escape or cancel action, hide the input and restore the "Add" row without creating an entity
    - When no tables are selected in Step 1, disable the "Add" row with reduced opacity and a message indicating tables must be selected first
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_

  - [x] 2.3 Add per-column enabled/disabled status dot toggle
    - In `frontend/components/semantic-architect/step-mapping.tsx`, add a clickable status dot before each entity name in the entity list
    - Display a green dot (primary color token) when `enabled: true` and a grey dot (`on-surface-variant`) when `enabled: false`
    - On click, call `toggleMappedEntityEnabled(entity.id)` with `e.stopPropagation()` to prevent row selection
    - Include an `aria-label` for accessibility (e.g., "Disable {entityName}" / "Enable {entityName}")
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.6_

  - [x] 2.4 Write unit tests for Step 2 UI changes
    - Test StepNavigator renders "02 Attribute Definition" for step 2
    - Test BusinessMappingForm displays "Attribute Definition" label instead of "Business Name"
    - Test inline "Add" row appears after entity list with `+` icon and muted styling
    - Test clicking "Add" shows inline input; typing a name and pressing Enter adds entity to store
    - Test pressing Escape on inline input cancels without creating entity
    - Test "Add" row is disabled when no tables are selected
    - Test green dot renders for `enabled: true` entities and grey dot for `enabled: false`
    - Test clicking status dot toggles entity `enabled` state in store
    - _Requirements: 1.1, 1.2, 2.1, 3.1, 3.2, 3.4, 3.5, 3.6, 3.7, 4.1, 4.2, 4.3, 4.4_

- [x] 3. Checkpoint — Verify Step 2 changes
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Implement Step 3 UI changes — constrained panel, relationship summary, and cardinality cleanup
  - [x] 4.1 Constrain relationship panel dimensions
    - In `frontend/components/semantic-architect/step-relations.tsx`, wrap the `RelationConfigurator` rendering area with a container that has `max-w-[600px]`, `max-h-[70vh]`, and `overflow-y-auto`
    - Keep the panel left-aligned within the main content area
    - _Requirements: 5.1, 5.2, 5.3, 5.4_

  - [x] 4.2 Create RelationshipSummaryView component
    - Create new file `frontend/components/semantic-architect/relationship-summary-view.tsx`
    - Accept a `relationships` prop typed as `Relationship[]`
    - Render each relationship as a horizontal card showing source entity, cardinality label, join type, and target entity
    - Use `text-on-surface` for entity names and `text-on-surface-variant` for cardinality/join type on the connecting line
    - Display an empty state message "No relationships defined yet" with a link icon when the array is empty
    - _Requirements: 6.2, 6.5, 6.6_

  - [x] 4.3 Integrate RelationshipSummaryView into Step 3 layout
    - In `frontend/components/semantic-architect/step-relations.tsx`, convert the main content area to a two-column layout
    - Left column: the constrained `RelationConfigurator` area (from task 4.1)
    - Right column: a `<aside>` panel (width ~288px / `w-72`) with border-left, containing `<RelationshipSummaryView>` fed from the store's `relationships` array
    - The summary view updates reactively when relationships are added or removed
    - _Requirements: 6.1, 6.3, 6.4_

  - [x] 4.4 Clean up CardinalityBadge import in relation configurator
    - In `frontend/components/semantic-architect/relation-configurator.tsx`, remove the unused `CardinalityBadge` import if present
    - Confirm the `<select>` dropdown for cardinality is already in place with options "1:1", "1:N", "N:1", "N:M" from `CARDINALITY_OPTIONS`
    - Verify the dropdown displays the currently selected cardinality and updates the store on change
    - _Requirements: 7.1, 7.2, 7.3, 7.4_

  - [x] 4.5 Write unit tests for Step 3 UI changes
    - Test relationship panel wrapper has `max-w-[600px]` and `max-h-[70vh]` classes
    - Test `RelationshipSummaryView` renders source entity, cardinality, join type, and target entity for each relationship
    - Test `RelationshipSummaryView` displays empty state message when no relationships exist
    - Test cardinality `<select>` element has options "1:1", "1:N", "N:1", "N:M"
    - Test changing cardinality dropdown value updates the store
    - _Requirements: 5.1, 5.2, 6.2, 6.5, 7.1, 7.2, 7.3_

- [x] 5. Final checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirement acceptance criteria for traceability
- The design confirms no backend or API changes are needed — all work is frontend-only
- The `StepNavigator` reads labels dynamically from `WIZARD_STEPS`, so the label rename in task 1.1 automatically propagates
- The cardinality dropdown already exists in `RelationConfigurator`; task 4.4 is a cleanup/verification step
- Checkpoints at tasks 3 and 5 ensure incremental validation
