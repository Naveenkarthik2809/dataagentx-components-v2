# Design Document: Domain Modeler Layout Redesign

## Overview

This design covers a layout and workflow redesign of the Domain Modeler creation wizard. The current 3-step wizard (Entities → Events → Actions) is consolidated into a 2-step wizard (Entities → Events & Actions), and each step adopts the left-sidebar / right-content split layout established by the Semantic Architect's `StepRelations` component.

The redesign targets seven areas:

1. **Two-step consolidation** — Merge the Events (step 2) and Actions (step 3) pages into a single step with sub-step tabs, reducing cognitive overhead.
2. **Left-sidebar / right-content layout** — Both wizard steps use a `w-60` left panel for item lists and a flex-1 right panel for editing, matching the Semantic Model pattern.
3. **Mock data scoping** — Step 1 (Entities) retains mock connection/table data for demonstration; Step 2 (Events & Actions) starts empty and is fully user-driven.
4. **Completed steps in sidebar** — The `DomainModelerSidebar` displays completed wizard steps with icons, mirroring `SemanticSidebar`'s progressive disclosure.
5. **Compact spacing** — Tighter padding, margins, and gaps throughout all wizard pages to maximize visible content.
6. **Zustand state management** — All wizard state (current step, sub-step, completed steps, events, actions) lives in `useModelCreationStore`.
7. **Route consolidation** — New `/events-actions` route for step 2; old `/events` and `/actions` wizard routes redirect.

### Key Design Decisions

- **CreationStep type changes from `1 | 2 | 3` to `1 | 2`**: The store's `CreationStep` type narrows to two values. Validation logic updates accordingly.
- **Sub-step state in store**: A new `activeSubStep: "events" | "actions"` field in the creation store tracks which sub-step tab is active in Step 2. This persists across navigation so returning to Step 2 restores the last viewed sub-step.
- **`completedSteps` set**: A new `Set<number>` in the creation store tracks completed steps. The sidebar reads this to render completed step indicators.
- **Step 1 layout refactor**: The current entities page uses a `w-72` connections sidebar. This changes to `w-60` to match the Semantic Architect pattern, and the stepper moves into the compact bar format.
- **Step 2 combined page**: A new `events-actions/page.tsx` route renders both events and actions content, toggled by sub-step tabs. The left panel shows either events or actions depending on the active sub-step.
- **Redirect pages**: The existing `/events/page.tsx` and `/actions/page.tsx` files are replaced with redirect logic that sends wizard-mode users to `/events-actions`.

## Architecture

The wizard architecture follows the same unidirectional data flow as the Semantic Architect wizard:

```mermaid
graph LR
    subgraph CreationStore["useModelCreationStore (Zustand)"]
        CS1[Step 1: Entities]
        CS2E[Step 2: Events]
        CS2A[Step 2: Actions]
        Meta[completedSteps / activeSubStep]
    end

    subgraph DomainStore["useDomainModelerStore (Zustand)"]
        DM[Domain Models CRUD]
    end

    subgraph Components["React Components"]
        Sidebar[DomainModelerSidebar]
        Stepper[CreationStepper]
        EntPage[Entities Page - Step 1]
        EAPage[Events & Actions Page - Step 2]
    end

    CreationStore -->|state| Components
    Components -->|actions| CreationStore
    CS1 -->|selectedTableIds| CS2E
    CS2E -->|events list| CS2A
    CreationStore -->|deploy| DomainStore
    Meta -->|completedSteps| Sidebar
```

### Component Hierarchy

```
Domain Models Layout (layout.tsx)
├── DomainModelerSidebar (fixed left, shows completed steps)
└── Page Content
    ├── Step 1: entities/page.tsx
    │   ├── CreationStepper (compact bar, 2 steps)
    │   ├── Model Name Input
    │   └── Two-column layout
    │       ├── Left: Step_Panel (w-60, connection list + Add Connection)
    │       └── Right: Content_Area (table selection grid)
    │
    ├── Step 2: events-actions/page.tsx
    │   ├── CreationStepper (compact bar, 2 steps)
    │   ├── Sub-step tabs (Events | Actions)
    │   └── Two-column layout
    │       ├── Left: Step_Panel (w-60, event or action list + Add button)
    │       └── Right: Content_Area (event editor or action config)
    │
    ├── events/page.tsx (redirect to events-actions)
    └── actions/page.tsx (redirect to events-actions)
```

