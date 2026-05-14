# Design Document: Semantic Model Creation

## Overview

The Semantic Model Creation feature implements a 7-step wizard that guides data engineers through building a business semantic layer on top of raw database schemas. The wizard follows a page-based routing pattern where each step is a separate Next.js route under `/models/semantic/{step}`, with state managed by two complementary Zustand stores and data persisted incrementally to a FastAPI backend via sub-resource PUT endpoints.

The system uses a **lazy persistence** pattern: new models start with a temporary client-side ID (`sm-{timestamp}`) and are only created on the backend when the user first saves a step. This prevents abandoned wizard sessions from polluting the database.

### Key Design Decisions

1. **Page-based wizard over single-page tabs**: Each step is a separate route (`/tables`, `/mapping`, `/relations`, etc.) enabling deep-linking, browser back/forward navigation, and independent code-splitting per step.
2. **Dual-store architecture**: `useSemanticModelStore` handles data persistence and CRUD operations; `useSemanticArchitectStore` manages UI navigation state, completed steps tracking, and mock data for the dashboard view.
3. **Per-model keyed data**: All step data (tables, mappings, relations, etc.) is stored in `Record<string, T[]>` maps keyed by model ID, supporting multiple models in memory simultaneously.
4. **Sequential deployment**: The deploy action saves all 6 data steps in order before transitioning the model to "active" status, ensuring data consistency.

## Architecture

### System Architecture Diagram

```mermaid
graph TB
    subgraph Frontend ["Frontend (Next.js App Router)"]
        subgraph Routes ["Route Pages"]
            R1["/models/semantic/tables"]
            R2["/models/semantic/mapping"]
            R3["/models/semantic/relations"]
            R4["/models/semantic/rules"]
            R5["/models/semantic/metrics"]
            R6["/models/semantic/security"]
            R7["/models/semantic/validation"]
        end

        subgraph Components ["Step Components"]
            C1["StepTables"]
            C2["StepMapping"]
            C3["StepRelations"]
            C4["StepRules"]
            C5["StepMetrics"]
            C6["StepSecurity"]
            C7["StepValidation"]
        end

        subgraph Stores ["Zustand Stores"]
            SM["useSemanticModelStore<br/>(data + persistence)"]
            SA["useSemanticArchitectStore<br/>(UI navigation)"]
        end

        Stepper["SemanticWizardStepper"]
        Sidebar["SemanticSidebar"]
    end

    subgraph Backend ["Backend (FastAPI)"]
        Router["semantic_models.py router"]
        Service["GenericCRUDService"]
        DB[(PostgreSQL<br/>semantic_models table)]
    end

    Routes --> Components
    Components --> SM
    Components --> SA
    Stepper --> SM
    Stepper --> SA
    Sidebar --> SM
    Sidebar --> SA
    SM -->|apiClient| Router
    Router --> Service
    Service --> DB
```

### Data Flow

```mermaid
sequenceDiagram
    participant User
    participant StepComponent
    participant SemanticModelStore
    participant ApiClient
    participant Backend

    User->>StepComponent: Fills step data
    StepComponent->>SemanticModelStore: Updates local state (addMapping, etc.)
    User->>StepComponent: Clicks "Next"
    StepComponent->>SemanticModelStore: saveCurrentStep(stepNum)
    
    alt Model has temp ID (sm-*)
        SemanticModelStore->>ApiClient: POST /semantic-models
        ApiClient->>Backend: Create model
        Backend-->>ApiClient: { id: real-uuid }
        ApiClient-->>SemanticModelStore: Real UUID
        SemanticModelStore->>SemanticModelStore: Migrate data from temp ID to real UUID
    end
    
    SemanticModelStore->>ApiClient: PUT /semantic-models/{id}/{sub-resource}
    ApiClient->>Backend: Save step data
    Backend-->>ApiClient: Success
    SemanticModelStore->>ApiClient: PUT /semantic-models/{id} (last_activity_at)
    ApiClient-->>SemanticModelStore: Success
    SemanticModelStore-->>StepComponent: wizardStepSaving = false
    StepComponent->>User: Navigate to next step
```

### URL State Management

The wizard mode is tracked via URL query parameters:
- **New model**: `/models/semantic/tables?mode=new`
- **Edit model**: `/models/semantic/tables?mode=edit&id={uuid}`

This enables bookmarkable wizard states and proper browser history behavior.

