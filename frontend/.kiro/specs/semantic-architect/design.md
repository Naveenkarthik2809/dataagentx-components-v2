# Design Document — Semantic Architect

## Overview

The Semantic Architect module adds a two-view feature to the DataAgentX application: a **Data Model Management Dashboard** (landing page) and a **Model Builder Wizard** (6-step creation flow). All data is frontend-only using mock data and a Zustand store. The module integrates into the existing AppShell layout, SideNav navigation, Keycloak RBAC permission model, and Stitch Brutalist Design System without introducing new dependencies, tokens, or global style changes.

The Dashboard provides at-a-glance model status via a featured model card, a 3-column model grid, and a chronological activity feed. The Model Builder Wizard guides users through six sequential steps — Tables, Mapping, Relations, Rules, Metrics, Security — with a persistent step navigator and global action buttons (Save Draft, Deploy Model).

## Architecture

### High-Level Module Structure

```mermaid
graph TD
    subgraph AppShell
        SideNav["SideNav (navigation.ts entry)"]
        TopBar
        MainContent["Main Content Area"]
    end

    subgraph SemanticArchitect["Semantic Architect Module"]
        DashboardPage["/semantic-architect/dashboard"]
        BuilderPage["/semantic-architect/builder"]
        
        subgraph Components["components/semantic-architect/"]
            DashboardComponents["Dashboard Components"]
            WizardComponents["Wizard Components"]
            SharedComponents["Shared Components"]
        end
        
        subgraph Lib["lib/semantic-architect/"]
            Store["store.ts (Zustand)"]
            Types["types.ts"]
            MockData["mock-data/ (barrel)"]
        end
    end

    SideNav -->|route| DashboardPage
    SideNav -->|route| BuilderPage
    DashboardPage --> DashboardComponents
    BuilderPage --> WizardComponents
    DashboardComponents --> Store
    WizardComponents --> Store
    Store --> MockData
    Store --> Types
```

### Routing

| Route | Page File | Permission |
|---|---|---|
| `/semantic-architect/dashboard` | `app/(authenticated)/semantic-architect/dashboard/page.tsx` | `semantic-architect.dashboard:view` |
| `/semantic-architect/builder` | `app/(authenticated)/semantic-architect/builder/page.tsx` | `semantic-architect.builder:view` |

### State Flow

All UI state flows through a single Zustand store (`useSemanticArchitectStore`). Components read slices via selectors and dispatch actions. Mock data initializes the store on creation. No API calls are made.

```mermaid
flowchart LR
    MockData["mock-data/"] -->|initializes| Store["Zustand Store"]
    Store -->|selectors| Dashboard["Dashboard Page"]
    Store -->|selectors| Builder["Builder Page"]
    Dashboard -->|actions| Store
    Builder -->|actions| Store
```

## Components and Interfaces

### Navigation Registration

A new `NavItem` is inserted into `navigationItems` in `frontend/lib/navigation.ts` before the System section divider (index 8). The `SYSTEM_DIVIDER_INDEX` constant is incremented to 9.

```typescript
{
  label: "Semantic Architect",
  icon: "schema",
  href: "/semantic-architect/dashboard",
  section: "semantic-architect",
  resource: "semantic-architect.*",
  children: [
    { label: "Dashboard", href: "/semantic-architect/dashboard", resource: "semantic-architect.dashboard" },
    { label: "Builder", href: "/semantic-architect/builder", resource: "semantic-architect.builder" },
  ],
}
```

### Dashboard Components

| Component | File | Description |
|---|---|---|
| `DashboardPage` | `app/(authenticated)/semantic-architect/dashboard/page.tsx` | Route page. Wraps content in `PermissionGate`. |
| `FeaturedModelCard` | `components/semantic-architect/featured-model-card.tsx` | Full-width card with left accent border, model metadata, EDIT/DEPLOY buttons, schema placeholder. |
| `ModelCard` | `components/semantic-architect/model-card.tsx` | Grid card showing model name, version, status badge, team, and action button. |
| `ModelCardGrid` | `components/semantic-architect/model-card-grid.tsx` | 3-column responsive grid of `ModelCard` components. |
| `ActivityFeed` | `components/semantic-architect/activity-feed.tsx` | Reverse-chronological list of timestamped commit-style entries. |

