# Design Document: Data Connections Wizard

## Overview

The Data Connections feature adds a multi-step "New Connection" wizard as a sidebar panel on the Data > Connections page. The wizard orchestrates a 7-step flow: connector selection → authentication configuration → schema discovery → target environment selection → source-to-target mapping → load type selection → submission.

All data is mock-driven. The wizard state lives in a dedicated Zustand store (`useConnectionWizardStore`) that manages step progression, per-step data, and validation. The existing `useDataSourcesStore` receives the final connection record on submission.

The visual mapping step uses `@xyflow/react` to render source and target columns as nodes with draggable edges representing column mappings.

## Architecture

### Component Hierarchy

```mermaid
graph TD
    CP[ConnectionsPage] --> NB[New Connection Button]
    CP --> WP[ConnectionWizardPanel]
    WP --> SI[StepIndicator]
    WP --> SC[StepContent - dynamic]
    WP --> NC[NavigationControls]
    SC --> S1[ConnectorSelectStep]
    SC --> S2[AuthConfigStep]
    SC --> S3[SchemaDiscoveryStep]
    SC --> S4[EnvironmentSelectStep]
    SC --> S5[MappingStep]
    SC --> S6[LoadTypeStep]
    SC --> S7[ReviewSubmitStep]
    S2 --> FR[DynamicFormRenderer]
    S3 --> ST[SchemaTree]
    S5 --> MF[MappingFlow - @xyflow/react]
```

### Data Flow

```mermaid
sequenceDiagram
    participant User
    participant WizardPanel
    participant WizardStore
    participant MockConfig
    participant DataSourcesStore

    User->>WizardPanel: Click "New Connection"
    WizardPanel->>WizardStore: openWizard()
    WizardStore->>MockConfig: Load installed connectors
    User->>WizardPanel: Select connector
    WizardPanel->>WizardStore: setConnector(connector)
    WizardStore->>MockConfig: Load auth config for connector
    User->>WizardPanel: Fill auth form
    WizardPanel->>WizardStore: setAuthConfig(config)
    WizardStore->>MockConfig: Load schemas for connector
    User->>WizardPanel: Select tables
    WizardPanel->>WizardStore: setSelectedTables(tables)
    User->>WizardPanel: Select environment
    WizardPanel->>WizardStore: setEnvironment(env)
    User->>WizardPanel: Create mappings
    WizardPanel->>WizardStore: setMappings(mappings)
    User->>WizardPanel: Select load type
    WizardPanel->>WizardStore: setLoadType(type)
    User->>WizardPanel: Submit
    WizardPanel->>WizardStore: submit()
    WizardStore->>DataSourcesStore: create(connectionRecord)
    WizardStore->>WizardStore: resetWizard()
```

## Components and Interfaces

### Wizard Panel (`ConnectionWizardPanel`)

A fixed-position sidebar panel that slides in from the right. Renders the current step component, step indicator, and navigation controls.

```typescript
interface ConnectionWizardPanelProps {
  open: boolean;
  onClose: () => void;
}
```

### Step Indicator (`StepIndicator`)

Displays the current step number, step label, and total steps as a horizontal progress bar.

```typescript
interface StepIndicatorProps {
  currentStep: number;
  totalSteps: number;
  steps: { label: string; completed: boolean }[];
}
```

### Navigation Controls (`NavigationControls`)

Back/Next/Submit buttons with disabled state driven by step validation.

```typescript
interface NavigationControlsProps {
  canGoBack: boolean;
  canGoNext: boolean;
  isLastStep: boolean;
  onBack: () => void;
  onNext: () => void;
  onSubmit: () => void;
}
```

### Dynamic Form Renderer (`DynamicFormRenderer`)

Generates form fields from a `ConnectorAuthConfig` JSON definition. Uses `react-hook-form` for state and dynamically constructs a `zod` schema from field definitions.