## Components and Interfaces

### Component Hierarchy

```
SemanticLayout (hides main side-nav)
├── SemanticSidebar (fixed left nav)
│   ├── Brand header
│   ├── "New Model" button
│   ├── Models / Run History links
│   ├── Wizard step navigation (when wizard active)
│   └── Builder link
├── SemanticWizardStepper (top bar)
│   ├── Step indicators (1-7)
│   ├── Back button
│   ├── Next / Deploy button
│   ├── Version input panel (Step 7)
│   └── Exit button
└── Step Content (route-based)
    ├── StepTables (Entity Selector)
    ├── StepMapping (Attribute Mapper)
    ├── StepRelations (Relation Configurator)
    ├── StepRules (Rule Builder)
    ├── StepMetrics (Metric Editor)
    ├── StepSecurity (Security Manager)
    └── StepValidation (Validation Panel)
```

### Store Interfaces

#### SemanticModelStore (Primary Data Store)

```typescript
interface SemanticModelState {
  // CRUD list
  data: DataModel[];
  selectedItem: DataModel | null;
  loading: boolean;
  error: string | null;
  meta: PaginationMeta | null;

  // Per-model step data (keyed by model ID)
  modelTables: Record<string, SemanticTable[]>;
  modelMappings: Record<string, MappedEntity[]>;
  modelRelations: Record<string, Relation[]>;
  modelRules: Record<string, ValidationRule[]>;
  modelMetrics: Record<string, Metric[]>;
  modelRls: Record<string, RlsRule[]>;
  modelMasking: Record<string, ColumnMasking[]>;

  // Wizard lifecycle
  wizardActive: boolean;
  wizardMode: "new" | "edit";
  wizardModelId: string | null;       // temp "sm-*" or real UUID
  wizardModelName: string;
  wizardConnectionId: string | null;
  wizardTableIds: Set<string>;
  wizardStep: number;
  wizardStepSaving: boolean;
  wizardStepSaveError: string | null;

  // Schema introspection
  wizardSchemas: string[];
  wizardSchemaTables: Record<string, WizardTableMeta[]>;
  wizardSelectedSchema: string | null;
  wizardFetchingSchemas: boolean;
  wizardFetchError: string | null;
}

interface SemanticModelActions {
  // Base CRUD
  fetch, create, update, remove, setSelected, reset;

  // Sub-resource saves
  saveTables, saveMappings, saveRelations, saveMetrics, saveRules, saveSecurity;

  // Per-model data mutations (add/update/remove for each type)
  addTablesToModel, setModelTables, removeTableFromModel;
  addMapping, updateMapping, removeMapping;
  addRelation, updateRelation, removeRelation;
  addRule, updateRule, removeRule;
  addMetric, updateMetric, removeMetric;
  addRls, updateRls, removeRls;
  addMasking, updateMasking, removeMasking;

  // Wizard lifecycle
  startWizard, loadWizardForEdit, resetWizard;
  setWizardModelName, setWizardConnection, toggleWizardTable, setWizardStep;
  ensureWizardModel, saveCurrentStep, saveWizard, deployWizard;
  fetchWizardSchemas, setWizardSelectedSchema;
}
```

#### SemanticArchitectStore (UI Navigation Store)

```typescript
interface SemanticArchitectState {
  currentStep: WizardStep;           // 1-7
  stepsVisited: Set<WizardStep>;
  completedSteps: Set<WizardStep>;
  draftSavedAt: string | null;
  // Per-step UI state (selections, search queries, active tabs)
}

interface SemanticArchitectActions {
  setStep, nextStep, prevStep;
  markStepComplete;
  isStepAccessible;
  saveDraft, deployModel;
  getStepValidation;
}
```

### API Client Interface

```typescript
interface ApiClient {
  get<T>(url: string, params?: Record<string, unknown>): Promise<ApiEnvelope<T>>;
  post<T>(url: string, body: unknown): Promise<ApiEnvelope<T>>;
  put<T>(url: string, body: unknown): Promise<ApiEnvelope<T>>;
  delete<T>(url: string): Promise<ApiEnvelope<T>>;
}

interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  message: string;
  meta?: PaginationMeta;
}
```

### Backend Endpoints