### Wizard Components

| Component | File | Description |
|---|---|---|
| `BuilderPage` | `app/(authenticated)/semantic-architect/builder/page.tsx` | Route page. Wraps content in `PermissionGate`. Renders `StepNavigator` + active step content + global buttons. |
| `StepNavigator` | `components/semantic-architect/step-navigator.tsx` | Horizontal 6-step indicator. Clickable labels. Visual distinction for active/completed/upcoming. |
| `StepTables` | `components/semantic-architect/step-tables.tsx` | Step 1: Left panel with connections list, main area with 2-column table card grid, bottom bar with selection count. |
| `TableCard` | `components/semantic-architect/table-card.tsx` | Selectable card with checkbox, table name, column count. Border highlight on selection. |
| `StepMapping` | `components/semantic-architect/step-mapping.tsx` | Step 2: Left `SchemaBrowser` panel, main `BusinessMappingForm` with 3 tabs, mapped entities list. |
| `SchemaBrowser` | `components/semantic-architect/schema-browser.tsx` | Searchable tree listing raw schema tables and typed columns. |
| `BusinessMappingForm` | `components/semantic-architect/business-mapping-form.tsx` | Form with Business Name, Data Type, SQL Display, Governance Tags, Retention, Access Level. 3 tabs. |
| `GovernanceTag` | `components/semantic-architect/governance-tag.tsx` | Toggleable pill component for governance classifications (PII, PHI, Confidential, etc.). |
| `SqlDisplay` | `components/semantic-architect/sql-display.tsx` | Read-only styled div with line numbers and syntax highlighting. No external editor library. |
| `StepRelations` | `components/semantic-architect/step-relations.tsx` | Step 3: Left panel with relationship list + cardinality badges, main `RelationConfigurator`. |
| `RelationConfigurator` | `components/semantic-architect/relation-configurator.tsx` | Two entity cards + cardinality badge, key mapping dropdowns, cardinality dropdowns, join type toggle, alias input, footer buttons. |
| `CardinalityBadge` | `components/semantic-architect/cardinality-badge.tsx` | Visual badge displaying relationship type (1:1, 1:N, N:M). |
| `JoinTypeToggle` | `components/semantic-architect/join-type-toggle.tsx` | Mutually exclusive 3-button group: Left, Inner, Right. |
| `StepRules` | `components/semantic-architect/step-rules.tsx` | Step 4: Left panel with rules list (status badges, colored borders), main `RuleBuilder` with 3 tabs. |
| `RuleBuilder` | `components/semantic-architect/rule-builder.tsx` | 3 tabs: Visual Picker (IF/THEN builder), SQL Editor (SqlDisplay), AI Assistant (placeholder). |
| `StepMetrics` | `components/semantic-architect/step-metrics.tsx` | Step 5: Left panel with metrics list + filter, main `MetricEditor`. |
| `MetricEditor` | `components/semantic-architect/metric-editor.tsx` | Entity tag, aggregation/data type dropdowns, SQL expression, collapsible data preview table. |
| `StepSecurity` | `components/semantic-architect/step-security.tsx` | Step 6: Full-width layout. RLS rule cards, role assignment toggles, column masking table. |

### Shared / Reused Components

- `PermissionGate` — wraps pages and action buttons for RBAC gating
- `StatusBadge` — model status display (extended with `"active" | "draft" | "deprecated"` variants)
- `Icon` — Material Symbols Outlined icons throughout
- `DataTable` — used for masking table in Step 6 and data preview in Step 5

## Data Models

### Core Types (`frontend/lib/semantic-architect/types.ts`)

