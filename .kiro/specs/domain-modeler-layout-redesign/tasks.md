# Tasks

## Task 1: Update Model Creation Store for Two-Step Wizard

Update `frontend/stores/model-creation-store.ts` to support the new 2-step structure.

- [x] 1.1 Change `CreationStep` type from `1 | 2 | 3` to `1 | 2`
- [x] 1.2 Add `SubStep` type (`"events" | "actions"`) and `activeSubStep` state field with default `"events"`
- [x] 1.3 Add `completedSteps: Set<number>` state field with default `new Set()`
- [x] 1.4 Add `setActiveSubStep(sub: SubStep)` action that updates `activeSubStep` and calls `autoDraft()`
- [x] 1.5 Add `markStepComplete(step: number)` action that adds the step to `completedSteps`
- [x] 1.6 Update `validateStep` to handle only steps 1 and 2: Step 1 validates model name + table selection; Step 2 validates at least 1 event with non-empty name AND at least 1 action
- [x] 1.7 Update `deploy` to validate steps `[1, 2]` instead of `[1, 2, 3]`
- [x] 1.8 Update `reset` and `startCreation` to include `activeSubStep: "events"` and `completedSteps: new Set()` in initial state

## Task 2: Redesign CreationStepper Component

Rewrite `frontend/components/domain-modeler/creation-stepper.tsx` to match the compact `SemanticWizardStepper` pattern with 2 steps.

- [x] 2.1 Update steps array to 2 entries: Step 1 "Entities" (path: `entities`) and Step 2 "Events & Actions" (path: `events-actions`)
- [x] 2.2 Apply compact styling: container `px-3 py-1.5`, step badges `w-5 h-5 text-[10px]`, step labels `text-[9px]` uppercase tracking
- [x] 2.3 Update navigation: Next button on step 1 calls `markStepComplete(1)` then navigates to `/events-actions?mode=...`; step 2 shows Deploy/Save button
- [x] 2.4 Add Back icon button on step 2 and Exit (close) icon button matching SemanticWizardStepper pattern
- [x] 2.5 Display `draftSavedAt` timestamp from store in the stepper bar

## Task 3: Update DomainModelerSidebar with Completed Steps

Update `frontend/components/domain-modeler/domain-modeler-sidebar.tsx` to show completed wizard steps.

- [x] 3.1 Import `useModelCreationStore` and read `completedSteps`, `currentStep`, and `active` state
- [x] 3.2 Define `WIZARD_STEP_ICONS` map (`1: "database"`, `2: "bolt"`) and `WIZARD_STEP_LABELS` map (`1: "Entities"`, `2: "Events & Actions"`)
- [x] 3.3 Add completed steps section below the model name section: render each completed step with icon, label, and active step highlighting (`bg-surface-container-low text-primary border-l-4 border-primary`)
- [x] 3.4 Update wizard mode nav items to only show 2 links: Entities and Events & Actions (remove separate Actions link)
- [x] 3.5 Apply compact spacing to sidebar: reduce branding block padding (`px-4 py-4`), nav item padding (`py-2.5`), matching SemanticSidebar dimensions

## Task 4: Create Events & Actions Combined Page (Step 2)

Create `frontend/app/(authenticated)/models/domain-models/events-actions/page.tsx` as the new Step 2 page.

- [x] 4.1 Create the page file with basic structure: compact CreationStepper, sub-step tabs, and left-right split layout
- [x] 4.2 Implement sub-step tab bar with "Events" and "Actions" buttons that read/write `activeSubStep` from the creation store
- [x] 4.3 Implement Events sub-step left panel (`w-60`): list of events from store, "Add Event" button, event selection with active highlighting (left border accent)
- [x] 4.4 Implement Events sub-step right panel: event editor form with name, classification, description, and trigger conditions (port from existing events/page.tsx)
- [x] 4.5 Implement Actions sub-step left panel (`w-60`): list of actions from store, action type picker/add button, action selection with active highlighting
- [x] 4.6 Implement Actions sub-step right panel: action configuration form with type-specific fields (port from existing actions/page.tsx StepConfig component)
- [x] 4.7 Apply compact spacing throughout: `p-3`/`p-4` containers, `py-2 px-3` list items, `gap-3`/`gap-4` form fields, `mb-4` headers
- [x] 4.8 Ensure no mock data in step 2 — events and actions lists start empty, all items created by user

## Task 5: Refactor Entities Page (Step 1) Layout

Update `frontend/app/(authenticated)/models/domain-models/entities/page.tsx` for compact layout and 2-step navigation.

- [x] 5.1 Change connections sidebar width from `w-72` to `w-60`
- [x] 5.2 Apply compact spacing: reduce padding (`p-6`→`p-4`, `p-8`→`p-4`), gaps (`gap-6`→`gap-4`), header margins (`mb-8`→`mb-4`), connection card padding (`p-4`→`p-3`)
- [x] 5.3 Verify mock connection and table data is retained for step 1
- [x] 5.4 Update stepper integration to use the new 2-step CreationStepper (already handled by task 2, but verify it renders correctly on this page)

## Task 6: Create Redirect Pages for Old Routes

Replace existing events and actions pages with redirects for wizard mode.

- [x] 6.1 Update `frontend/app/(authenticated)/models/domain-models/events/page.tsx` to redirect wizard mode (`?mode=new` or `?mode=edit`) to `/models/domain-models/events-actions` with the same mode param; preserve non-wizard view mode behavior or redirect to events-actions
- [x] 6.2 Update `frontend/app/(authenticated)/models/domain-models/actions/page.tsx` to redirect wizard mode to `/models/domain-models/events-actions` with the same mode param; preserve non-wizard behavior or redirect to events-actions

## Task 7: Write Property-Based Tests

Write property-based tests for the two correctness properties identified in the design.

- [x] 7.1 Write property test for step navigation data preservation: generate random store state (model name, table IDs, events, actions, sub-step), populate store, simulate step transitions, assert all data preserved (Property 1)
- [x] 7.2 Write property test for two-step validation correctness: generate random model names, table ID sets, event lists, action lists, call validateStep(1) and validateStep(2), assert valid matches expected conditions (Property 2)

## Task 8: Write Unit Tests

Write example-based unit tests for key components and interactions.

- [-] 8.1 Write tests for CreationStepper: 2 step indicators, correct labels, compact classes, Deploy button on step 2, Next on step 1
- [~] 8.2 Write tests for DomainModelerSidebar: completed step indicators render with correct icons, active step highlighting, 2 wizard nav links
- [~] 8.3 Write tests for Events & Actions page: sub-step tabs render, switching tabs updates panel content, empty initial state, event/action CRUD flow
- [~] 8.4 Write tests for redirect pages: /events?mode=new and /actions?mode=new redirect to /events-actions?mode=new
- [~] 8.5 Write tests for store changes: activeSubStep persistence, completedSteps tracking, updated validation logic