| Method | Endpoint | Purpose |
|--------|----------|---------|
| GET | `/semantic-models` | List models (workspace-scoped, paginated) |
| POST | `/semantic-models` | Create model (returns UUID) |
| GET | `/semantic-models/{id}` | Get single model |
| PUT | `/semantic-models/{id}` | Update model metadata |
| DELETE | `/semantic-models/{id}` | Soft delete |
| PUT | `/semantic-models/{id}/tables` | Save tables JSONB |
| PUT | `/semantic-models/{id}/mappings` | Save mappings JSONB |
| PUT | `/semantic-models/{id}/relations` | Save relations JSONB |
| PUT | `/semantic-models/{id}/rules` | Save validation_rules JSONB |
| PUT | `/semantic-models/{id}/metrics` | Save metrics JSONB |
| PUT | `/semantic-models/{id}/security` | Save security JSONB |

## Data Models

### Frontend Types

#### Step 1: Tables

```typescript
interface SemanticTable {
  id: string;
  name: string;
  schema: string;
  connectionName: string;
  columnCount: number;
  rows: string;
  columns: string[];
}

interface WizardTableMeta {
  id: string;              // "${schema}.${table_name}"
  table_name: string;
  table_type: string;
  schema: string;
  columns: WizardColumnMeta[];
}

interface WizardColumnMeta {
  column_name: string;
  data_type: string;
  is_primary_key: boolean;
}
```

#### Step 2: Mappings

```typescript
interface MappedEntity {
  id: string;
  businessName: string;        // max 128 chars
  dataType: string;
  sqlExpression: string;       // max 1024 chars
  sourceColumn: string;
  entityType: "dimension" | "measure";
  governanceTags: GovernanceTag[];
  retentionPolicy: string;
  accessLevel: string;
}

type GovernanceTag = "PII" | "PHI" | "Sensitive" | "General";
```

#### Step 3: Relations

```typescript
interface Relation {
  id: string;
  sourceEntity: string;
  targetEntity: string;
  cardinality: "1:1" | "1:N" | "N:1" | "N:M";
  primaryKey: string;
  foreignKey: string;
  joinType: "inner" | "left" | "right";
}
```

#### Step 4: Validation Rules

```typescript
interface ValidationRule {
  id: string;
  name: string;               // 1-100 chars
  description: string;
  status: "active" | "failing" | "disabled";
  targetEntity: string;
  condition: string;
  action: string;             // "Reject Record" | "Flag for Review" | "Set Default Value" | "Log Warning"
  sqlExpression: string;      // 1-5000 chars
}
```

#### Step 5: Metrics

```typescript
interface Metric {
  id: string;
  name: string;               // 1-100 chars, unique per model
  entity: string;
  aggregation: "SUM" | "COUNT" | "AVG" | "MIN" | "MAX" | "MEDIAN";
  dataType: "currency" | "integer" | "decimal" | "percentage";
  expression: string;         // 1-5000 chars
}
```

#### Step 6: Security

```typescript
interface RlsRule {
  id: string;
  name: string;               // 1-100 chars, unique per model
  entity: string;
  condition: string;          // 1-500 chars
  roles: string;
}

interface ColumnMasking {
  id: string;
  column: string;
  entity: string;
  dataType: string;
  pattern: "none" | "full" | "partial" | "hash" | "redact";
  exemptRoles: string;
}
```

### Backend Serialization Formats

Each step serializes to a specific JSON shape for the PUT endpoints:

| Step | Endpoint | Payload Shape |
|------|----------|---------------|
| 1 | `/tables` | `[{ name, schema_name, columns: [{ name }] }]` |
| 2 | `/mappings` | `[{ source, target, transform, description }]` |
| 3 | `/relations` | `[{ name, source_entity, target_entity, cardinality, join_condition }]` |
| 4 | `/rules` | `[{ name, expression, severity, description }]` |
| 5 | `/metrics` | `[{ name, expression, entity, description }]` |
| 6 | `/security` | `{ rls_rules: [{ name, filter, entity, enabled }], column_masking: [{ column, entity, pattern, exempt_roles }] }` |

### Database Schema (PostgreSQL)

The `semantic_models` table stores all step data in JSONB columns:

```sql
CREATE TABLE semantic_models (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID NOT NULL REFERENCES workspaces(id),
    name VARCHAR(255) NOT NULL,
    description TEXT,
    version VARCHAR(50),
    status VARCHAR(20) DEFAULT 'draft',  -- draft | active | deprecated
    entity_count INTEGER DEFAULT 0,
    tables JSONB DEFAULT '[]',
    mappings JSONB DEFAULT '[]',
    relations JSONB DEFAULT '[]',
    validation_rules JSONB DEFAULT '[]',
    metrics JSONB DEFAULT '[]',
    security JSONB DEFAULT '{}',
    last_activity_at TIMESTAMPTZ,
    created_by UUID,
    updated_by UUID,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    deleted_at TIMESTAMPTZ  -- soft delete
);
```



## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Navigation save direction

*For any* current wizard step (1-7) and any target step (1-7), when the user navigates from current to target, the save operation is triggered if and only if target > current.

**Validates: Requirements 1.4**

### Property 2: Table toggle idempotence

*For any* table ID and any initial wizard selection set, toggling the table twice returns the selection set to its original state.

**Validates: Requirements 2.6**

### Property 3: Table filtering preserves only allowed tables

*For any* set of allowed object names (from a connection's pre-configured object list) and any set of schema tables returned by metadata fetch, the filtered result contains exactly those tables whose qualified name (`schema.table_name`) appears in the allowed set.

**Validates: Requirements 2.8**

### Property 4: Mapping validation enforces field constraints

*For any* MappedEntity input, the validation accepts the input if and only if: business name is non-empty and at most 128 characters, data type is non-empty, SQL expression is non-empty and at most 1024 characters, entity type is "dimension" or "measure", at least one governance tag is selected, retention policy is non-empty, and access level is non-empty.

**Validates: Requirements 3.3, 3.4**

### Property 5: Adding an item to a per-model collection increases length by one

*For any* model ID and any valid item (MappedEntity, Relation, ValidationRule, Metric, RlsRule, or ColumnMasking), adding the item to the corresponding per-model collection increases the collection length by exactly one, and the item is retrievable by its ID from the collection.

**Validates: Requirements 3.5, 4.3, 5.5, 6.4**

### Property 6: Updating an item modifies only specified fields

*For any* model ID, any existing item in a per-model collection, and any partial update object, calling the update action modifies only the fields present in the update object while preserving all other fields unchanged.

**Validates: Requirements 3.6, 4.5, 6.5**

### Property 7: Removing an item deletes only the targeted item

*For any* model ID and any per-model collection containing two or more items, removing one item by ID reduces the collection length by exactly one, the removed ID is no longer present, and all other items remain unchanged.

**Validates: Requirements 3.7, 4.6, 5.6, 6.6, 7.7**

### Property 8: Step 2 save preserves existing RLS rules

*For any* set of column masking configurations and any pre-existing set of RLS rules, saving Step 2 produces a security payload that contains both the new column masking array and the original RLS rules array without modification.

**Validates: Requirements 3.8**

### Property 9: Duplicate relationship prevention

*For any* existing set of relations and a new relation where the combination of (source entity, target entity, primary key, foreign key) matches an existing relation, the addition is rejected and the relations collection remains unchanged.

**Validates: Requirements 4.8**

### Property 10: Metric name uniqueness enforcement

*For any* existing set of metrics within a model and a new metric whose name (case-sensitive) matches an existing metric's name, the addition is rejected and the metrics collection remains unchanged.

**Validates: Requirements 6.2, 6.8**

### Property 11: Column masking single-pattern invariant

*For any* sequence of column masking operations on the same (column, entity) pair, the resulting masking collection contains at most one entry for that pair, with the most recently applied pattern.

**Validates: Requirements 7.4**

### Property 12: Step serialization produces correct backend format

*For any* valid step data:
- Step 1 tables serialize to `[{ name, schema_name, columns: [{ name }] }]`
- Step 2 mappings serialize to `[{ source, target, transform, description }]`
- Step 3 relations serialize to `[{ name, source_entity, target_entity, cardinality, join_condition }]` where join_condition equals `"{primaryKey} = {foreignKey}"`
- Step 4 rules serialize to `[{ name, expression, severity, description }]`
- Step 5 metrics serialize to `[{ name, expression, entity, description }]` where description equals `"{aggregation} · {dataType}"`
- Step 6 security serializes to `{ rls_rules: [{ name, filter, entity, enabled }], column_masking: [{ column, entity, pattern, exempt_roles }] }`

**Validates: Requirements 4.7, 5.7, 6.7, 7.5, 7.8, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6**

### Property 13: Validation summary correctness

*For any* model state with arbitrary data across all 6 step collections, the validation summary reports counts that exactly match the length of each collection, and lists as "pending" exactly those steps whose collection length is zero.

**Validates: Requirements 8.1, 8.2**

### Property 14: Empty or whitespace version label is rejected

*For any* string composed entirely of whitespace characters (including empty string), the deployment confirmation action is disabled.

**Validates: Requirements 8.4**

### Property 15: Temporary ID follows prescribed pattern

*For any* invocation of startWizard, the generated wizardModelId matches the pattern `sm-` followed by one or more digits (a timestamp).

**Validates: Requirements 9.1**

### Property 16: Data migration preserves all accumulated data

*For any* temporary model ID and any accumulated data across all 7 per-model record maps (modelTables, modelMappings, modelRelations, modelRules, modelMetrics, modelRls, modelMasking), when the temporary ID is replaced with a real UUID, all data previously keyed under the temporary ID is now keyed under the real UUID with identical content, and no data remains under the temporary ID.

**Validates: Requirements 9.3**

### Property 17: Temporary ID prevents backend sub-resource calls

*For any* model whose current ID starts with the prefix "sm-", no PUT request to any sub-resource endpoint (/tables, /mappings, /relations, /rules, /metrics, /security) is issued.

**Validates: Requirements 9.4**

## Error Handling

### API Error Handling Strategy

All API interactions follow the existing `ApiEnvelope<T>` pattern where errors are communicated via `{ success: false, message: "..." }`:

| Scenario | Handling |
|----------|----------|
| Step save fails (PUT) | Set `wizardStepSaveError` with message, remain on current step, preserve local data |
| Model creation fails (POST) | Set `wizardStepSaveError`, abort step save, retain data under temp ID for retry |
| Schema fetch fails | Set `wizardFetchError` with message, retain connection selection, offer retry |
| Network timeout | ApiClient returns timeout message via AbortController, same error flow |
| 401 Unauthorized | ApiClient dispatches `auth:unauthorized` event, auth provider handles refresh/redirect |
| Deploy step failure | Stop sequential save at failed step, display which step failed, remain on Step 7 |

### Validation Error Handling

Each step component performs client-side validation before allowing save:

- **Inline errors**: Displayed next to invalid fields using the existing form pattern
- **Step-level blocking**: The "Next" button is disabled (or shows error) when validation fails
- **Non-destructive**: Invalid state never triggers API calls; local data is always preserved

### State Recovery

- **Abandoned wizard**: No backend record created (lazy persistence ensures clean state)
- **Failed save retry**: All data remains in local store under the current ID; next save attempt retries from the same state
- **Browser refresh during wizard**: URL params (`?mode=new` or `?mode=edit&id=...`) allow re-entry, though in-memory store state is lost (acceptable trade-off for the current architecture)

## Testing Strategy

### Unit Tests (Example-Based)

Unit tests cover specific scenarios and edge cases:

- Wizard initialization (startWizard, loadWizardForEdit)
- Navigation edge cases (first step back, last step next)
- Error state handling (API failures, validation failures)
- UI rendering (step indicators, loading states, empty states)
- Editor mode switching (visual/SQL/AI tabs)

### Property-Based Tests

Property-based tests verify universal correctness properties using **fast-check** (TypeScript PBT library):

- Minimum 100 iterations per property test
- Each test references its design document property via tag comment
- Tag format: `Feature: semantic-model-creation, Property {N}: {title}`

**Test targets:**
- Store mutation operations (add/update/remove across all collection types)
- Serialization functions (frontend types → backend JSON shapes)
- Validation logic (field constraints, uniqueness, length limits)
- State management invariants (toggle idempotence, migration completeness, temp ID guards)

### Integration Tests

Integration tests verify end-to-end flows with mocked API:

- Full wizard flow: start → fill steps → save → deploy
- Lazy persistence: temp ID → POST → UUID migration → PUT
- Sequential deployment save (all 6 steps)
- Error recovery during multi-step save
- Schema introspection fetch and table filtering

### Test Organization

```
frontend/
├── __tests__/
│   ├── stores/
│   │   ├── semantic-model-store.test.ts          # Unit tests
│   │   └── semantic-model-store.property.test.ts # Property tests
│   ├── components/
│   │   └── semantic-architect/                   # Component tests
│   └── integration/
│       └── semantic-wizard-flow.test.ts          # Integration tests
```