```typescript
// ── Model Status ──
export type ModelStatus = "active" | "draft" | "deprecated";

// ── Dashboard Types ──
export interface DataModel {
  id: string;
  name: string;
  version: string;
  status: ModelStatus;
  team: string;
  lastActivity: string;
  entityCount: number;
  description: string;
  action: string; // e.g. "EDIT", "REVIEW", "MANAGE", "VIEW"
}

export interface ActivityEntry {
  id: string;
  timestamp: string;
  user: string;
  action: string;
  model: string;
  detail: string;
}

// ── Step 1: Tables ──
export interface DataSourceConnection {
  id: string;
  name: string;
  isActive: boolean;
}

export interface SchemaTable {
  id: string;
  name: string;
  columnCount: number;
  rowCount: string;
  selected: boolean;
}

// ── Step 2: Mapping ──
export interface SchemaColumn {
  name: string;
  type: string; // e.g. "VARCHAR(255)", "INT", "TIMESTAMP"
}

export interface RawSchemaTable {
  name: string;
  columns: SchemaColumn[];
}

export type GovernanceTagType = "PII" | "PHI" | "Confidential" | "Public" | "Internal";

export interface MappedEntity {
  id: string;
  businessName: string;
  dataType: string;
  sqlExpression: string;
  governanceTags: GovernanceTagType[];
  retentionPolicy: string;
  accessLevel: string;
}

// ── Step 3: Relations ──
export type Cardinality = "1:1" | "1:N" | "N:1" | "N:M";
export type JoinType = "left" | "inner" | "right";

export interface Relationship {
  id: string;
  sourceEntity: string;
  targetEntity: string;
  cardinality: Cardinality;
  primaryKey: string;
  foreignKey: string;
  joinType: JoinType;
  alias: string;
}

// ── Step 4: Rules ──
export type RuleStatus = "active" | "failing" | "disabled";

export interface ValidationRule {
  id: string;
  name: string;
  status: RuleStatus;
  targetEntity: string;
  condition: string;   // human-readable IF condition
  action: string;      // e.g. "RAISE VIOLATION"
  sqlExpression: string;
}

// ── Step 5: Metrics ──
export type AggregationType = "SUM" | "COUNT" | "AVG" | "MIN" | "MAX" | "MEDIAN";
export type MetricDataType = "currency" | "integer" | "decimal" | "percentage";

export interface MetricPreviewRow {
  [key: string]: string | number;
}

export interface Metric {
  id: string;
  name: string;
  entity: string;
  aggregation: AggregationType;
  dataType: MetricDataType;
  expression: string;
  previewData: MetricPreviewRow[];
}

// ── Step 6: Security ──
export interface RlsRule {
  id: string;
  name: string;
  entity: string;
  condition: string;
  role: string;
}

export interface RoleAssignment {
  role: string;
  entities: { name: string; enabled: boolean }[];
}

export type MaskingPattern = "none" | "full" | "partial" | "hash" | "redact";

export interface ColumnMasking {
  column: string;
  entity: string;
  currentPattern: MaskingPattern;
}

// ── Wizard State ──
export type WizardStep = 1 | 2 | 3 | 4 | 5 | 6;

export const WIZARD_STEPS = [
  { step: 1 as const, label: "Tables", number: "01" },
  { step: 2 as const, label: "Mapping", number: "02" },
  { step: 3 as const, label: "Relations", number: "03" },
  { step: 4 as const, label: "Rules", number: "04" },
  { step: 5 as const, label: "Metrics", number: "05" },
  { step: 6 as const, label: "Security", number: "06" },
] as const;
```

### Zustand Store Shape (`frontend/lib/semantic-architect/store.ts`)

