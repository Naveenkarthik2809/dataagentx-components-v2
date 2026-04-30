# Implementation Plan: Semantic Model Stepper Redesign

## Overview

This plan implements a UI redesign of the 7-step Semantic Models wizard to improve information density, consistency, and usability. Changes include compact layout (CSS class swaps), store cleanup, sidebar progressive disclosure on the builder page, editor tabs on RelationConfigurator, icon additions to RuleBuilder tabs, and removal of the "Model Blueprint Preview" heading in Step 7. All changes are TypeScript/React with Tailwind CSS.

## Tasks

- [x] 1. Store cleanup — remove `mappingActiveTab` state and action
  - [x] 1.1 Remove `mappingActiveTab` state and `setMappingActiveTab` action from `frontend/lib/semantic-architect/store.ts`
    - Remove the `mappingActiveTab` property from the state interface and initial state
    - Remove the `setMappingActiveTab` action from the actions interface and implementation
    - Remove the import of `setMappingActiveTab` type reference if any component imports it
    - _Requirements: 4.4_

- [x] 2. Compact layout changes across all step components
  - [x] 2.1 Update `step-navigator.tsx` — reduce step button padding from `px-4` to `px-3`
    - In `frontend/components/semantic-architect/step-navigator.tsx`, change `px-4` to `px-3` on the step button className
    - _Requirements: 1.4_
  - [x] 2.2 Update `table-card.tsx` — reduce padding from `p-4` to `p-3` and gap from `gap-3` to `gap-2`
    - In `frontend/components/semantic-architect/table-card.tsx`, change `p-4` to `p-3` on the outer button and `gap-3` to `gap-2`
    - _Requirements: 1.2, 1.5_
  - [x] 2.3 Update `step-tables.tsx` — reduce left panel width from `w-64` to `w-60`, main area padding from `p-6` to `p-4`, grid gap from `gap-4` to `gap-3`
    - In `frontend/components/semantic-architect/step-tables.tsx`, change `w-64` to `w-60`, `p-6` to `p-4`, and `gap-4` to `gap-3`
    - _Requirements: 1.1, 1.3_
  - [x] 2.4 Update `step-relations.tsx` — reduce left panel width from `w-64` to `w-60`
    - In `frontend/components/semantic-architect/step-relations.tsx`, change `w-64` to `w-60` on the left nav panel
    - _Requirements: 1.3_
  - [x] 2.5 Update `step-rules.tsx` — reduce left panel width from `w-64` to `w-60` and main area padding from `p-6` to `p-4`
    - In `frontend/components/semantic-architect/step-rules.tsx`, change `w-64` to `w-60` and `p-6` to `p-4`
    - _Requirements: 1.1, 1.3_
  - [x] 2.6 Update `step-metrics.tsx` — reduce left panel width from `w-64` to `w-60` and main area padding from `p-6` to `p-4`
    - In `frontend/components/semantic-architect/step-metrics.tsx`, change `w-64` to `w-60` and `p-6` to `p-4`
    - _Requirements: 1.1, 1.3_
  - [x] 2.7 Update `step-validation.tsx` — remove "Model Blueprint Preview" heading
    - In `frontend/components/semantic-architect/step-validation.tsx`, remove the `<h1>` element containing "Model Blueprint Preview"
    - _Requirements: 3.3_
  - [x] 2.8 Update builder `page.tsx` — reduce spacing: `mt-6` → `mt-2`, `mt-4` → `mt-2`, `pt-4` → `pt-3`
    - In `frontend/app/(authenticated)/models/semantic/builder/page.tsx`, change the spacer `mt-6` to `mt-2`, the step content wrapper `mt-4` to `mt-2`, and the bottom bar `pt-4` to `pt-3`
    - _Requirements: 1.1_

- [x] 3. Checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Sidebar progressive disclosure on builder page
  - [x] 4.1 Update `semantic-sidebar.tsx` to show completed steps on the builder page
    - In `frontend/components/semantic-architect/semantic-sidebar.tsx`, add a new section that renders completed steps when `isBuilderPage && completedSteps.size > 0`
    - Filter `WIZARD_STEPS` by membership in `completedSteps` set and render each with a check icon
    - Ensure steps are displayed in ascending order (1 through 7)
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_

- [ ] 5. RelationConfigurator editor tabs
  - [ ] 5.1 Add Visual Picker / SQL Editor / AI Assistant tabs to `relation-configurator.tsx`
    - In `frontend/components/semantic-architect/relation-configurator.tsx`, add the `EDITOR_TABS` constant matching the pattern used by other editors
    - Add local `activeTab` state with `useState<"visual" | "sql" | "ai">("visual")`
    - Wrap existing visual form content in a tab panel shown when `activeTab === "visual"`
    - Add a SQL Editor tab panel with a textarea pre-populated with a JOIN expression derived from the relationship
    - Add an AI Assistant tab panel with prompt textarea, generate button, and apply functionality
    - Use the same tab button styling as BusinessMappingForm and MetricEditor (active: `bg-primary text-on-primary`, inactive: `bg-surface-container-low text-on-surface-variant`)
    - _Requirements: 6.2, 6.6, 6.7_

- [ ] 6. RuleBuilder tab styling — add icons to tab buttons
  - [ ] 6.1 Update `rule-builder.tsx` to add icons to the tab buttons matching the `EDITOR_TABS` pattern
    - In `frontend/components/semantic-architect/rule-builder.tsx`, update the `TABS` constant to include icon names (`tune`, `code`, `auto_awesome`)
    - Render `<Icon>` components inside each tab button alongside the label text
    - _Requirements: 6.3, 6.7_

- [ ] 7. Checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 8. Property-based tests for correctness properties
  - [ ] 8.1 Write property test for completed steps ordering
    - **Property 1: Completed steps are always displayed in ascending step order**
    - Generate random subsets of `[1,2,3,4,5,6,7]` in random insertion order, filter `WIZARD_STEPS` by membership in the resulting Set, assert output is in ascending step order
    - Use `fast-check` with Vitest, minimum 100 iterations
    - **Validates: Requirements 2.2**
  - [ ] 8.2 Write property test for column masking store round-trip
    - **Property 2: Column masking store round-trip**
    - Generate random column names, entity names, and masking patterns, call `updateColumnMasking` on a fresh store, assert the store contains the expected entry
    - Use `fast-check` with Vitest, minimum 100 iterations
    - **Validates: Requirements 7.6**
  - [ ] 8.3 Write property test for topology canvas reflecting store state
    - **Property 3: Topology canvas reflects store state**
    - Generate random arrays of tables with random `selected` flags and random relationships, run the `layoutNodes` function and edge filtering logic, assert node count equals selected table count and edge count equals relationships with both entities in the selected set
    - Use `fast-check` with Vitest, minimum 100 iterations
    - **Validates: Requirements 8.1, 8.2, 8.3, 8.4**
  - [ ] 8.4 Write property test for validation summary reflecting store state
    - **Property 4: Validation summary reflects store state**
    - Generate random store states with varying counts (0–10) of selected tables, mapped entities, relationships, rules, metrics, and RLS rules, call `getStepValidation`, assert `valid` is true iff all counts > 0 and each zero-count step produces a pending error
    - Use `fast-check` with Vitest, minimum 100 iterations
    - **Validates: Requirements 8.7, 9.6, 9.7, 9.8, 9.9**

- [ ] 9. Final checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document
- The design confirms that `types.ts`, `business-mapping-form.tsx`, `step-mapping.tsx`, `metric-editor.tsx`, `topology-canvas.tsx`, `step-security.tsx`, and `mock-data/` require no changes — they are already compliant
