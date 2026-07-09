# Pipeline Workspace — Improvement Tasks

## Overview

This document outlines the detailed tasks for improving the pipeline workspace builder UI. The changes span sidebar positioning, Create Table node redesign (adding Target & Mapping stages), table/column selection UX, source schema import, and a database field bug fix.

---

## Task 1: Move Add Node Sidebar to Left Side (After Agent Sidebar)

### Current Behavior
- The **Add Node Sidebar** is absolutely positioned on the **right side** of the canvas (`absolute right-0 top-0`, slides in from right via `translate-x-full → translate-x-0`).
- The **Agent Chat Sidebar** is a resizable panel on the **left side** of the canvas.
- When both are open, they occupy opposite sides.

### Desired Behavior
- Move the **Add Node Sidebar** to the **left side**, positioned **after** (to the right of) the Agent Chat Sidebar.
- If the Agent Chat Sidebar is **closed**, the Add Node Sidebar should appear on the far left of the canvas area.
- If the Agent Chat Sidebar is **open**, the Add Node Sidebar should appear immediately to its right.

### Files to Modify
1. **`frontend/components/pipeline-workspace/add-node-sidebar.tsx`**
   - Change positioning from `absolute right-0` to `absolute left-0` (or make it a flex sibling on the left).
   - Change slide animation from `translate-x-full` (slide from right) to `-translate-x-full` (slide from left).
   - Move the resize handle from the **left edge** to the **right edge** (since it now expands rightward).
   - Update click-outside detection if needed.

2. **`frontend/app/(authenticated)/pipelines/builder/page.tsx`**
   - Move `<AddNodeSidebar />` from inside the canvas `<div>` to the left panel area, after the Agent Chat Sidebar.
   - Adjust the layout so the Add Node Sidebar is rendered between the Agent Chat and the canvas.
   - Update the floating "Add Node" button position if needed (currently `top-3 left-3`).

3. **`frontend/lib/pipeline-workspace/workspace-store.ts`**
   - No state changes needed — `addNodeSidebarOpen` toggle already exists.
   - Ensure mutual exclusivity rules are updated: Add Node Sidebar should NOT conflict with right-side panels (Config Sidebar, Node Sidebar, Inspector) anymore.

### Acceptance Criteria
- Add Node Sidebar slides in from the left.
- When Agent Chat is open, Add Node Sidebar appears to its right.
- When Agent Chat is closed, Add Node Sidebar appears at the far left.
- Right-side panels (Config Sidebar, Node Sidebar, Inspector) can remain open simultaneously with the Add Node Sidebar.
- Resize handle works correctly (dragging right edge to resize width).

---

## Task 2: Redesign Create Table Node — Add Target & Mapping Stage

### Current Behavior
- The **Create Table** node (DDL subtype `create-table`) uses a flat schema-driven form in `DynamicConfigSidebar` with fields: Database, Schema, Table, Table Type, Columns (add column), Default DDL Collation, Primary Keys, Clustering Keys, IF NOT EXISTS.
- The **Source Table** node has a 4-stage wizard: Configure Auth → Discover Schemas → **Target & Mapping** → Preview.
- The Target & Mapping stage (Stage 3) in the Source Config Wizard handles: target database/schema/table selection, source column listing, and column mapping.

### Desired Behavior
- **Move** the Target & Mapping concept from the Source Table wizard into the **Create Table** node configuration.
- The Create Table node should now have a **2-stage wizard**:
  - **Stage 1: Table Configuration** — Select/create table, define table type, DDL options.
  - **Stage 2: Target & Mapping** — Column mapping, source schema import (if previous node is a source-table).

### Stage 1: Table Configuration — Detailed Design

#### Table Field — Two Modes
The "Table" field should support **two modes** via a toggle/tab:

1. **Select Existing Table**
   - Show a dropdown populated from `getRuntimeTables(runtime, database, schema)`.
   - When an existing table is selected, auto-populate columns from the runtime schema tree.
   - Columns become editable (can add/remove/modify).

