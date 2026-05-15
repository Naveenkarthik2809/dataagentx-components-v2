# Design Document

## Introduction

This document describes the architecture and implementation design for the schema browser enhancements feature. The changes span five areas: adding Zustand persist middleware to schema stores, implementing eager/background schema fetching, pre-loading node types and system runtimes at login, adding a stale-cache-with-API-fallback pattern to the data sources store, and redesigning the connection wizard step indicator to be numeric-only with tooltips and a close icon.

## Architecture Overview

The feature modifies existing Zustand stores and React components without introducing new architectural layers. All changes follow the established patterns in the codebase:

- **Zustand stores** use `create` from `zustand` with optional `persist` middleware
- **Auth provider** runs post-login initialization via a `useEffect` that fires when `user` is set
- **Components** are "use client" React components using Material Design 3 tokens

```
┌─────────────────────────────────────────────────────────────────┐
│                        Auth Provider                             │
│  (post-login init: workspace, connectors, node-types, runtimes) │
└────────────────────────────┬────────────────────────────────────┘
                             │ fires on user authenticated
                             ▼
        ┌────────────────────┴────────────────────┐
        │                                         │
        ▼                                         ▼
┌───────────────────┐                  ┌─────────────────────┐
│ PipelineNodeTypes │                  │  SystemRuntimes     │
│     Store         │                  │     Store           │
│ (loaded flag)     │                  │ (loaded flag)       │
└───────────────────┘                  └─────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│                    Schema Discovery Store                         │
│  + persist middleware (localStorage)                              │
│  + background re-fetch (stale-while-revalidate)                  │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│                    Schema Browser Store                           │
│  + persist middleware (expandedNodes, searchQuery)                │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│                    Data Sources Store                             │
│  + lastFetchedAt timestamp                                       │
│  + staleness check + API fallback                                │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│              Connection Wizard Panel / Step Indicator             │
│  + numeric-only steps with hover tooltips                        │
│  + close icon button in header                                   │
└─────────────────────────────────────────────────────────────────┘
```

## Components

### 1. Schema Discovery Store (Persist Enhancement)

**File:** `frontend/stores/schema-discovery-store.ts`

Add Zustand `persist` middleware wrapping the existing `create` call. Only a subset of state is persisted (no loading/error flags).

```typescript
import { create } from "zustand";
import { persist } from "zustand/middleware";

const STORAGE_KEY = "dataagentx-schema-discovery-v1";

export const useSchemaDiscoveryStore = create<SchemaDiscoveryState & SchemaDiscoveryActions>()(
  persist(
    (set, get) => ({
      ...initialState,
      // ... existing actions unchanged
    }),
    {
      name: STORAGE_KEY,
      partialize: (state) => ({
        schemaTree: state.schemaTree,
        columns: state.columns,
        resolvedRuntimeType: state.resolvedRuntimeType,
        resolutionMode: state.resolutionMode,
        discoveryContext: state.discoveryContext,
        loaded: state.loaded,
      }),
    }
  )
);
```

### 2. Schema Browser Store (Persist Enhancement)

**File:** `frontend/stores/schema-browser-store.ts`

Add `persist` middleware to serialize `expandedNodes` and `searchQuery`. Since `Set` is not JSON-serializable, a custom `storage` adapter converts it to/from an array.

```typescript
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

const STORAGE_KEY = "dataagentx-schema-browser-v1";

export const useSchemaBrowserStore = create<SchemaBrowserState & SchemaBrowserActions>()(
  persist(
    (set, get) => ({
      ...initialState,
      // ... existing actions unchanged
    }),
    {
      name: STORAGE_KEY,
      partialize: (state) => ({
        expandedNodes: Array.from(state.expandedNodes),
        searchQuery: state.searchQuery,
      }),
      merge: (persisted, current) => ({
        ...current,
        ...(persisted as Partial<SchemaBrowserState>),
        expandedNodes: new Set(
          (persisted as { expandedNodes?: string[] })?.expandedNodes ?? []
        ),
      }),
    }
  )
);
```

### 3. Schema Discovery — Eager Fetch on Pipeline Open

**File:** `frontend/components/pipelines/` (pipeline workspace or layout component)

When a pipeline page mounts, extract the pipeline's `systemRuntimeId` and call `fetchSchemaTree` with that context. This pre-warms the cache so the schema browser opens instantly.