## Components and Interfaces

### 1. Store Changes (`model-creation-store.ts`)

**Type change:**
```typescript
// Before
export type CreationStep = 1 | 2 | 3;

// After
export type CreationStep = 1 | 2;

export type SubStep = "events" | "actions";
```

**New state fields:**
```typescript
interface ModelCreationState {
  // ... existing fields ...
  activeSubStep: SubStep;        // which sub-step tab is active in Step 2
  completedSteps: Set<number>;   // tracks which steps are done
}
```

**New/updated actions:**
```typescript
interface ModelCreationActions {
  // ... existing actions ...
  setActiveSubStep: (sub: SubStep) => void;
  markStepComplete: (step: number) => void;
}
```

**Validation update:**
- Step 1: validates model name and at least 1 selected table (unchanged).
- Step 2: validates at least 1 event AND at least 1 action exist (combines old steps 2 and 3).
- Remove step 3 validation case.

**Deploy update:**
- Validate steps `[1, 2]` instead of `[1, 2, 3]`.

### 2. CreationStepper (`creation-stepper.tsx`)

**Redesign to match `SemanticWizardStepper` compact pattern:**

- Two step indicators: Step 1 "Entities", Step 2 "Events & Actions"
- Compact padding: `px-3 py-1.5`
- Step badges: `w-5 h-5` with `text-[10px]` font
- Step labels: `text-[9px]` uppercase tracking
- Navigation: Back (icon button), Next/Deploy (primary button), Exit (close icon button)
- Auto-saved timestamp display from store's `draftSavedAt`

**Props:**
```typescript
interface CreationStepperProps {
  currentStep: CreationStep; // 1 | 2
}
```

**Navigation logic:**
- Step 1 → "Next" validates step 1, marks step 1 complete, navigates to `/events-actions?mode=...`
- Step 2 → "Deploy Model" / "Save Model" validates both steps, calls `deploy()`
- Step 2 → "Back" navigates to `/entities?mode=...`

### 3. DomainModelerSidebar (`domain-modeler-sidebar.tsx`)

**Add completed steps section** (modeled after `SemanticSidebar`):

When the wizard is active and on a wizard page, render completed step indicators below the model name section:

```typescript
const WIZARD_STEP_ICONS: Record<number, string> = {
  1: "database",
  2: "bolt",
};

const WIZARD_STEP_LABELS: Record<number, string> = {
  1: "Entities",
  2: "Events & Actions",
};
```

Each completed step renders as:
```tsx
<div className="px-4 py-2.5 flex items-center gap-3 font-label font-semibold text-[length:var(--text-label-sm)] uppercase tracking-widest">
  <Icon name={icon} size={18} filled={isCurrentStep} />
  {label}
</div>
```

The currently active step gets `bg-surface-container-low text-primary border-l-4 border-primary`. Completed but non-active steps get `text-on-surface border-l-4 border-transparent`.

**Sidebar nav items update** for wizard mode:
- Only two links: Entities and Events & Actions (instead of three).

### 4. Entities Page (`entities/page.tsx`) — Step 1

**Layout changes:**
- Connections sidebar width: `w-72` → `w-60`
- Stepper: Replace current `CreationStepper` with compact 2-step version
- Reduce padding throughout: `p-6` → `p-4`, `p-8` → `p-4`, `gap-6` → `gap-4`
- Header bottom margin: `mb-8` → `mb-4`
- Connection cards: `p-4` → `p-3`, `py-3` → `py-2`

**Functional changes:**
- Mock data retained for connections and tables (requirement 2.6)
- "Proceed to Events" button text changes to "Proceed to Events & Actions"
- Navigation target changes from `/events?mode=...` to `/events-actions?mode=...`

### 5. Events & Actions Page (`events-actions/page.tsx`) — Step 2 (NEW)

**New page** at `frontend/app/(authenticated)/models/domain-models/events-actions/page.tsx`.