```typescript
interface DynamicFormRendererProps {
  fields: AuthField[];
  onSubmit: (values: Record<string, unknown>) => void;
  defaultValues?: Record<string, unknown>;
}

// Renders the correct input component based on field.type:
// "text" → TextInput, "password" → PasswordInput,
// "select" → SelectDropdown, "toggle" → Toggle
```

### Schema Tree (`SchemaTree`)

A collapsible tree component displaying schemas → tables → columns hierarchy.

```typescript
interface SchemaTreeProps {
  schemas: SourceSchema[];
  selectedTables: string[];
  onTableSelect: (tableId: string) => void;
  onTableDeselect: (tableId: string) => void;
}
```

### Mapping Flow (`MappingFlow`)

Uses `@xyflow/react` to render source columns as left-side nodes and target columns as right-side nodes. Edges represent column mappings. Users create mappings by connecting source handles to target handles.

```typescript
interface MappingFlowProps {
  sourceTables: SelectedSourceTable[];
  targetTables: TargetTable[];
  mappings: ColumnMapping[];
  onMappingCreate: (mapping: ColumnMapping) => void;
  onMappingRemove: (mappingId: string) => void;
}
```

### Step Components

Each step is a self-contained component that reads from and writes to the wizard store:

| Step | Component | Store Reads | Store Writes |
|------|-----------|-------------|--------------|
| 1 | `ConnectorSelectStep` | installedConnectors | selectedConnector |
| 2 | `AuthConfigStep` | selectedConnector, authConfig | authConfig |
| 3 | `SchemaDiscoveryStep` | sourceSchemas | selectedTables |
| 4 | `EnvironmentSelectStep` | environments | selectedEnvironment, targetConfig |
| 5 | `MappingStep` | selectedTables, targetConfig | mappings |
| 6 | `LoadTypeStep` | availableLoadTypes | selectedLoadType |
| 7 | `ReviewSubmitStep` | all wizard state | triggers submit |

## Data Models

### Connection Wizard Store State

```typescript
type WizardStep = 1 | 2 | 3 | 4 | 5 | 6 | 7;

interface ConnectionWizardState {
  // Wizard lifecycle
  isOpen: boolean;
  currentStep: WizardStep;
  submitting: boolean;
  submitError: string | null;

  // Step 1: Connector selection
  selectedConnector: Connector | null;

  // Step 2: Auth configuration
  selectedAuthMethod: string | null;
  authConfig: Record<string, unknown>;

  // Step 3: Schema discovery
  sourceSchemas: SourceSchema[];
  selectedTables: string[]; // table IDs

  // Step 4: Environment
  selectedEnvironment: EnvironmentConfig | null;
  targetSchema: string | null;
  targetTables: TargetTable[];

  // Step 5: Mappings
  mappings: ColumnMapping[];

  // Step 6: Load type
  selectedLoadType: LoadTypeOption | null;
}

interface ConnectionWizardActions {
  openWizard: () => void;
  closeWizard: () => void;
  resetWizard: () => void;

  // Navigation
  nextStep: () => void;
  prevStep: () => void;
  goToStep: (step: WizardStep) => void;

  // Step 1
  setConnector: (connector: Connector) => void;

  // Step 2
  setAuthMethod: (method: string) => void;
  setAuthConfig: (config: Record<string, unknown>) => void;

  // Step 3
  loadSourceSchemas: () => void;
  toggleTableSelection: (tableId: string) => void;

  // Step 4
  setEnvironment: (env: EnvironmentConfig) => void;
  setTargetSchema: (schema: string) => void;
  addTargetTable: (table: TargetTable) => void;

  // Step 5
  addMapping: (mapping: ColumnMapping) => void;
  removeMapping: (mappingId: string) => void;

  // Step 6
  setLoadType: (loadType: LoadTypeOption) => void;

  // Step 7
  submit: () => Promise<void>;

  // Validation
  canProceed: () => boolean;
}
```

### Mock Configuration Interfaces

