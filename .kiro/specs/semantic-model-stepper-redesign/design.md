# Design Document: Semantic Model Stepper Redesign

## Overview

This design covers a UI redesign of the 7-step Semantic Models wizard in the DataAgentX frontend. The goal is to improve information density, consistency, and usability across all wizard steps without changing the underlying data model or step flow.

The redesign targets nine areas:

1. **Compact layout** — Reduce padding, margins, and spacing across all steps to maximize visible content.
2. **Sidebar progressive disclosure** — Show completed step labels in the sidebar on both wizard pages and the builder page.
3. **Description removal** — Strip description text from step navigator, sidebar, cards, and list items.
4. **Step 2 unified list** — Remove the old tab switcher (Custom Calculation / Properties / Governance) and the "Mapped Business Entities" summary section; show a single entity list.
5. **Consistent left-right layout** — Steps 2–6 all follow the same pattern: left list panel + right editor panel.
6. **Editor Tab Switcher everywhere** — Visual Picker / SQL Editor / AI Assistant tabs on all editor panels (Steps 2–6). Most already have them; RelationConfigurator needs them added.
7. **Step 6 scope reduction** — Remove Column Masking and Role Assignments UI from Step 6; Column Masking stays in Step 2's BusinessMappingForm.
8. **Dynamic Step 7 topology** — TopologyCanvas already renders from store state; ensure it reflects selected tables and relationships accurately.
9. **Centralized mock data** — Already in place; verify all steps consume it and Step 7 statistics reflect all prior steps.

### Key Design Decisions

- **No type changes**: The `types.ts` file is already correct. All changes are to components and the store.
- **Store cleanup**: Remove `mappingActiveTab` and `setMappingActiveTab` from the Zustand store since the old Step 2 tabs are being removed. Editor tabs (Visual/SQL/AI) in individual components use local `useState`, not the store.
- **Sidebar builder page fix**: The sidebar currently shows completed steps only when `showWizardNav && wizardActive` is true (i.e., on wizard step pages with `?mode=new` or `?mode=edit`). On the builder page (`/models/semantic/builder`), it shows a "Builder" link but no wizard progress. The fix is to also render the completed-steps section on the builder page when `completedSteps.size > 0`.
- **RelationConfigurator is the only editor missing tabs**: BusinessMappingForm, RuleBuilder, MetricEditor, and StepSecurity all already have Visual Picker / SQL Editor / AI Assistant tabs. Only RelationConfigurator needs them added.
- **Tailwind class changes only for compact layout**: Padding/spacing changes are purely CSS class swaps (e.g., `p-6` → `p-4`, `px-4` → `px-3`, `gap-4` → `gap-1`, `mt-6` → `mt-2`).

## Architecture

The wizard architecture remains unchanged. The system follows a unidirectional data flow:

```mermaid
graph LR
    subgraph Store["Zustand Store (store.ts)"]
        S1[Step 1: Tables]
        S2[Step 2: Mapping]
        S3[Step 3: Relations]
        S4[Step 4: Rules]
        S5[Step 5: Metrics]
        S6[Step 6: Security]
        S7[Step 7: Validation]
    end

    subgraph MockData["Mock Data (mock-data/)"]
        MD[Centralized Exports]
    end

    subgraph Components["React Components"]
        Nav[StepNavigator]
        Sidebar[SemanticSidebar]
        Builder[Builder Page]
        Steps[Step Components 1-7]
    end

    MD -->|initializes| Store
    Store -->|state| Components
    Components -->|actions| Store
    S1 -->|selected tables| S2
    S2 -->|mapped entities| S3
    S1 -->|selected tables| S3
    S3 -->|relationships| S7
    S4 -->|rules| S7
    S5 -->|metrics| S7
    S6 -->|RLS rules| S7
    S1 -->|selected tables| S7
```

### Component Hierarchy

```
Builder Page (page.tsx)
├── StepNavigator (compact px-3 buttons)
├── StepContent (switch on currentStep)
│   ├── Step 1: StepTables (left connections + right table grid — distinct layout)
│   ├── Step 2: StepMapping (left entity list + right BusinessMappingForm)
│   ├── Step 3: StepRelations (left relation list + right RelationConfigurator)
│   ├── Step 4: StepRules (left rule list + right RuleBuilder)
│   ├── Step 5: StepMetrics (left metric list + right MetricEditor)
│   ├── Step 6: StepSecurity (left RLS list + right RLS editor)
│   └── Step 7: StepValidation (TopologyCanvas + statistics)
└── Bottom Bar (Previous / Step X of 7 / Save Draft / Next|Deploy)

SemanticSidebar (separate, fixed left)
├── Brand + New Model button
├── Models link
├── Completed steps section (shown on wizard pages AND builder page)
└── Builder link
```