2. **Create New Table**
   - Show a text input for the new table name.
   - Columns section starts empty (user adds manually or imports from source).
   - If the previous node is a **source-table** node, show an **"Import Source Schema"** button (see Task 4).

#### Columns Section — Tree Listing with Selectable
- Use the **existing tree listing method** (similar to the schema browser / Stage 2 of source wizard) to display tables and columns.
- Each column row should be **selectable** (checkbox).
- Users can:
  - **Add** new columns (name + type input row).
  - **Update** existing columns (inline edit name/type).
  - **Remove** columns (delete button per row).
- When in "Select Existing Table" mode, columns are pre-populated from the selected table's schema.

#### Other Fields (remain as-is)
- Database (disabled — see Task 5)
- Schema (select)
- Table Type (select: Permanent, Temporary, Transient)
- Default DDL Collation (text)
- Primary Keys (text/multi-select)
- Clustering Keys (text/multi-select)
- IF NOT EXISTS (checkbox)

### Stage 2: Target & Mapping — Detailed Design

- **Cascading selectors**: Database → Schema → Table (same as current Source Wizard Stage 3).
- **Source Columns list**: Shows columns from the Create Table's column definitions (Stage 1).
- **Target Columns preview**: Shows columns of the selected target table.
- **Map Columns button**: Opens the existing `ColumnMapper` modal for mapping source → target.
- **Mapping summary**: Shows count of mapped columns.

### Files to Modify/Create

1. **`frontend/components/pipeline-workspace/create-table-wizard.tsx`** (NEW)
   - New 2-stage wizard component for Create Table nodes.
   - Stage 1: Table config with dual-mode table selection + tree-based column editor.
   - Stage 2: Target & Mapping (reuse patterns from `source-config-wizard.tsx` Stage 3).

2. **`frontend/components/pipeline-workspace/dynamic-config-sidebar.tsx`**
   - Add a condition for DDL `create-table` subtype to render `<CreateTableWizard>` instead of the flat form.
   - Similar to how `source-table` nodes render `<SourceConfigWizard>`.

3. **`frontend/lib/pipeline-workspace/types.ts`**
   - Add new config fields to `NodeConfig` for create-table wizard state:
     - `createTableMode?: "select-existing" | "create-new"`
     - `createTableWizardStage?: 1 | 2`
     - `createTableColumns?: ColumnDef[]`
     - `importedFromSource?: boolean`
     - `sourceNodeId?: string`

4. **`frontend/lib/pipeline-workspace/mock/node-configs-mock.ts`**
   - Update the `create-table` schema if needed to support the new wizard flow.

### Acceptance Criteria
- Create Table node opens a 2-stage wizard when selected.
- Stage 1 allows selecting existing table OR creating new table.
- Columns are displayed in a tree/list format with checkboxes, add, edit, delete.
- Stage 2 provides target & mapping functionality (cascading selectors + column mapper).
- Navigation between stages works (Back/Next buttons).
- Save persists all configuration to the node's config.

---

## Task 3: Column Tree Listing with Selectable (Reusable Component)

### Current Behavior
- The Source Config Wizard Stage 2 has a tree listing (Database → Schema → Table → Columns) with checkboxes.
- The `ColumnDefinitionListField` in `dynamic-config-sidebar.tsx` has a flat list of name+type inputs.

### Desired Behavior
- Create a **reusable column tree/list component** that can be used in:
  - Create Table wizard (Stage 1) for viewing/editing columns.
  - Any future node that needs column selection.
- Features:
  - Expandable tree structure (tables → columns).
  - Checkboxes for selecting/deselecting columns.
  - Inline add new column (name + type).
  - Inline edit existing column (name + type).
  - Delete column button.
  - "Select All" / "Deselect All" actions.

### Files to Create
1. **`frontend/components/pipeline-workspace/column-tree-editor.tsx`** (NEW)
   - Reusable component accepting columns array and callbacks.
   - Props: `columns`, `onAdd`, `onUpdate`, `onRemove`, `onToggleSelect`, `onSelectAll`, `onDeselectAll`.
   - Renders tree-style list with checkboxes and inline editing.