**Structure:**
```tsx
<div className="flex flex-col h-[calc(100vh-var(--topbar-height))] overflow-hidden">
  {/* Compact stepper bar */}
  <CreationStepper currentStep={2} />

  {/* Sub-step tabs */}
  <div className="flex gap-1 border-b border-outline-variant/15 px-3 py-1.5">
    <button className={activeSubStep === "events" ? "active" : ""}>Events</button>
    <button className={activeSubStep === "actions" ? "active" : ""}>Actions</button>
  </div>

  {/* Left-right split */}
  <div className="flex flex-1 min-h-0 overflow-hidden">
    {/* Left: Step_Panel (w-60) */}
    <nav className="flex w-60 shrink-0 flex-col gap-1 overflow-auto border-r border-outline-variant bg-surface p-3">
      {/* Event or action list depending on activeSubStep */}
      {/* Add button at bottom */}
    </nav>

    {/* Right: Content_Area */}
    <div className="flex-1 overflow-auto p-4">
      {/* Event editor or action config */}
    </div>
  </div>
</div>
```

**Events sub-step:**
- Left panel: list of `CreationEvent` items from store, "Add Event" button
- Right panel: event editor form (name, classification, description, trigger conditions)
- No mock data — all events created by user

**Actions sub-step:**
- Left panel: list of `ActionStep` items from store, "Add Action" button (opens action type picker)
- Right panel: action configuration form (type-specific: apply_rule, update_query, trigger_event, execute_python, call_webhook)
- No mock data — all actions created by user
- Action library rendered inline or as a dropdown in the left panel

**Compact spacing:**
- Panel containers: `p-3` or `p-4`
- List items: `py-2 px-3`
- Form gaps: `gap-3` or `gap-4`
- Header margins: `mb-4`

### 6. Redirect Pages

**`events/page.tsx`** — Replace current content with redirect:
```tsx
"use client";
import { useSearchParams, redirect } from "next/navigation";

export default function EventsRedirect() {
  const searchParams = useSearchParams();
  const mode = searchParams.get("mode");
  if (mode === "new" || mode === "edit") {
    redirect(`/models/domain-models/events-actions?mode=${mode}`);
  }
  // Non-wizard mode: render existing events view page or redirect
  redirect("/models/domain-models/events-actions");
}
```

**`actions/page.tsx`** — Same redirect pattern to `/events-actions`.

## Data Models

### CreationStep Type Change

```typescript
// Before
export type CreationStep = 1 | 2 | 3;

// After
export type CreationStep = 1 | 2;
```

### New Store Fields

```typescript
export type SubStep = "events" | "actions";

// Added to ModelCreationState
activeSubStep: SubStep;          // default: "events"
completedSteps: Set<number>;     // default: new Set()
```

### Updated Initial State

```typescript
const initialState: ModelCreationState = {
  // ... existing fields unchanged ...
  activeSubStep: "events",
  completedSteps: new Set(),
};
```

### No Backend Changes

All changes are frontend-only. The `DomainModel` type, `DomainEvent`, `EventAction`, and all other domain types remain unchanged. The store's `_pushToListing` and `deploy` methods continue to work with the same domain model shape — only the wizard flow that populates them changes.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

This feature is primarily a UI layout redesign. Most acceptance criteria are CSS/rendering checks best covered by example-based tests. However, two pieces of store logic benefit from property-based testing: data preservation across step navigation and validation correctness.

### Property 1: Step navigation preserves all wizard data

*For any* model name, set of selected table IDs, list of events (each with arbitrary name, classification, description, and triggers), list of actions (each with arbitrary type and configuration), and active sub-step value, navigating from Step 1 to Step 2 and back to Step 1 SHALL preserve all data fields without loss or mutation.

**Validates: Requirements 5.3**

### Property 2: Two-step validation correctness

*For any* model name string (including empty and whitespace-only), any set of selected table IDs (including empty), any list of events (including empty, and events with empty names), and any list of actions (including empty), `validateStep(1)` SHALL return `valid: true` if and only if the model name is non-empty after trimming AND at least one table is selected (in new mode), and `validateStep(2)` SHALL return `valid: true` if and only if at least one event exists with a non-empty name AND at least one action exists.

**Validates: Requirements 5.6**

## Error Handling

This redesign is a UI-only change with no new API calls or data persistence beyond the existing Zustand store. Error handling considerations:

1. **Empty state handling**: Both wizard steps render placeholder content when no item is selected in the left panel (icon + instructional message). Step 2 starts with empty events and actions lists, showing "No events yet" / "No actions yet" placeholders.