```typescript
// ── Connector Auth Configuration ────────────────────────────────────────

type AuthFieldType = "text" | "password" | "select" | "toggle";

interface AuthField {
  name: string;
  label: string;
  type: AuthFieldType;
  required: boolean;
  placeholder?: string;
  options?: { label: string; value: string }[]; // for "select" type
  defaultValue?: string | boolean;
  validation?: {
    minLength?: number;
    maxLength?: number;
    pattern?: string; // regex string
  };
}

interface AuthMethod {
  id: string;
  name: string;
  description: string;
  fields: AuthField[];
}

interface ConnectorAuthConfig {
  connectorId: string;
  connectorName: string;
  authMethods: AuthMethod[];
}

// ── Source Schema Discovery ─────────────────────────────────────────────

interface SourceColumn {
  id: string;
  name: string;
  dataType: string;
  nullable: boolean;
  isPrimaryKey: boolean;
}

interface SourceTable {
  id: string;
  name: string;
  schema: string;
  recordCount: number;
  columns: SourceColumn[];
}

interface SourceSchema {
  id: string;
  name: string;
  tables: SourceTable[];
}

// ── Target Environment ──────────────────────────────────────────────────

interface TargetColumn {
  id: string;
  name: string;
  dataType: string;
  nullable: boolean;
}

interface TargetTable {
  id: string;
  name: string;
  schema: string;
  columns: TargetColumn[];
}

interface EnvironmentStorage {
  id: string;
  name: string;
  schemas: { id: string; name: string; tables: TargetTable[] }[];
}

interface EnvironmentConfig {
  id: string;
  name: string;
  type: "databricks" | "snowflake" | "dataagentx";
  icon: string;
  storageAreas: EnvironmentStorage[];
}

// ── Column Mapping ──────────────────────────────────────────────────────

interface ColumnMapping {
  id: string;
  sourceColumnId: string;
  sourceTableId: string;
  targetColumnId: string;
  targetTableId: string;
}

// ── Load Types ──────────────────────────────────────────────────────────

interface LoadTypeOption {
  id: string;
  name: string;
  description: string;
  icon: string;
}

interface ConnectorLoadTypes {
  connectorId: string;
  loadTypes: LoadTypeOption[];
}

// ── Connection Record (final output) ────────────────────────────────────

interface ConnectionRecord {
  id: string;
  name: string;
  connectorType: string;
  connectorIcon: string;
  environment: string;
  mappingSummary: { sourceTableCount: number; targetTableCount: number; columnMappingCount: number };
  loadType: string;
  status: "healthy";
  createdAt: string;
  owner: string;
}
```

### Zod Schema Construction

The `DynamicFormRenderer` constructs a zod schema at runtime from `AuthField[]`:

```typescript
function buildZodSchema(fields: AuthField[]): z.ZodObject<Record<string, z.ZodTypeAny>> {
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const field of fields) {
    let schema: z.ZodTypeAny;
    switch (field.type) {
      case "toggle":
        schema = z.boolean();
        break;
      case "select":
        schema = z.string();
        break;
      default:
        schema = z.string();
        if (field.validation?.minLength) schema = (schema as z.ZodString).min(field.validation.minLength);
        if (field.validation?.maxLength) schema = (schema as z.ZodString).max(field.validation.maxLength);
        if (field.validation?.pattern) schema = (schema as z.ZodString).regex(new RegExp(field.validation.pattern));
    }
    if (field.required) {
      if (field.type !== "toggle") schema = (schema as z.ZodString).min(1, `${field.label} is required`);
    } else {
      schema = schema.optional();
    }
    shape[field.name] = schema;
  }
  return z.object(shape);
}
```

### Mapping Flow Node Types (@xyflow/react)

The mapping step uses custom node types for source and target columns:

```typescript
// Custom node types registered with ReactFlow
const nodeTypes = {
  sourceTable: SourceTableNode,   // Left side, output handles on right
  targetTable: TargetTableNode,   // Right side, input handles on left
};

// Each table is a single node with multiple handles (one per column)
// Edges connect sourceHandle={columnId} to targetHandle={columnId}
```