## Components and Interfaces

### 1. Store Changes (`store.ts`)

**Remove:**
- `mappingActiveTab` state property (type: `"calculation" | "properties" | "governance"`)
- `setMappingActiveTab` action

These were used for the old Step 2 tab switcher which is being removed. The editor tabs (Visual/SQL/AI) in BusinessMappingForm use local React state.

**No other store changes needed.** The `columnMaskings`, `updateColumnMasking`, `roleAssignments`, and `toggleRoleEntityAccess` remain for backward compatibility and Step 2 usage.

### 2. SemanticSidebar (`semantic-sidebar.tsx`)

**Change:** Show completed steps on the builder page in addition to wizard step pages.

Current logic:
```tsx
const showWizardNav = isOnWizardPage && isWizardMode;
// ...
{showWizardNav && wizardActive && ( /* completed steps */ )}
```

New logic: Also render the completed-steps section when `isBuilderPage && completedSteps.size > 0`:
```tsx
const showCompletedSteps = (showWizardNav && wizardActive) || (isBuilderPage && completedSteps.size > 0);
// ...
{showCompletedSteps && ( /* completed steps */ )}
```

### 3. StepNavigator (`step-navigator.tsx`)

**Change:** Reduce horizontal padding from `px-4` to `px-3` on step buttons. No description text exists currently — this is already compliant with Requirement 3.

### 4. StepTables (`step-tables.tsx`) + TableCard (`table-card.tsx`)

**StepTables changes:**
- Left panel: reduce width from `w-64` to `w-60` for consistency with Steps 2–6
- Main area: reduce padding from `p-6` to `p-4`
- Table grid: reduce gap from `gap-4` to `gap-3`

**TableCard changes:**
- Reduce padding from `p-4` to `p-3`
- Reduce gap between checkbox and content from `gap-3` to `gap-2`

### 5. StepMapping (`step-mapping.tsx`)