### Acceptance Criteria
- Component renders columns in a tree/list format.
- Users can add, edit, remove columns.
- Checkboxes allow selecting/deselecting individual columns or all.
- Component is reusable across Create Table and other node types.

---

## Task 4: Import Source Table Schema into Create Table

### Current Behavior
- When a Create Table node is connected after a Source Table node, there is no way to import the source table's schema/columns into the Create Table configuration.

### Desired Behavior
- When the **previous node** (connected via an edge) is a **source-table** node:
  - Show an **"Import Source Schema"** button in the Create Table wizard (Stage 1, when in "Create New Table" mode).
  - Clicking it should:
    1. Look up the source-table node's config (`selectedTables`, `selectedColumns`).
    2. Extract the table names and column definitions from the source node.
    3. If multiple source tables are selected, show a picker to choose which table(s) to import.
    4. Populate the Create Table's columns with the imported schema (same column names and types).
  - The imported columns should be editable (user can modify after import).
  - Mark the config as `importedFromSource: true` with `sourceNodeId` reference.

### How to Detect Previous Node
- Use `connections` from the workspace store.
- Find connections where `targetNodeId === currentNodeId`.
- The `sourceNodeId` of that connection is the previous node.
- Check if that node's `type === "source-table"` and has `wizardCompleted === true`.

### Files to Modify
1. **`frontend/components/pipeline-workspace/create-table-wizard.tsx`**
   - Add logic to detect previous source-table node.
   - Add "Import Source Schema" button (conditionally shown).
   - Implement import logic: read source node config → extract columns → populate local state.

2. **`frontend/lib/pipeline-workspace/workspace-store.ts`**
   - May need a helper/selector: `getUpstreamNodes(nodeId)` that returns connected upstream nodes.

### Acceptance Criteria
- When previous node is a source-table with completed config, "Import Source Schema" button appears.
- Clicking import populates columns from the source table's schema.
- If multiple source tables exist, user can pick which to import.
- Imported columns are fully editable after import.
- Works correctly when source node has no config (button hidden).

---

## Task 5: Fix Database Field — Should Use Workspace Environment (Disabled)

### Current Behavior (Bug)
- The **Database** select field in the Create Table config panel is **enabled** and shows options based on `runtimeEnvironment`.
- The `runtimeEnvironment` in the workspace store defaults to `"dataagentx-runtime"` (hardcoded in initial state).
- When a user creates a pipeline and selects **Snowflake** as the runtime in the onboarding/header, the workspace store's `runtimeEnvironment` is **NOT updated** — it stays as `"dataagentx-runtime"`.
- This causes the Database dropdown to show DataAgentX databases instead of Snowflake databases.

### Root Cause
- In `pipeline-builder-store.ts` → `createPipeline()`: The `runtime` field is saved to the pipeline list item but **never synced** to `useWorkspaceStore`'s `runtimeEnvironment`.
- In `openPipeline()`: When loading a pipeline, `runtimeEnvironment` is not set from the pipeline's `runtime` field.
- The workspace store initializes `runtimeEnvironment: "dataagentx-runtime"` and it never gets updated.

### Desired Behavior
1. When a pipeline is **created** with a specific runtime (e.g., "snowflake"), the workspace store's `runtimeEnvironment` should be set to match.
2. When a pipeline is **opened**, the workspace store's `runtimeEnvironment` should be set from the pipeline's stored runtime.
3. The **Database field** in node config panels should be **disabled** (read-only) — the database is determined by the environment/runtime chosen at the workspace level, not per-node.
4. The disabled field should display the environment's default database.

### Files to Modify

1. **`frontend/stores/pipeline-builder-store.ts`**
   - In `createPipeline()`: After creating the pipeline, call `useWorkspaceStore.setState({ runtimeEnvironment: data.runtime })` (with proper type mapping: `"snowflake"` → `"snowflake"`, `"databricks"` → `"databricks"`, `"dataagentx"` → `"dataagentx-runtime"`).
   - In `openPipeline()`: When loading a pipeline, set `runtimeEnvironment` from `pipeline.runtime` (with same type mapping).