Layout: Source table nodes are positioned at x=0, target table nodes at x=600. Each table node renders its columns as rows with connection handles.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Installed connector filtering

*For any* array of connectors with mixed statuses, the wizard's connector list SHALL contain only connectors where `status === "installed"`, and the count SHALL equal the number of installed connectors in the source array.

**Validates: Requirements 1.2**

### Property 2: Dynamic form generation from config

*For any* valid `ConnectorAuthConfig` and selected auth method, the form renderer SHALL produce exactly the fields defined in that auth method's `fields` array, with the correct input type for each field's `type` property.

**Validates: Requirements 2.1, 2.3, 10.4**

### Property 3: Dynamic zod schema validation

*For any* set of `AuthField[]` definitions and any record of form values, the dynamically constructed zod schema SHALL reject the submission if and only if a required field has an empty/missing value or a field violates its validation constraints.

**Validates: Requirements 2.4, 10.2**

### Property 4: Schema tree rendering completeness

*For any* `SourceSchema[]` data, the rendered schema tree SHALL contain every schema name, every table name with its record count, and every column with its name, data type, and nullable status.

**Validates: Requirements 3.1, 3.2, 3.3**

### Property 5: Wizard step advancement on valid input

*For any* wizard step with all required fields completed, calling `nextStep()` SHALL increment `currentStep` by 1 and preserve all previously entered data across all steps.

**Validates: Requirements 1.3, 2.6, 3.4, 4.6, 5.7, 6.3, 8.2**

### Property 6: Mapping creation produces correct edges

*For any* source column and target column pair, creating a mapping SHALL produce an edge in the flow graph connecting the source column's output handle to the target column's input handle, and the mapping SHALL be stored in the wizard store.

**Validates: Requirements 5.2, 5.3**

### Property 7: Mapping removal is inverse of creation

*For any* existing mapping, removing it SHALL result in the mapping no longer existing in the store and no corresponding edge in the flow graph — i.e., `addMapping` followed by `removeMapping` with the same ID returns the store to its prior state.

**Validates: Requirements 5.4**

### Property 8: Mapping validation for required columns

*For any* set of source tables with columns marked as required (primary keys), the wizard SHALL report validation failure if and only if at least one required column lacks a corresponding mapping entry.

**Validates: Requirements 5.5**

### Property 9: Connection submission creates complete record

*For any* fully completed wizard state, submitting SHALL produce a `ConnectionRecord` containing the connector type, environment name, a mapping summary with correct counts, the selected load type, a creation timestamp, and status "healthy".

**Validates: Requirements 7.1, 7.4**

### Property 10: Step validation disables progression

*For any* wizard step where required fields are incomplete (no connector selected, no tables selected, no environment selected, incomplete mappings, or no load type selected), `canProceed()` SHALL return `false`.

**Validates: Requirements 1.4, 3.5, 4.7, 5.5, 6.4, 8.5**

### Property 11: Load type filtering by connector

*For any* selected connector, the load type step SHALL display only the load types defined in `ConnectorLoadTypes` for that connector's ID, and each displayed option SHALL include its description.

**Validates: Requirements 6.1, 6.2, 6.5**

## Error Handling

| Scenario | Handling |
|----------|----------|
| Form validation failure | Inline error messages per field via react-hook-form `formState.errors`. Fields highlight on blur (mode: "onBlur"). |
| Submission failure | `submitError` state in wizard store. Error banner displayed above Submit button. Wizard remains open on final step. |
| Missing mock data | Graceful fallback — empty arrays for schemas/environments. Console warning in development. |
| Wizard closed mid-flow | `closeWizard()` calls `resetWizard()` to clear all transient state. Confirmation dialog if data has been entered. |
| Invalid step navigation | `goToStep()` clamps to valid range [1, 7]. `prevStep()` is no-op at step 1. `nextStep()` is no-op if `canProceed()` returns false. |

