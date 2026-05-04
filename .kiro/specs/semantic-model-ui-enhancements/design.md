# Design Document: Semantic Model UI Enhancements

## Overview

This design covers a set of UI refinements to the Semantic Model Builder wizard, targeting Step 2 ("Mapping" → "Attribute Definition") and Step 3 ("Relations"). The changes improve naming consistency, streamline entity list interactions, add per-column enable/disable toggles, constrain the relationship panel layout, introduce a visual relationship summary, and replace the cardinality toggle with a dropdown selector.

All changes are scoped to the `frontend/components/semantic-architect/` component tree and the shared types/store in `frontend/lib/semantic-architect/`. No backend or API changes are required.

## Architecture

The Semantic Model Builder is a multi-step wizard driven by:

- **`WIZARD_STEPS`** constant in `frontend/lib/semantic-architect/types.ts` — defines step labels and numbers.
- **`useSemanticArchitectStore`** Zustand store in `frontend/lib/semantic-architect/store.ts` — manages all wizard state including `mappedEntities`, `relationships`, navigation, and selection.
- **Step components** in `frontend/components/semantic-architect/` — `StepMapping`, `StepRelations`, `BusinessMappingForm`, `RelationConfigurator`, `StepNavigator`, etc.

### Change Impact Map

```mermaid
graph TD
    A[types.ts — WIZARD_STEPS label] -->|Req 1| B[StepNavigator]
    C[types.ts — MappedEntity type] -->|Req 4| D[StepMapping]
    E[business-mapping-form.tsx] -->|Req 2| E
    D -->|Req 3| D
    D -->|Req 4| D
    F[step-relations.tsx] -->|Req 5, 6| G[RelationConfigurator]
    F -->|Req 6| H[RelationshipSummaryView — NEW]
    G -->|Req 7| G
    I[store.ts — addMappedEntity] -->|Req 4| C
```

### Affected Files

| File | Changes |
|------|---------|
| `frontend/lib/semantic-architect/types.ts` | Rename step 2 label; add `enabled` field to `MappedEntity` |
| `frontend/lib/semantic-architect/store.ts` | Default `enabled: true` in `addMappedEntity`; add `toggleMappedEntityEnabled` action |
| `frontend/components/semantic-architect/step-navigator.tsx` | No code changes (reads from `WIZARD_STEPS` dynamically) |
| `frontend/components/semantic-architect/business-mapping-form.tsx` | Rename "Business Name" label to "Attribute Definition" |
| `frontend/components/semantic-architect/step-mapping.tsx` | Replace top-level add button with inline "Add" row; add status dot toggle per entity |
| `frontend/components/semantic-architect/step-relations.tsx` | Add max-width/max-height constraints to configurator area; add `RelationshipSummaryView` panel |
| `frontend/components/semantic-architect/relation-configurator.tsx` | Remove `CardinalityBadge` import (already uses `<select>` for cardinality — confirm and clean up legacy badge usage) |
| `frontend/components/semantic-architect/relationship-summary-view.tsx` | **New file** — visual summary of all relationships |

## Components and Interfaces

### 1. WIZARD_STEPS Label Change (Req 1)

**File:** `frontend/lib/semantic-architect/types.ts`

Change the step 2 entry in `WIZARD_STEPS`:

```typescript
// Before
{ step: 2 as const, label: "Mapping", number: "02" },
// After
{ step: 2 as const, label: "Attribute Definition", number: "02" },
```

The `StepNavigator` component already reads labels dynamically from `WIZARD_STEPS`, so no changes are needed there. The navigator will automatically render "02 Attribute Definition".

### 2. Field Label Rename (Req 2)

**File:** `frontend/components/semantic-architect/business-mapping-form.tsx`

In the Visual Picker tab, change the label text for the business name input:

```tsx
// Before
<span className="...">Business Name</span>
// After
<span className="...">Attribute Definition</span>
```

The underlying data binding remains on `entity.businessName` — only the display label changes.

### 3. Inline Add Action (Req 3)

**File:** `frontend/components/semantic-architect/step-mapping.tsx`

Replace the current top-level "Add Entity" button (inside the `border-b border-outline-variant p-3` header div) with an inline "Add" row appended after the last entity in the scrollable list.

**Inline Add Row behavior:**

- **Default state:** Renders as a list item matching entity row styling (same `px-3 py-2` padding, same `text-[length:var(--text-body-sm)]` font size, same row height). Displays a `+` icon and "Add" text in `text-on-surface-variant` (muted color).
- **Click:** Replaces the "Add" text with an inline `<input>` field for the new entity name, plus confirm/cancel actions.
- **Confirm (Enter or click):** Calls `addMappedEntity` and resets to default state.
- **Cancel (Escape or click):** Hides input, restores "Add" row.
- **Disabled state:** When no tables are selected in Step 1, the "Add" row is visually disabled (`opacity-50 cursor-not-allowed`) and shows a tooltip or inline message.