**Already has left-right layout.** Changes:
- Left panel already uses `w-60` — compliant
- No tabs to remove (the old tabs were in the store's `mappingActiveTab`, not rendered in StepMapping)
- No "Mapped Business Entities" section exists — already compliant

### 6. BusinessMappingForm (`business-mapping-form.tsx`)

**No changes needed.** Already has:
- Visual Picker / SQL Editor / AI Assistant tabs (local state)
- Column Masking section for source columns
- All entity fields in a single scrollable form

### 7. RelationConfigurator (`relation-configurator.tsx`)

**Major change:** Add Editor Tab Switcher (Visual Picker / SQL Editor / AI Assistant).

Current: Renders a single visual form with entity cards, key mapping, join type, alias, and remove button.

New structure:
```tsx
<div className="flex h-full flex-col overflow-hidden">
  {/* Editor Tab Switcher */}
  <div className="flex shrink-0 gap-1 border-b border-outline-variant px-4 py-2">
    {EDITOR_TABS.map(tab => (
      <button ...>{tab.label}</button>
    ))}
  </div>

  <div className="flex-1 overflow-auto p-4">
    {activeTab === "visual" && ( /* existing visual form */ )}
    {activeTab === "sql" && ( /* SQL textarea for join expression */ )}
    {activeTab === "ai" && ( /* AI prompt + generate interface */ )}
  </div>
</div>
```

The SQL tab will show a textarea pre-populated with a JOIN expression derived from the relationship's source/target entities, keys, and join type. The AI tab will follow the same pattern as other editors (prompt textarea + generate button + apply).

### 8. StepRules (`step-rules.tsx`) + RuleBuilder (`rule-builder.tsx`)

**StepRules:** Reduce main area padding from `p-6` to `p-4`.

**RuleBuilder:** Already has Visual/SQL/AI tabs. Ensure tab button styling matches the standard pattern (active: `bg-primary text-on-primary`, inactive: `bg-surface-container-low text-on-surface-variant`). Currently uses `px-4 py-2` for tab buttons — add icon to match other editors' `EDITOR_TABS` pattern with `Icon` component.

### 9. StepMetrics (`step-metrics.tsx`) + MetricEditor (`metric-editor.tsx`)

**StepMetrics:** Reduce main area padding from `p-6` to `p-4`. Left panel already uses `w-64` — change to `w-60` for consistency.

**MetricEditor:** Already has Visual/SQL/AI tabs with consistent styling. No changes needed.

### 10. StepSecurity (`step-security.tsx`)

**Already has left-right layout and editor tabs.** Changes:
- Remove any Column Masking UI (none currently rendered in StepSecurity — already compliant)
- Remove any Role Assignments UI (none currently rendered — already compliant)
- The mock data already has empty `roleAssignments` and `columnMaskings` arrays

No component changes needed for StepSecurity.

### 11. StepValidation (`step-validation.tsx`)

**Changes:**
- Remove the "Model Blueprint Preview" `<h1>` heading text
- Reduce outer padding from `p-4` to compact values
- TopologyCanvas already renders dynamically from store state (selected tables + relationships)
- Statistics section already reads from store: `mappedEntities.length`, `relationships.length`, `metrics.length`, `rlsRules.length`, `rules.length`, and computed `totalColumns`

### 12. TopologyCanvas (`topology-canvas.tsx`)

**No changes needed.** Already:
- Renders one node per selected table (`tables.filter(t => t.selected)`)
- Renders edges from `relationships` array where both entities match selected table names
- Shows cardinality labels on edges
- Shows table name as header and columns listed below each node

### 13. Builder Page (`page.tsx`)

**Compact spacing changes:**
- `mt-6` (spacer between back link and navigator) → `mt-2`
- `mt-4` (between navigator and step content) → `mt-2`
- `pt-4` (bottom bar) → `pt-3`

## Data Models

No changes to the data model. All types in `frontend/lib/semantic-architect/types.ts` remain as-is:

- `WizardStep`: `1 | 2 | 3 | 4 | 5 | 6 | 7`
- `WIZARD_STEPS`: Array of `{ step, label, number }` for all 7 steps
- `SchemaTable`, `MappedEntity`, `Relationship`, `ValidationRule`, `Metric`, `RlsRule` — unchanged
- `RoleAssignment`, `ColumnMasking` — retained in types and store for backward compatibility
- `MaskingPattern` — used by BusinessMappingForm in Step 2

The only store-level change is removing `mappingActiveTab` (state) and `setMappingActiveTab` (action).


## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

While this feature is primarily a UI redesign (layout, styling, component structure), there are several pieces of pure logic that benefit from property-based testing: the sidebar step ordering, the store's column masking persistence, the topology canvas node/edge derivation, and the validation summary computation. These are all pure functions or deterministic derivations from store state.

### Property 1: Completed steps are always displayed in ascending step order

*For any* subset of wizard steps (1–7) added to the `completedSteps` set in any order, filtering `WIZARD_STEPS` by membership in that set SHALL always produce steps in ascending order (1, 2, 3, …, 7).

**Validates: Requirements 2.2**

### Property 2: Column masking store round-trip

*For any* valid column name, entity name, and masking pattern, calling `updateColumnMasking(column, entity, pattern)` on the store SHALL result in the store's `columnMaskings` array containing an entry where `column`, `entity`, and `currentPattern` match the provided values.

**Validates: Requirements 7.6**

### Property 3: Topology canvas reflects store state

*For any* set of tables with arbitrary `selected` flags and any set of relationships, the topology layout function SHALL produce exactly one node per table where `selected === true`, and the rendered edges SHALL include exactly those relationships where both `sourceEntity` and `targetEntity` match the name of a selected table.

**Validates: Requirements 8.1, 8.2, 8.3, 8.4**

### Property 4: Validation summary reflects store state

*For any* store state with arbitrary counts of selected tables, mapped entities, relationships, validation rules, metrics, and RLS rules, the `getStepValidation` function SHALL return `valid: true` if and only if all six counts are greater than zero, and SHALL include a pending error message for each step whose count is zero.

**Validates: Requirements 8.7, 9.6, 9.7, 9.8, 9.9**

## Error Handling

This redesign is a UI-only change with no new API calls, network requests, or data persistence beyond the existing Zustand store. Error handling considerations:

1. **Empty state handling**: Each step's Right_Editor already renders a placeholder when no item is selected (icon + "Select an item" message). This pattern is maintained across all steps.

2. **Disabled Add buttons**: When no tables are selected in Step 1, the Add buttons in Steps 2–6 are disabled with explanatory text ("Select entities in Step 1 first"). This prevents invalid state creation.

3. **Store action safety**: All store actions (add, remove, update) handle edge cases:
   - Removing a selected item clears the selection (`selectedRuleId`, `selectedMetricId`, etc.)
   - Adding items generates unique IDs via `Date.now()`
   - Toggle actions are idempotent

4. **Sidebar graceful degradation**: If `completedSteps` is empty, the completed-steps section is not rendered. If the wizard is not active on the builder page, the section only shows if there are completed steps.

5. **TopologyCanvas empty state**: When no tables are selected, the canvas shows "No tables selected — go to Step 1" instead of an empty diagram.

6. **Validation errors**: `getStepValidation()` returns specific error messages per step, displayed in the Step 7 validation status card. The Deploy button checks validation before proceeding.

## Testing Strategy

### Unit Tests (Example-Based)

Unit tests cover specific UI rendering and interaction scenarios:

- **Compact layout verification**: Snapshot tests for each step component verifying correct Tailwind classes (padding, gap, width).
- **StepNavigator**: Verify `px-3` padding on step buttons, no description text rendered.
- **TableCard**: Verify `p-3` padding, `gap-2` between checkbox and content.
- **SemanticSidebar**: Verify completed steps render on builder page when `completedSteps.size > 0`. Verify no steps shown when set is empty.
- **StepMapping**: Verify no tab switcher rendered, single entity list present.
- **RelationConfigurator**: Verify three editor tabs (Visual Picker, SQL Editor, AI Assistant) are rendered. Verify tab switching shows correct content. Verify unsaved edits persist across tab switches.
- **StepSecurity**: Verify no Column Masking UI, no Role Assignments UI.
- **StepValidation**: Verify "Model Blueprint Preview" heading is removed. Verify statistics match store state.
- **Store cleanup**: Verify `mappingActiveTab` and `setMappingActiveTab` are not present in the store.
- **Editor tab consistency**: Verify all editor components (BusinessMappingForm, RelationConfigurator, RuleBuilder, MetricEditor, StepSecurity) use the same tab styling pattern.

### Property-Based Tests

Property-based tests use `fast-check` (already in devDependencies) with Vitest. Each test runs a minimum of 100 iterations.

- **Property 1**: Generate random subsets of `[1,2,3,4,5,6,7]` in random insertion order. Filter `WIZARD_STEPS` by the resulting Set. Assert the output is in ascending step order.
  - Tag: `Feature: semantic-model-stepper-redesign, Property 1: Completed steps are always displayed in ascending step order`

- **Property 2**: Generate random column names, entity names, and masking patterns. Call `updateColumnMasking` on a fresh store. Assert the store contains the expected entry.
  - Tag: `Feature: semantic-model-stepper-redesign, Property 2: Column masking store round-trip`

- **Property 3**: Generate random arrays of tables (with random `selected` flags) and random relationships. Run the `layoutNodes` function and edge filtering logic. Assert node count equals selected table count and edge count equals relationships with both entities in the selected set.
  - Tag: `Feature: semantic-model-stepper-redesign, Property 3: Topology canvas reflects store state`

- **Property 4**: Generate random store states with varying counts (0–10) of selected tables, mapped entities, relationships, rules, metrics, and RLS rules. Call `getStepValidation`. Assert `valid` is true iff all counts > 0, and each zero-count step produces a pending error.
  - Tag: `Feature: semantic-model-stepper-redesign, Property 4: Validation summary reflects store state`

### Integration Tests

- **Step data flow**: Verify that selecting tables in Step 1 makes them available in Step 2's source column picker, Step 3's entity dropdowns, and Step 7's topology canvas.
- **End-to-end wizard flow**: Navigate through all 7 steps, verify each step renders correctly with mock data, and verify the Deploy button works when all steps are complete.

### Test Configuration

- Test runner: Vitest 4 (`vitest --run`)
- Property testing library: fast-check 4
- Minimum iterations per property test: 100
- Test location: `frontend/__tests__/semantic-architect/` or co-located `*.test.ts` files