## Testing Strategy

### Property-Based Tests (fast-check)

The feature is well-suited for property-based testing because the wizard involves pure data transformations (filtering, schema construction, validation, mapping operations) with large input spaces.

**Library**: `fast-check` (already in devDependencies)
**Configuration**: Minimum 100 iterations per property test
**Tag format**: `Feature: data-connections, Property {N}: {title}`

Each correctness property (1–11) maps to a single property-based test that generates random inputs and verifies the universal property holds.

Key generators needed:
- `arbConnector()` — random Connector with varied statuses
- `arbAuthField()` — random AuthField with varied types and validation rules
- `arbSourceSchema()` — random schema/table/column hierarchies
- `arbColumnMapping()` — random source-to-target column mappings
- `arbWizardState()` — random complete wizard states for submission testing

### Unit Tests (vitest)

Example-based tests for:
- Wizard open/close lifecycle (Req 1.1, 8.3)
- Navigation controls presence (Req 8.4)
- Environment display (Req 4.1, 4.3, 4.4, 4.5)
- Submission success closes wizard (Req 7.2, 7.3)
- Blur validation shows errors (Req 10.3)
- Tree expand/collapse (Req 3.6)

### Integration Tests

- Full wizard flow: select connector → configure → discover → map → submit → verify in connections list
- Form renderer with actual react-hook-form + zod integration
- @xyflow/react mapping interaction (edge creation/deletion)

### File Structure for Tests

```
frontend/__tests__/data-connections/
├── connection-wizard-store.test.ts        # Store logic unit tests
├── connection-wizard-store.property.test.ts # Property-based tests for store
├── dynamic-form-renderer.test.tsx         # Form renderer unit tests
├── dynamic-form-renderer.property.test.ts # Property-based tests for form
├── mapping-flow.test.tsx                  # Mapping component tests
├── mapping-flow.property.test.ts          # Property-based tests for mapping
├── schema-tree.test.tsx                   # Schema tree unit tests
└── wizard-integration.test.tsx            # Full flow integration test
```

## File/Folder Structure

```
frontend/
├── stores/
│   └── connection-wizard-store.ts              # Wizard Zustand store
├── lib/
│   ├── mock/generators/
│   │   └── connection-wizard.ts                # Mock configs (auth, schemas, environments, load types)
│   └── schemas/
│       └── connection-wizard.ts                # Zod schema builder + validation utilities
├── components/
│   └── data/
│       └── connection-wizard/
│           ├── connection-wizard-panel.tsx      # Sidebar panel wrapper
│           ├── step-indicator.tsx               # Step progress indicator
│           ├── navigation-controls.tsx          # Back/Next/Submit buttons
│           ├── steps/
│           │   ├── connector-select-step.tsx    # Step 1
│           │   ├── auth-config-step.tsx         # Step 2
│           │   ├── schema-discovery-step.tsx    # Step 3
│           │   ├── environment-select-step.tsx  # Step 4
│           │   ├── mapping-step.tsx             # Step 5
│           │   ├── load-type-step.tsx           # Step 6
│           │   └── review-submit-step.tsx       # Step 7
│           ├── dynamic-form-renderer.tsx        # JSON config → form fields
│           ├── schema-tree.tsx                  # Collapsible schema/table/column tree
│           └── mapping-flow/
│               ├── mapping-flow.tsx             # @xyflow/react canvas
│               ├── source-table-node.tsx        # Custom source node type
│               └── target-table-node.tsx        # Custom target node type
└── __tests__/
    └── data-connections/
        ├── connection-wizard-store.test.ts
        ├── connection-wizard-store.property.test.ts
        ├── dynamic-form-renderer.test.tsx
        ├── dynamic-form-renderer.property.test.ts
        ├── mapping-flow.test.tsx
        ├── mapping-flow.property.test.ts
        ├── schema-tree.test.tsx
        └── wizard-integration.test.tsx
```