```typescript
interface SemanticArchitectState {
  // Dashboard
  featuredModel: DataModel;
  models: DataModel[];
  activityFeed: ActivityEntry[];

  // Wizard navigation
  currentStep: WizardStep;

  // Step 1: Tables
  connections: DataSourceConnection[];
  activeConnectionId: string;
  tables: SchemaTable[];

  // Step 2: Mapping
  rawSchemaTables: RawSchemaTable[];
  schemaSearchQuery: string;
  mappedEntities: MappedEntity[];
  mappingActiveTab: "calculation" | "properties" | "governance";

  // Step 3: Relations
  relationships: Relationship[];
  selectedRelationshipId: string | null;

  // Step 4: Rules
  rules: ValidationRule[];
  selectedRuleId: string | null;
  ruleActiveTab: "visual" | "sql" | "ai";

  // Step 5: Metrics
  metrics: Metric[];
  selectedMetricId: string | null;
  metricFilterQuery: string;
  metricPreviewExpanded: boolean;

  // Step 6: Security
  rlsRules: RlsRule[];
  roleAssignments: RoleAssignment[];
  columnMaskings: ColumnMasking[];
}

interface SemanticArchitectActions {
  // Wizard navigation
  setStep: (step: WizardStep) => void;
  nextStep: () => void;
  prevStep: () => void;

  // Step 1
  setActiveConnection: (id: string) => void;
  toggleTableSelection: (id: string) => void;

  // Step 2
  setSchemaSearchQuery: (query: string) => void;
  setMappingActiveTab: (tab: "calculation" | "properties" | "governance") => void;
  toggleGovernanceTag: (entityId: string, tag: GovernanceTagType) => void;

  // Step 3
  selectRelationship: (id: string | null) => void;
  updateRelationshipJoinType: (id: string, joinType: JoinType) => void;

  // Step 4
  selectRule: (id: string | null) => void;
  setRuleActiveTab: (tab: "visual" | "sql" | "ai") => void;

  // Step 5
  selectMetric: (id: string | null) => void;
  setMetricFilterQuery: (query: string) => void;
  toggleMetricPreview: () => void;

  // Step 6
  toggleRoleEntityAccess: (role: string, entity: string) => void;
  updateColumnMasking: (column: string, pattern: MaskingPattern) => void;
}
```

### Mock Data Structure (`frontend/lib/semantic-architect/mock-data/`)

```
mock-data/
├── index.ts              # Barrel re-export
├── dashboard.ts          # featuredModel, models[], activityFeed[]
├── step-1-tables.ts      # connections[], tables[]
├── step-2-mapping.ts     # rawSchemaTables[], mappedEntities[]
├── step-3-relations.ts   # relationships[]
├── step-4-rules.ts       # rules[]
├── step-5-metrics.ts     # metrics[]
└── step-6-security.ts    # rlsRules[], roleAssignments[], columnMaskings[]
```

All mock data is imported exclusively from this folder. No inline mock data in pages or components.



## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Activity feed entries are in reverse chronological order

*For any* list of activity entries with timestamps, the activity feed rendering logic SHALL produce entries ordered by descending timestamp (most recent first).

**Validates: Requirements 4.3**

### Property 2: Step navigator correctly classifies steps based on current step

*For any* valid wizard step (1–6), setting that step as the current step SHALL cause all preceding steps to be classified as "completed", the current step as "active", and all subsequent steps as "upcoming".

**Validates: Requirements 5.2, 5.3**

### Property 3: Step navigation respects boundaries

*For any* valid wizard step, calling `nextStep` SHALL produce `min(currentStep + 1, 6)` and calling `prevStep` SHALL produce `max(currentStep - 1, 1)`.

**Validates: Requirements 5.5**

### Property 4: Table selection toggle is its own inverse

*For any* table in the tables list, calling `toggleTableSelection` twice on the same table SHALL return the table's `selected` state to its original value.

**Validates: Requirements 6.4**

### Property 5: Selected table count equals the number of selected tables

*For any* combination of table selection states, the derived selected count SHALL equal the number of tables where `selected` is `true`.

**Validates: Requirements 6.5**

### Property 6: Schema browser search returns only matching columns

*For any* non-empty search query and any set of raw schema columns, all columns visible after filtering SHALL contain the query as a case-insensitive substring of the column name.

**Validates: Requirements 7.2**

### Property 7: Governance tag toggle is its own inverse

*For any* mapped entity and any governance tag type, calling `toggleGovernanceTag` twice with the same entity and tag SHALL return the entity's `governanceTags` array to its original state.

**Validates: Requirements 7.4**

### Property 8: Join type toggle enforces mutual exclusion

*For any* relationship and any join type value (left, inner, right), calling `updateRelationshipJoinType` SHALL set the relationship's `joinType` to exactly the given value, ensuring only one join type is active.

**Validates: Requirements 8.6, 8.7**

### Property 9: Metric preview toggle flips visibility

*For any* initial `metricPreviewExpanded` boolean state, calling `toggleMetricPreview` SHALL produce the logical negation of the current state.

**Validates: Requirements 10.5**

### Property 10: Role entity access toggle is its own inverse

*For any* role and entity pair, calling `toggleRoleEntityAccess` twice with the same role and entity SHALL return the entity's `enabled` state to its original value.