2. **`frontend/app/(authenticated)/pipelines/builder/page.tsx`**
   - In `handleTemplateSelect()` and `handleBlank()`: After calling `createPipeline()`, ensure the workspace store runtime is synced. (May already be handled if we fix the store action.)

3. **`frontend/components/pipeline-workspace/dynamic-config-sidebar.tsx`**
   - For DDL/Transaction nodes, make the "database" field **disabled**.
   - Auto-select the first database option from the runtime or use a "default" value.
   - Show a tooltip/hint: "Database is determined by the workspace environment".

4. **`frontend/lib/pipeline-workspace/workspace-store.ts`**
   - Ensure `runtimeEnvironment` default is reasonable or gets set on pipeline load.
   - Consider adding a `setRuntimeEnvironment` action if one doesn't exist.

5. **`frontend/lib/pipeline-workspace/types.ts`**
   - Verify `RuntimeEnvironment` type matches what's stored in pipeline list items. Currently: `"databricks" | "snowflake" | "dataagentx-runtime"` but pipeline creation uses `"dataagentx"`. This mismatch needs alignment.

### Acceptance Criteria
- When user selects "Snowflake" runtime during pipeline creation, the workspace shows Snowflake databases.
- When user selects "Databricks" runtime, workspace shows Databricks databases.
- Database field in Create Table (and other DDL nodes) is **disabled/read-only**.
- Database value is auto-populated from the workspace environment.
- No mismatch between header runtime display and node config database options.

---

## Task 6: Remove Target & Mapping Stage from Source Table Wizard

### Current Behavior
- The Source Config Wizard has 4 stages: Configure Auth → Discover Schemas → **Target & Mapping** → Preview.
- Stage 3 (Target & Mapping) handles target table selection and column mapping.

### Desired Behavior
- Since Target & Mapping is being moved to the **Create Table** node (Task 2), it should be **removed** from the Source Config Wizard.
- The Source Config Wizard becomes a **3-stage wizard**: Configure Auth → Discover Schemas → Preview.
- The Preview stage (formerly Stage 4) becomes Stage 3.

### Files to Modify
1. **`frontend/components/pipeline-workspace/source-config-wizard.tsx`**
   - Remove Stage 3 (`renderStage3`) — Target & Mapping content.
   - Update `STAGES` constant to 3 stages: Auth → Schemas → Preview.
   - Update stage navigation (Next/Back) to work with 3 stages.
   - Update `handleConfirm` to not save target/mapping data.
   - Remove `targetTable`, `targetDatabase`, `targetSchema` state variables.
   - Remove imports for `getRuntimeTargetTables`, `getRuntimeDatabases`, `getRuntimeSchemas`, `getRuntimeTables`, `getRuntimeTableColumns` (if only used in Stage 3).

2. **`frontend/lib/pipeline-workspace/types.ts`**
   - Keep `NodeConfig` fields for backward compatibility but they'll no longer be set by the source wizard.

### Acceptance Criteria
- Source Config Wizard has 3 stages: Configure Auth → Discover Schemas → Preview.
- No target/mapping configuration in the source wizard.
- Existing source-table nodes with saved target/mapping data still display correctly in summary view.
- Preview stage shows connection + selected tables summary (no target info).

---

## Summary of Dependencies

```
Task 5 (Fix Database Bug) → No dependencies, can be done first
Task 6 (Remove Target from Source) → No dependencies, can be done independently
Task 3 (Column Tree Component) → No dependencies, foundational component
Task 1 (Move Add Node Sidebar) → No dependencies, layout change
Task 2 (Create Table Wizard) → Depends on Task 3 (column tree component), Task 5 (database fix)
Task 4 (Import Source Schema) → Depends on Task 2 (create table wizard exists)
```

### Recommended Implementation Order
1. Task 5 — Fix Database/Runtime Bug
2. Task 3 — Column Tree Editor Component
3. Task 1 — Move Add Node Sidebar to Left
4. Task 6 — Remove Target & Mapping from Source Wizard
5. Task 2 — Create Table Wizard (2 stages)
6. Task 4 — Import Source Schema Feature