2. **Validation feedback**: The `validateStep` function returns specific error messages:
   - Step 1: "Model name is required" or "Select at least 1 table"
   - Step 2: "Create at least 1 event", "All events must have a name", or "Add at least 1 action"
   - These are displayed via `toast.error()` when the user attempts to proceed or deploy.

3. **Redirect safety**: The redirect pages for `/events` and `/actions` check for wizard mode query params. Non-wizard navigation (view mode) is handled gracefully — either redirecting to the combined page or rendering the existing view content.

4. **Store action safety**: All store actions handle edge cases:
   - Removing a selected event/action clears the selection ID
   - Adding items generates unique IDs via `mockId()`
   - `completedSteps` is a Set, so duplicate `markStepComplete` calls are idempotent
   - `activeSubStep` defaults to "events" and persists across navigation

5. **Deploy validation**: The deploy action validates both steps before pushing to the domain modeler store. If any step fails validation, the deploy is aborted with an error message.

6. **Auto-draft persistence**: Every store mutation triggers `autoDraft()` which updates `draftSavedAt`. The stepper bar displays this timestamp so users know their work is saved.

## Testing Strategy

### Unit Tests (Example-Based)

Unit tests cover specific UI rendering and interaction scenarios:

- **CreationStepper**: Verify exactly 2 step indicators with labels "Entities" and "Events & Actions". Verify compact padding classes (`px-3 py-1.5`). Verify "Deploy Model" button on step 2, "Next" on step 1. Verify auto-saved timestamp display.
- **DomainModelerSidebar**: Verify completed step indicators appear when `completedSteps` is non-empty. Verify correct icons ("database" for step 1, "bolt" for step 2). Verify active step has primary color highlight. Verify only 2 wizard nav links in wizard mode.
- **Entities page (Step 1)**: Verify `w-60` left panel width. Verify mock connection data is present. Verify table selection toggles work. Verify compact spacing classes.
- **Events & Actions page (Step 2)**: Verify sub-step tabs render ("Events" and "Actions"). Verify switching tabs updates left panel content. Verify empty initial state (no mock data). Verify event editor form fields. Verify action config form.
- **Redirect pages**: Verify `/events?mode=new` redirects to `/events-actions?mode=new`. Verify `/actions?mode=new` redirects to `/events-actions?mode=new`.
- **Store shape**: Verify `activeSubStep` and `completedSteps` fields exist with correct defaults. Verify `CreationStep` type is `1 | 2`.
- **Compact layout**: Snapshot or class assertion tests verifying padding/gap/margin classes across all wizard components.

### Property-Based Tests

Property-based tests use `fast-check` with Vitest. Each test runs a minimum of 100 iterations.

- **Property 1**: Generate random model names (arbitrary strings), random sets of table IDs, random arrays of events (with random names, classifications, descriptions, trigger arrays), random arrays of actions (with random types and configs), and random sub-step values. Populate the store, simulate step transitions (setStep(1) → setStep(2) → setStep(1)), and assert all fields match the original values.
  - Tag: `Feature: domain-modeler-layout-redesign, Property 1: Step navigation preserves all wizard data`

- **Property 2**: Generate random model names (including empty string, whitespace-only strings, and valid strings), random sets of table IDs (including empty), random arrays of events (including empty arrays and events with empty names), and random arrays of actions (including empty). Set the store state and call `validateStep(1)` and `validateStep(2)`. Assert `valid` matches the expected boolean based on the conditions.
  - Tag: `Feature: domain-modeler-layout-redesign, Property 2: Two-step validation correctness`

### Integration Tests

- **Wizard flow**: Navigate through both steps, create events and actions in step 2, deploy, and verify the model appears in the domain modeler store with correct data.
- **Redirect flow**: Navigate to old routes (`/events?mode=new`, `/actions?mode=new`) and verify redirect to `/events-actions?mode=new`.
- **Sidebar integration**: Verify sidebar updates as steps are completed during wizard navigation.

### Test Configuration

- Test runner: Vitest (`vitest --run`)
- Property testing library: fast-check
- Minimum iterations per property test: 100
- Test location: `frontend/__tests__/domain-modeler/` or co-located `*.test.ts` files