```typescript
// Inside the pipeline workspace/layout component
const fetchSchemaTree = useSchemaDiscoveryStore((s) => s.fetchSchemaTree);
const pipeline = usePipelineStore((s) => s.currentPipeline);

useEffect(() => {
  if (pipeline?.systemRuntimeId) {
    fetchSchemaTree({ runtimeId: pipeline.systemRuntimeId });
  }
}, [pipeline?.systemRuntimeId, fetchSchemaTree]);
```

### 4. Schema Discovery — Background Re-fetch on Schema Browser Open

**File:** `frontend/stores/schema-discovery-store.ts`

Modify `refetchSchemaTree` to implement a stale-while-revalidate pattern: do NOT clear `schemaTree` or set `loaded = false` while re-fetching. Instead, introduce a `backgroundLoading` flag.

```typescript
export interface SchemaDiscoveryState {
  // ... existing fields
  /** Whether a background re-fetch is in progress */
  backgroundLoading: boolean;
}

// In the store actions:
refetchSchemaTree: async (ctx) => {
  const context = ctx ?? get().discoveryContext;
  // Do NOT clear schemaTree or loaded — stale-while-revalidate
  set({ backgroundLoading: true, error: null });

  try {
    const body = buildRequestBody(context);
    const res = await apiClient.post<{
      databases: SchemaDatabaseNode[];
      runtime_type: string;
      resolution_mode: string;
    }>("/schema-discovery/tree", body);

    if (res.success && res.data) {
      set({
        schemaTree: res.data.databases ?? [],
        resolvedRuntimeType: res.data.runtime_type,
        resolutionMode: res.data.resolution_mode,
        backgroundLoading: false,
        loaded: true,
      });
    } else {
      set({
        error: res.message || "Failed to fetch schema tree",
        backgroundLoading: false,
      });
    }
  } catch (e) {
    set({ error: (e as Error).message, backgroundLoading: false });
  }
},
```

The schema browser component calls `refetchSchemaTree` on mount:

```typescript
// Inside schema browser panel component
const refetchSchemaTree = useSchemaDiscoveryStore((s) => s.refetchSchemaTree);

useEffect(() => {
  refetchSchemaTree();
}, [refetchSchemaTree]);
```

### 5. Pre-load Node Types and System Runtimes at Login

**File:** `frontend/components/providers/auth-provider.tsx`

Extend the existing post-login `useEffect` to also call `fetchNodeTypes` and `fetchRuntimes`. Both stores already have `loaded` flag guards that prevent redundant fetches.

```typescript
import { usePipelineNodeTypesStore } from "@/stores/pipeline-node-types-store";
import { useSystemRuntimesStore } from "@/stores/system-runtimes-store";

// Inside the existing post-login useEffect:
useEffect(() => {
  if (!user || isLoading) return;

  // ... existing workspace + connectors initialization ...

  // Pre-load pipeline node types (non-blocking)
  const { fetchNodeTypes } = usePipelineNodeTypesStore.getState();
  fetchNodeTypes().catch(() => {
    // Swallow error — non-critical pre-load
  });

  // Pre-load system runtimes (non-blocking)
  const { fetchRuntimes } = useSystemRuntimesStore.getState();
  fetchRuntimes().catch(() => {
    // Swallow error — non-critical pre-load
  });
}, [user, isLoading]);
```

### 6. Data Sources Store — Stale Cache with API Fallback

**File:** `frontend/stores/data-sources-store.ts`

Add a `lastFetchedAt` timestamp and a `STALE_THRESHOLD_MS` constant. Introduce a `fetchIfStale` action that checks freshness before calling the API.

```typescript
const STALE_THRESHOLD_MS = 5 * 60 * 1000; // 5 minutes

export interface DataSourcesState extends BaseStoreState<Source> {
  // ... existing fields
  lastFetchedAt: number | null;
}

export interface DataSourcesActions extends BaseStoreActions<Source> {
  // ... existing actions
  /** Fetch connections only if cache is empty or stale */
  fetchIfStale: () => Promise<void>;
}

// In the store:
fetchIfStale: async () => {
  const { data, lastFetchedAt } = get();
  const now = Date.now();
  const isStale = !lastFetchedAt || (now - lastFetchedAt) > STALE_THRESHOLD_MS;
  const isEmpty = data.length === 0;

  if (!isEmpty && !isStale) return; // Use cached data

  set({ loading: true, error: null });
  try {
    const res = await apiClient.get<Source[]>("/data-sources");
    set({
      data: Array.isArray(res.data) ? res.data : [],
      meta: res.meta ?? null,
      loading: false,
      lastFetchedAt: Date.now(),
    });
  } catch (e) {
    // On failure, keep stale data but set error
    set({ error: (e as Error).message, loading: false });
  }
},
```