**Layout change:** Remove the `<div className="border-b border-outline-variant p-3">` wrapper that currently contains the add button. The entity list `<div>` becomes the sole child of the `<nav>`, and the inline add row sits at the bottom of the entity list.

### 4. Per-Column Enabled/Disabled Toggle (Req 4)

**Type change in `types.ts`:**

```typescript
export interface MappedEntity {
  id: string;
  businessName: string;
  dataType: string;
  entityType: EntityType;
  sqlExpression: string;
  governanceTags: GovernanceTagType[];
  retentionPolicy: string;
  accessLevel: string;
  sourceColumns: { table: string; column: string }[];
  enabled: boolean; // NEW — defaults to true
}
```

**Store change in `store.ts`:**

- `addMappedEntity`: Spread `enabled: true` as default when creating new entities.
- New action `toggleMappedEntityEnabled(id: string)`: Toggles the `enabled` boolean for the given entity.

**UI change in `step-mapping.tsx`:**

Each entity row gets a clickable status dot before the entity name:

```tsx
<button
  type="button"
  onClick={(e) => { e.stopPropagation(); toggleMappedEntityEnabled(entity.id); }}
  className="shrink-0 w-2.5 h-2.5 rounded-full"
  style={{ backgroundColor: entity.enabled ? 'var(--color-primary)' : 'var(--color-on-surface-variant)' }}
  aria-label={`${entity.enabled ? 'Disable' : 'Enable'} ${entity.businessName}`}
/>
```

The dot is green (primary color token) when `enabled: true` and grey (`on-surface-variant`) when `enabled: false`.

### 5. Constrained Relationship Panel (Req 5)

**File:** `frontend/components/semantic-architect/step-relations.tsx`

Wrap the `<RelationConfigurator>` rendering area with max-dimension constraints:

```tsx
<div className="max-w-[600px] max-h-[70vh] overflow-y-auto">
  <RelationConfigurator relationship={selectedRelationship} />
</div>
```

The panel remains left-aligned within the main content area (it already sits in the `flex-1` right section). The `overflow-y-auto` ensures vertical scrolling when content exceeds 70vh.

### 6. Relationship Summary View (Req 6)

**New file:** `frontend/components/semantic-architect/relationship-summary-view.tsx`

A read-only visual panel that renders all defined relationships as a compact list of connected entity pairs.

```typescript
export interface RelationshipSummaryViewProps {
  relationships: Relationship[];
}

export function RelationshipSummaryView({ relationships }: RelationshipSummaryViewProps) { ... }
```

**Visual design:**

Each relationship is rendered as a horizontal card:

```
[Source Entity] —— 1:N (left join) ——> [Target Entity]
```

- Source and target entity names in `text-on-surface` with a table icon.
- Cardinality label and join type displayed on the connecting line in `text-on-surface-variant`.
- Empty state: centered message "No relationships defined yet" with a link icon.

**Layout integration in `step-relations.tsx`:**

The main area (currently `<div className="flex-1 overflow-auto p-4">`) becomes a two-column layout:

```tsx
<div className="flex flex-1 min-w-0 overflow-hidden">
  {/* Left: Configurator (constrained) */}
  <div className="flex-1 overflow-auto p-4">
    <div className="max-w-[600px] max-h-[70vh] overflow-y-auto">
      {selectedRelationship ? <RelationConfigurator ... /> : <EmptyState />}
    </div>
  </div>
  {/* Right: Summary */}
  <aside className="w-72 shrink-0 border-l border-outline-variant overflow-auto p-3 bg-surface-container-low">
    <RelationshipSummaryView relationships={relationships} />
  </aside>
</div>
```

The summary view updates reactively since it reads from the Zustand store's `relationships` array passed as a prop.

### 7. Cardinality Dropdown Selector (Req 7)

**File:** `frontend/components/semantic-architect/relation-configurator.tsx`

The `RelationConfigurator` already uses a `<select>` dropdown for cardinality in its visual picker tab. The current implementation has:

```tsx
<select
  value={relationship.cardinality}
  onChange={(e) => updateRelationship(relationship.id, { cardinality: e.target.value as Cardinality })}
  className="border border-outline-variant bg-surface-container-high px-2.5 py-0.5 font-mono text-[length:var(--text-label-sm)] ..."
>
  {CARDINALITY_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
</select>
```

This already satisfies Req 7. The remaining work is:

1. **Remove the `CardinalityBadge` import** from `relation-configurator.tsx` (it's imported but no longer used for the cardinality control in the configurator).
2. **Update `step-relations.tsx`**: The relationship list sidebar currently uses `<CardinalityBadge>` as a read-only display. This is acceptable — the badge remains as a display-only label in the list. The requirement targets the configurator's interactive control, which is already a dropdown.

**Cardinality options:** `"1:1"`, `"1:N"`, `"N:1"`, `"N:M"` — already defined in `CARDINALITY_OPTIONS` constant.

## Data Models

### MappedEntity (Updated)

```typescript
export interface MappedEntity {
  id: string;
  businessName: string;       // Internal property name unchanged
  dataType: string;
  entityType: EntityType;
  sqlExpression: string;
  governanceTags: GovernanceTagType[];
  retentionPolicy: string;
  accessLevel: string;
  sourceColumns: { table: string; column: string }[];
  enabled: boolean;            // NEW — default: true
}
```

### WIZARD_STEPS (Updated)

```typescript
export const WIZARD_STEPS = [
  { step: 1 as const, label: "Entities", number: "01" },
  { step: 2 as const, label: "Attribute Definition", number: "02" },  // CHANGED
  { step: 3 as const, label: "Relations", number: "03" },
  { step: 4 as const, label: "Rules", number: "04" },
  { step: 5 as const, label: "Metrics", number: "05" },
  { step: 6 as const, label: "Security", number: "06" },
  { step: 7 as const, label: "Validation", number: "07" },
] as const;
```

### Store Actions (New/Modified)

```typescript
// New action
toggleMappedEntityEnabled: (id: string) => void;

// Modified action — addMappedEntity now includes enabled default
addMappedEntity: (entity: Omit<MappedEntity, "id">) => void;
// Implementation sets enabled: true if not provided
```

### Mock Data Update

Existing mock `mappedEntities` in `frontend/lib/semantic-architect/mock-data.ts` need an `enabled: true` field added to each entry to match the updated type.

## Error Handling

| Scenario | Handling |
|----------|----------|
| User clicks "Add" with no tables selected | "Add" row is disabled; inline message "Select tables in Step 1 first" shown |
| User submits empty entity name | `handleAddEntity` guards with `if (!newEntityName.trim()) return;` — no entity created |
| User cancels inline add (Escape) | Input hidden, "Add" row restored, no state mutation |
| Relationship summary with 0 relationships | Empty state message displayed |
| Relationship panel content exceeds max-height | Vertical scroll enabled via `overflow-y-auto` |
| Toggle enabled on non-existent entity ID | Store `map` operation is a no-op for non-matching IDs |

## Testing Strategy

### Why Property-Based Testing Does Not Apply

This feature consists entirely of:
- **UI label renames** (Requirements 1, 2) — static text changes
- **UI layout and styling** (Requirements 3, 5) — CSS/layout modifications
- **Simple boolean state toggle** (Requirement 4) — trivial CRUD
- **UI component rendering** (Requirement 6) — visual display
- **Component swap** (Requirement 7) — replacing one control with another

These are UI rendering and simple state changes with no complex input/output transformations, no parsing, no serialization, and no algorithmic logic. Property-based testing is not appropriate. Snapshot tests, example-based unit tests, and integration tests are the correct approach.

### Unit Tests (Vitest + React Testing Library)

1. **StepNavigator label test**: Render `StepNavigator` and assert step 2 displays "02 Attribute Definition".
2. **BusinessMappingForm label test**: Render form with a selected entity and assert the label reads "Attribute Definition" (not "Business Name").
3. **Inline add row rendering**: Render `StepMapping` and assert the "Add" entry appears after the entity list with `+` icon and muted styling.
4. **Inline add interaction**: Click the "Add" row, verify input appears; type a name and press Enter, verify entity is added to the store.
5. **Inline add cancel**: Click "Add", press Escape, verify input disappears and no entity is created.
6. **Inline add disabled state**: Render with no selected tables, verify the "Add" row is disabled.
7. **Status dot rendering**: Render entity list with `enabled: true` and `enabled: false` entities, verify green and grey dots respectively.
8. **Status dot toggle**: Click a status dot, verify the entity's `enabled` property toggles in the store.
9. **Relationship panel constraints**: Render `StepRelations` with a selected relationship, verify the configurator wrapper has `max-w-[600px]` and `max-h-[70vh]` classes.
10. **RelationshipSummaryView rendering**: Render with mock relationships, verify each relationship displays source, cardinality, join type, and target.
11. **RelationshipSummaryView empty state**: Render with empty array, verify empty state message.
12. **Cardinality dropdown**: Render `RelationConfigurator`, verify a `<select>` element with options "1:1", "1:N", "N:1", "N:M".
13. **Cardinality selection**: Change dropdown value, verify store updates.

### Store Unit Tests

14. **`addMappedEntity` defaults `enabled` to `true`**: Call `addMappedEntity` without `enabled`, verify the created entity has `enabled: true`.
15. **`toggleMappedEntityEnabled`**: Toggle an entity, verify `enabled` flips from `true` to `false` and back.

### Snapshot Tests

16. **RelationshipSummaryView snapshot**: Snapshot test with 2-3 mock relationships to catch unintended visual regressions.