**Validates: Requirements 11.4**

### Property 11: Column masking update sets the correct pattern

*For any* column name and any valid masking pattern (none, full, partial, hash, redact), calling `updateColumnMasking` SHALL set that column's `currentPattern` to exactly the given pattern value.

**Validates: Requirements 11.6**

## Error Handling

Since this module is entirely frontend with mock data and no API calls, error handling is minimal:

| Scenario | Handling |
|---|---|
| Missing permission | `PermissionGate` renders nothing or a fallback. Pages wrapped in permission checks prevent unauthorized rendering. |
| Invalid wizard step | `setStep` clamps to valid range (1–6). `nextStep`/`prevStep` clamp at boundaries. |
| Empty search query in Schema Browser | Show all columns (no filtering applied). |
| No tables selected | Bottom bar shows "0 tables selected". Next button remains available (no hard validation). |
| No relationship/rule/metric selected | Configurator/editor shows empty state or placeholder prompting selection. |
| Invalid masking pattern | TypeScript union type `MaskingPattern` enforces valid values at compile time. |
| Store initialization failure | Store initializes synchronously from static mock data — no async failure path. |

Toast notifications via `sonner` are used for user feedback on actions like "Save Draft" and "Deploy Model" (success/info toasts).

## Testing Strategy

### Unit Tests (Example-Based)

Unit tests cover specific rendering and interaction scenarios:

- **Navigation**: Verify nav item exists with correct properties, children, and position relative to system divider.
- **RBAC**: Verify pages render/hide based on permission presence using `PermissionGate`.
- **Dashboard rendering**: Verify title, subtitle, featured model card content, model grid with 3 cards, activity feed with 4 entries.
- **Wizard rendering**: Verify step navigator labels, global buttons (Save Draft, Deploy), step-specific UI elements (connections panel, form fields, tabs, dropdowns, buttons).
- **Tab switching**: Verify clicking tabs in Mapping (3 tabs), Rules (3 tabs) shows correct content.
- **Selection interactions**: Verify clicking a relationship/rule/metric updates the editor/configurator.
- **SqlDisplay**: Verify renders as read-only div with line numbers, not an editable input.
- **Mock data completeness**: Verify all mock data exports contain expected fields and non-empty arrays.

### Property-Based Tests

Property-based tests use `fast-check` (already available via the project's test infrastructure) with a minimum of **100 iterations** per property. Each test references its design document property.

| Property | Tag | What Varies |
|---|---|---|
| 1: Activity feed ordering | `Feature: semantic-architect, Property 1: Activity feed reverse chronological` | Random lists of activity entries with random timestamps |
| 2: Step classification | `Feature: semantic-architect, Property 2: Step navigator classifies steps` | Random wizard step values (1–6) |
| 3: Step boundary clamping | `Feature: semantic-architect, Property 3: Step navigation boundaries` | Random wizard step values (1–6) |
| 4: Table toggle idempotence | `Feature: semantic-architect, Property 4: Table selection toggle inverse` | Random table IDs, random initial selected states |
| 5: Selected count invariant | `Feature: semantic-architect, Property 5: Selected table count` | Random boolean arrays for table selections |
| 6: Schema search filtering | `Feature: semantic-architect, Property 6: Schema search filtering` | Random search strings, random column name sets |
| 7: Governance tag toggle | `Feature: semantic-architect, Property 7: Governance tag toggle inverse` | Random entity IDs, random tag types |
| 8: Join type exclusion | `Feature: semantic-architect, Property 8: Join type mutual exclusion` | Random relationship IDs, random join type values |
| 9: Metric preview toggle | `Feature: semantic-architect, Property 9: Metric preview toggle` | Random boolean initial states |
| 10: Role access toggle | `Feature: semantic-architect, Property 10: Role entity access toggle inverse` | Random role/entity pairs, random initial enabled states |
| 11: Masking pattern update | `Feature: semantic-architect, Property 11: Column masking update` | Random column names, random masking pattern values |

### Test Configuration

- Property tests: minimum 100 iterations per property
- Each property test tagged with: `Feature: semantic-architect, Property {N}: {title}`
- Unit tests focus on rendering correctness and specific interaction examples
- Property tests focus on store logic and data transformation invariants