### 7. Step Indicator — Numeric Only with Tooltips

**File:** `frontend/components/data/connection-wizard/step-indicator.tsx`

Remove the text label rendering entirely (ignore `compact` prop for label display). Add a tooltip on hover using a `title` attribute and ARIA attributes.

```typescript
"use client";

import { useState } from "react";

export interface StepIndicatorProps {
  currentStep: number;
  totalSteps: number;
  steps: { label: string; completed: boolean }[];
  compact?: boolean;
}

export function StepIndicator({ currentStep, totalSteps, steps }: StepIndicatorProps) {
  const [hoveredStep, setHoveredStep] = useState<number | null>(null);

  return (
    <div className="flex items-center gap-1 overflow-x-auto">
      {steps.map((step, i) => {
        const stepNum = i + 1;
        const isActive = stepNum === currentStep;
        const isDone = step.completed;

        return (
          <div key={stepNum} className="flex items-center relative">
            {i > 0 && (
              <div className="w-3 h-px bg-outline-variant/40 shrink-0" />
            )}
            <div
              className="flex items-center gap-1 shrink-0 relative"
              onMouseEnter={() => setHoveredStep(stepNum)}
              onMouseLeave={() => setHoveredStep(null)}
            >
              <span
                className={`w-5 h-5 flex items-center justify-center font-headline font-bold text-[10px] shrink-0 transition-colors ${
                  isActive
                    ? "bg-primary text-on-primary"
                    : isDone
                      ? "bg-tertiary text-on-primary"
                      : "bg-surface-container-high text-on-surface-variant"
                }`}
                aria-label={step.label}
              >
                {isDone ? "✓" : stepNum}
              </span>
              {/* Tooltip */}
              {hoveredStep === stepNum && (
                <div
                  role="tooltip"
                  aria-label={step.label}
                  className="absolute top-full left-1/2 -translate-x-1/2 mt-1 px-2 py-1 bg-inverse-surface text-inverse-on-surface text-[10px] font-label whitespace-nowrap z-50 shadow-md"
                >
                  {step.label}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
```

### 8. Connection Wizard Panel — Close Icon in Header

**File:** `frontend/components/data/connection-wizard/connection-wizard-panel.tsx`

The panel already has a close button in the header with `aria-label="Close wizard"`. The existing implementation satisfies this requirement. No structural change is needed — the close button already calls `onClose` which closes the wizard. The only change is ensuring the wizard store state is also reset on close.

```typescript
// In the header section (already exists):
<button
  ref={closeBtnRef}
  type="button"
  onClick={() => {
    onClose();
    useConnectionWizardStore.getState().reset();
  }}
  className="p-1.5 text-on-surface-variant hover:text-error hover:bg-error/5 transition-colors border border-outline-variant/30"
  aria-label="Close wizard"
>
  <Icon name="close" size={18} />
</button>
```

## Interfaces

### Schema Discovery Store (Updated)

```typescript
export interface SchemaDiscoveryState {
  schemaTree: SchemaDatabaseNode[];
  columns: Record<string, SchemaColumn[]>;
  previewData: SchemaPreviewData | null;
  resolvedRuntimeType: string | null;
  resolutionMode: string | null;
  discoveryContext: SchemaDiscoveryContext;
  loaded: boolean;
  loading: boolean;
  backgroundLoading: boolean; // NEW
  columnsLoading: boolean;
  error: string | null;
}
```

### Schema Browser Store (Persist Shape)

```typescript
// Shape persisted to localStorage (expandedNodes serialized as array)
interface PersistedSchemaBrowserState {
  expandedNodes: string[];
  searchQuery: string;
}
```

### Data Sources Store (Updated)

```typescript
export interface DataSourcesState extends BaseStoreState<Source> {
  filters: { status: string; connectorType: string; owner: string };
  searchQuery: string;
  sortBy: "newest" | "nameAsc" | "nameDesc" | "mostRecords";
  page: number;
  pageSize: number;
  lastFetchedAt: number | null; // NEW
}

export interface DataSourcesActions extends BaseStoreActions<Source> {
  // ... existing actions
  fetchIfStale: () => Promise<void>; // NEW
}
```

### Step Indicator Props (Unchanged Interface)

```typescript
export interface StepIndicatorProps {
  currentStep: number;
  totalSteps: number;
  steps: { label: string; completed: boolean }[];
  compact?: boolean; // kept for API compatibility, no longer affects label display
}
```

## Data Models

### localStorage Keys

| Key | Store | Versioned | Content |
|-----|-------|-----------|---------|
| `dataagentx-schema-discovery-v1` | SchemaDiscoveryStore | Yes (v1) | schemaTree, columns, resolvedRuntimeType, resolutionMode, discoveryContext, loaded |
| `dataagentx-schema-browser-v1` | SchemaBrowserStore | Yes (v1) | expandedNodes (as array), searchQuery |

### Stale Threshold Configuration

```typescript
const STALE_THRESHOLD_MS = 5 * 60 * 1000; // 5 minutes
```

The threshold is defined as a module-level constant in `data-sources-store.ts`. It can be extracted to a shared config if other stores need similar staleness logic in the future.

## Error Handling

| Scenario | Behavior |
|----------|----------|
| Schema tree re-fetch fails | Retain cached `schemaTree`, set `error` state, clear `backgroundLoading` |
| Node types pre-load fails at login | Swallow error, app continues loading normally |
| System runtimes pre-load fails at login | Swallow error, app continues loading normally |
| Data sources API fetch fails | Keep stale cached data, set `error` state, clear `loading` |
| localStorage unavailable or corrupt | Zustand persist middleware falls back to in-memory state (default behavior) |
| localStorage version mismatch | Old key is ignored; store starts fresh with `initialState` |

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Persist Round-Trip Preserves State

For any valid schema discovery state (schema tree, columns cache, resolved runtime type, resolution mode, discovery context, loaded flag) or schema browser state (expanded nodes set, search query), serializing to localStorage and then rehydrating SHALL produce a state equivalent to the original.

**Validates: Requirements 1.2, 1.6**

### Property 2: Background Re-fetch Preserves Cached Data

For any non-empty cached schema tree, initiating a background re-fetch SHALL NOT clear or modify the existing schema tree data while the fetch is in progress.

**Validates: Requirements 2.3**

### Property 3: Successful Re-fetch Replaces Cached Data

For any cached schema tree and any new schema tree returned by a successful API response, the store SHALL replace the old schema tree entirely with the new data after the re-fetch completes.

**Validates: Requirements 2.4**

### Property 4: Failed Re-fetch Retains Cached Data with Error

For any non-empty cached schema tree, if a background re-fetch fails, the store SHALL retain the original cached schema tree unchanged and set the error state to a non-null value.

**Validates: Requirements 2.5**

### Property 5: Loaded Flag Prevents Redundant Fetch

For any store (Pipeline Node Types or System Runtimes) where the loaded flag is true, calling the fetch action SHALL NOT initiate an API request.

**Validates: Requirements 3.3, 3.4**

### Property 6: Staleness Determines Fetch Behavior

For any Data Sources store state with a `lastFetchedAt` timestamp, calling `fetchIfStale` SHALL trigger an API fetch if and only if the data array is empty OR `(Date.now() - lastFetchedAt)` exceeds the stale threshold.

**Validates: Requirements 4.2, 4.5**

### Property 7: Successful Data Sources Fetch Updates Timestamp

For any successful API response to the data sources fetch, the store SHALL update both the `data` array with the response payload AND set `lastFetchedAt` to a value representing the current time.

**Validates: Requirements 4.4**

### Property 8: Failed Data Sources Fetch Preserves Stale Data

For any non-empty cached data sources list, if the API fetch fails, the store SHALL retain the existing data array unchanged and set the error state to a non-null value.

**Validates: Requirements 4.6**

### Property 9: Step Indicator Renders Numbers Only

For any step configuration (any number of steps, any combination of active/completed states, any value of the compact prop), the Step Indicator SHALL render only numeric step indicators without text labels in the DOM.

**Validates: Requirements 5.1**

### Property 10: Step Tooltip Shows Correct Label with Accessible Attributes

For any step in the Step Indicator, when hovered, the rendered tooltip SHALL contain the step's label text and include `role="tooltip"` and an `aria-label` attribute matching the step label.

**Validates: Requirements 5.2, 5.3**
