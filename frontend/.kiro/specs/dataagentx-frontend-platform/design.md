# Design Document: DataAgentX Frontend Platform

## Overview

DataAgentX is a comprehensive data/AI platform frontend built with Next.js 16 (App Router, Turbopack), React 19, TypeScript 5.9, Tailwind CSS 4, and shadcn/ui. The platform provides 65 pages across 10 sections — covering data ingestion, model management, pipeline orchestration, AI agent building, reporting, rule engines, operations monitoring, and administration. The frontend communicates exclusively through a Django API Gateway, authenticates via Keycloak (OIDC/RBAC), and is containerized with Docker for development and production deployment.

The architecture follows a modular, section-based structure where each of the 10 platform sections is a self-contained route group with shared layouts, dedicated Zustand stores, and co-located components. A centralized API client layer abstracts all backend communication, while a shared component library built on shadcn/ui ensures visual consistency across the platform. The state management strategy uses Zustand with slices pattern — global stores for auth/workspace context and section-scoped stores for domain-specific state.

The platform targets the DataAgentX backend architecture, integrating with PostgreSQL (metadata), Temporal (workflow orchestration), MinIO (storage), etcd (config/state), and the full observability stack (Prometheus, Loki, Tempo, Grafana). All API calls are routed through the Django gateway, which handles service orchestration and authorization enforcement.

## Architecture

```mermaid
graph TD
    subgraph "Browser"
        APP[Next.js App Shell]
        AUTH[Auth Provider - Keycloak OIDC]
        ROUTER[App Router]
        LAYOUT[Root Layout + Section Layouts]
    end

    subgraph "Shared Layer"
        UI[shadcn/ui Component Library]
        STORES[Zustand Stores]
        API[API Client Layer]
        FORMS[React Hook Form + Zod]
        HOOKS[Custom Hooks]
    end

    subgraph "Section Route Groups"
        S1["/(overview) - 4 pages"]
        S2["/(data) - 7 pages"]
        S3["/(models) - 7 pages"]
        S4["/(pipelines) - 10 pages"]
        S5["/(agents) - 7 pages"]
        S6["/(ai-models) - 4 pages"]
        S7["/(reports) - 5 pages"]
        S8["/(rules) - 7 pages"]
        S9["/(operations) - 5 pages"]
        S10["/(admin) - 5 pages"]
    end

    subgraph "Backend - DataAgentX"
        GW[Django API Gateway]
        KC[Keycloak]
        PG[PostgreSQL]
        TMP[Temporal]
        MINIO[MinIO]
        ETCD[etcd]
        PROM[Prometheus]
        LOKI[Loki]
    end

    APP --> AUTH
    APP --> ROUTER
    ROUTER --> LAYOUT
    LAYOUT --> S1 & S2 & S3 & S4 & S5 & S6 & S7 & S8 & S9 & S10

    S1 & S2 & S3 & S4 & S5 & S6 & S7 & S8 & S9 & S10 --> UI
    S1 & S2 & S3 & S4 & S5 & S6 & S7 & S8 & S9 & S10 --> STORES
    S1 & S2 & S3 & S4 & S5 & S6 & S7 & S8 & S9 & S10 --> HOOKS

    STORES --> API
    FORMS --> API
    API --> GW
    AUTH --> KC
    GW --> PG & TMP & MINIO & ETCD & PROM & LOKI
```

## Project Structure

```
dataagentx-frontend/
├── .docker/
│   ├── Dockerfile
│   ├── Dockerfile.dev
│   └── docker-compose.yml
├── public/
│   └── assets/
├── src/
│   ├── app/
│   │   ├── layout.tsx                    # Root layout (providers, sidebar, topbar)
│   │   ├── page.tsx                      # Redirect to /overview
│   │   ├── (auth)/
│   │   │   ├── login/page.tsx
│   │   │   └── callback/page.tsx
│   │   ├── (overview)/
│   │   │   ├── layout.tsx
│   │   │   ├── welcome/page.tsx
│   │   │   ├── dashboard/page.tsx
│   │   │   ├── workspace-setup/page.tsx
│   │   │   └── connect-source/page.tsx
│   │   ├── (data)/
│   │   │   ├── layout.tsx
│   │   │   ├── sources/page.tsx
│   │   │   ├── sources/[id]/page.tsx
│   │   │   ├── destinations/page.tsx
│   │   │   ├── marketplace/page.tsx
│   │   │   ├── preview/page.tsx
│   │   │   ├── sync/page.tsx
│   │   │   └── export/page.tsx
│   │   ├── (models)/
│   │   │   ├── layout.tsx
│   │   │   ├── objects/page.tsx
│   │   │   ├── objects/builder/page.tsx
│   │   │   ├── relationships/page.tsx
│   │   │   ├── schema/page.tsx
│   │   │   ├── contracts/page.tsx
│   │   │   ├── semantic/page.tsx
│   │   │   └── lineage/page.tsx
│   │   ├── (pipelines)/
│   │   │   ├── layout.tsx
│   │   │   ├── dashboard/page.tsx
│   │   │   ├── builder/page.tsx
│   │   │   ├── code/page.tsx
│   │   │   ├── serializer/page.tsx        # ETL config ↔ code conversion (Req 31)
│   │   │   ├── executor/page.tsx          # Interactive code execution (Req 32)
│   │   │   ├── auto-generate/page.tsx
│   │   │   ├── validation/page.tsx
│   │   │   ├── scheduling/page.tsx
│   │   │   ├── console/page.tsx
│   │   │   └── runs/page.tsx
│   │   ├── (agents)/
│   │   │   ├── layout.tsx
│   │   │   ├── library/page.tsx
│   │   │   ├── builder/page.tsx
│   │   │   ├── prompts/page.tsx
│   │   │   ├── prompt-designer/page.tsx
│   │   │   ├── rag/page.tsx
│   │   │   ├── tools/page.tsx
│   │   │   └── monitoring/page.tsx
│   │   ├── (ai-models)/
│   │   │   ├── layout.tsx
│   │   │   ├── registry/page.tsx
│   │   │   ├── evaluation/page.tsx
│   │   │   ├── runtime/page.tsx
│   │   │   └── runtime/register/page.tsx
│   │   ├── (reports)/
│   │   │   ├── layout.tsx
│   │   │   ├── explorer/page.tsx
│   │   │   ├── builder/page.tsx
│   │   │   ├── dashboards/page.tsx
│   │   │   ├── scheduled/page.tsx
│   │   │   └── insights/page.tsx
│   │   ├── (rules)/
│   │   │   ├── layout.tsx
│   │   │   ├── library/page.tsx
│   │   │   ├── builder/page.tsx
│   │   │   ├── attachments/page.tsx
│   │   │   ├── monitoring/page.tsx
│   │   │   ├── policies/page.tsx
│   │   │   ├── governance/page.tsx
│   │   │   └── simulation/page.tsx
│   │   ├── (operations)/
│   │   │   ├── layout.tsx
│   │   │   ├── dashboard/page.tsx
│   │   │   ├── agent-runs/page.tsx
│   │   │   ├── alerts/page.tsx
│   │   │   ├── performance/page.tsx
│   │   │   └── usage/page.tsx
│   │   └── (admin)/
│   │       ├── layout.tsx
│   │       ├── users/page.tsx
│   │       ├── workspaces/page.tsx
│   │       ├── audit/page.tsx
│   │       ├── security/page.tsx
│   │       └── billing/page.tsx
│   ├── components/
│   │   ├── ui/                           # shadcn/ui primitives
│   │   ├── layout/
│   │   │   ├── sidebar.tsx
│   │   │   ├── topbar.tsx
│   │   │   ├── breadcrumbs.tsx
│   │   │   └── section-nav.tsx
│   │   ├── providers/
│   │   │   ├── theme-provider.tsx        # next-themes wrapper (light/dark/system)
│   │   │   └── app-providers.tsx         # Composes all providers (auth, theme, etc.)
│   │   ├── shared/
│   │   │   ├── data-table.tsx
│   │   │   ├── search-filter.tsx
│   │   │   ├── status-badge.tsx
│   │   │   ├── metric-card.tsx
│   │   │   ├── empty-state.tsx
│   │   │   ├── loading-skeleton.tsx
│   │   │   ├── confirm-dialog.tsx
│   │   │   ├── toast-provider.tsx        # Sonner toast wrapper
│   │   │   ├── skip-nav.tsx              # Skip-to-content link (a11y)
│   │   │   └── code-editor.tsx
│   │   └── domain/                       # Section-specific shared components
│   │       ├── pipeline-node.tsx
│   │       ├── agent-card.tsx
│   │       ├── rule-condition.tsx
│   │       └── lineage-graph.tsx
│   ├── lib/
│   │   ├── api/
│   │   │   ├── client.ts                 # Axios/fetch wrapper
│   │   │   ├── endpoints.ts              # API endpoint constants
│   │   │   ├── types.ts                  # API response types
│   │   │   └── services/
│   │   │       ├── data.service.ts
│   │   │       ├── models.service.ts
│   │   │       ├── pipelines.service.ts
│   │   │       ├── serializer.service.ts   # ETL config ↔ code (Req 31)
│   │   │       ├── executor.service.ts     # Code execution engine (Req 32)
│   │   │       ├── agents.service.ts
│   │   │       ├── ai-models.service.ts
│   │   │       ├── reports.service.ts
│   │   │       ├── rules.service.ts
│   │   │       ├── operations.service.ts
│   │   │       ├── health.service.ts       # /health/live + /health/ready (Req 27)
│   │   │       └── admin.service.ts
│   │   ├── auth/
│   │   │   ├── keycloak.ts               # Keycloak client config
│   │   │   ├── provider.tsx              # Auth context provider
│   │   │   └── middleware.ts             # Route protection
│   │   ├── stores/
│   │   │   ├── auth.store.ts
│   │   │   ├── workspace.store.ts
│   │   │   ├── data.store.ts
│   │   │   ├── models.store.ts
│   │   │   ├── pipelines.store.ts
│   │   │   ├── agents.store.ts
│   │   │   ├── ai-models.store.ts
│   │   │   ├── reports.store.ts
│   │   │   ├── rules.store.ts
│   │   │   ├── operations.store.ts
│   │   │   └── admin.store.ts
│   │   ├── hooks/
│   │   │   ├── use-auth.ts
│   │   │   ├── use-workspace.ts
│   │   │   ├── use-theme.ts              # Theme toggle hook (wraps next-themes)
│   │   │   ├── use-pagination.ts
│   │   │   ├── use-debounce.ts
│   │   │   ├── use-url-state.ts           # URL ↔ state sync for deep linking
│   │   │   ├── use-websocket.ts
│   │   │   └── use-realtime.ts
│   │   ├── schemas/                      # Zod validation schemas
│   │   │   ├── data.schemas.ts
│   │   │   ├── models.schemas.ts
│   │   │   ├── pipelines.schemas.ts
│   │   │   ├── agents.schemas.ts
│   │   │   ├── rules.schemas.ts
│   │   │   └── admin.schemas.ts
│   │   ├── types/
│   │   │   ├── common.ts
│   │   │   ├── data.ts
│   │   │   ├── models.ts
│   │   │   ├── pipelines.ts
│   │   │   ├── agents.ts
│   │   │   ├── ai-models.ts
│   │   │   ├── reports.ts
│   │   │   ├── rules.ts
│   │   │   ├── operations.ts
│   │   │   └── admin.ts
│   │   └── utils/
│   │       ├── cn.ts                     # Tailwind class merge
│   │       ├── format.ts
│   │       ├── constants.ts
│   │       ├── storage.ts               # localStorage/sessionStorage helpers with SSR guard
│   │       └── sanitize.ts              # DOMPurify wrapper for HTML sanitization
│   └── middleware.ts                     # Next.js middleware (auth guard)
├── sentry.client.config.ts              # Sentry browser SDK init
├── sentry.server.config.ts              # Sentry server SDK init
├── tailwind.config.ts
├── next.config.ts
├── tsconfig.json
├── package.json
└── .env.local
```


## Sequence Diagrams

### Authentication Flow (Keycloak OIDC)

```mermaid
sequenceDiagram
    participant U as User/Browser
    participant NX as Next.js App
    participant MW as Middleware
    participant KC as Keycloak
    participant API as Django Gateway

    U->>NX: Navigate to /dashboard
    NX->>MW: Check route
    MW->>MW: Check auth cookie/token
    alt No valid token
        MW-->>U: Redirect to /login
        U->>KC: OIDC Authorization Request
        KC-->>U: Login Page
        U->>KC: Submit credentials
        KC-->>U: Redirect with auth code
        U->>NX: /callback?code=xxx
        NX->>KC: Exchange code for tokens
        KC-->>NX: access_token + refresh_token + id_token
        NX->>NX: Store tokens (httpOnly cookie)
        NX-->>U: Redirect to /dashboard
    else Valid token
        MW->>MW: Decode JWT, extract roles
        MW-->>NX: Proceed with user context
        NX->>API: GET /api/dashboard (Bearer token)
        API-->>NX: Dashboard data
        NX-->>U: Render dashboard
    end
```

### Data Source Connection Flow

```mermaid
sequenceDiagram
    participant U as User
    participant P as Source Explorer Page
    participant F as Connection Form
    participant S as Data Store (Zustand)
    participant API as Django Gateway
    participant TMP as Temporal

    U->>P: Click "Add Source"
    P->>F: Open connector form
    U->>F: Select connector type
    F->>API: GET /api/connectors/{type}/schema
    API-->>F: Connection config schema
    F->>F: Generate form from schema (Zod)
    U->>F: Fill credentials + config
    F->>F: Validate with Zod schema
    F->>API: POST /api/sources/test-connection
    API-->>F: Connection test result
    alt Test successful
        F->>API: POST /api/sources
        API->>TMP: Start discovery workflow
        API-->>F: Source created (pending discovery)
        F->>S: Update sources list
        S-->>P: Re-render with new source
        TMP-->>API: Discovery complete
        API-->>P: WebSocket: source ready
    else Test failed
        F-->>U: Show connection error
    end
```

### Pipeline Execution Flow

```mermaid
sequenceDiagram
    participant U as User
    participant PB as Pipeline Builder
    participant S as Pipeline Store
    participant API as Django Gateway
    participant TMP as Temporal
    participant WS as WebSocket

    U->>PB: Design pipeline (drag & drop)
    PB->>S: Update pipeline graph state
    U->>PB: Click "Run Pipeline"
    PB->>API: POST /api/pipelines/{id}/validate
    API-->>PB: Validation result
    alt Valid
        PB->>API: POST /api/pipelines/{id}/run
        API->>TMP: Start pipeline workflow
        API-->>PB: Run ID + status: queued
        PB->>WS: Subscribe to run/{runId}
        loop Pipeline executing
            TMP-->>API: Step progress update
            API-->>WS: Push step status
            WS-->>PB: Update node statuses
            PB->>S: Update run state
        end
        TMP-->>API: Pipeline complete
        API-->>WS: Final status
        WS-->>PB: Run complete
    else Invalid
        PB-->>U: Show validation errors on nodes
    end
```

### Agent Builder Flow

```mermaid
sequenceDiagram
    participant U as User
    participant AB as Agent Builder
    participant S as Agent Store
    participant API as Django Gateway

    U->>AB: Create new agent
    AB->>API: GET /api/prompts (available prompts)
    AB->>API: GET /api/tools (available tools/MCPs)
    API-->>AB: Prompts + Tools lists
    U->>AB: Configure agent (name, model, prompts, tools)
    AB->>S: Update agent draft state
    U->>AB: Add RAG context
    AB->>API: GET /api/rag/contexts
    API-->>AB: Available RAG contexts
    U->>AB: Select context + configure retrieval
    U->>AB: Click "Test Agent"
    AB->>API: POST /api/agents/{id}/test
    API-->>AB: Stream test response
    AB-->>U: Show test output
    U->>AB: Click "Deploy"
    AB->>API: POST /api/agents/{id}/deploy
    API-->>AB: Agent deployed
    AB->>S: Update agent status
```

## Components and Interfaces

### Layout Components

#### AppShell

The root layout component that wraps all authenticated pages.

```typescript
interface AppShellProps {
  children: React.ReactNode;
}

// Responsibilities:
// - Wraps children in AppProviders (ThemeProvider, AuthProvider, etc.)
// - Renders Sidebar, Topbar, and main content area
// - Provides workspace context
// - Handles responsive layout (collapsed sidebar on mobile)
// - Manages global keyboard shortcuts
```

#### ThemeProvider

Wraps the entire app with `next-themes` to support light, dark, and system-preferred themes. All components consume theme via CSS custom properties (tokens) defined on `:root` and `.dark`. The provider is mounted in the root layout as the outermost wrapper to ensure all UI respects the active theme.

```typescript
// src/components/providers/theme-provider.tsx
// Thin wrapper around next-themes ThemeProvider

interface ThemeProviderProps {
  children: React.ReactNode;
  defaultTheme?: "light" | "dark" | "system";
  storageKey?: string; // localStorage key, default: "dataagentx-theme"
}

// Mounts <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
// Uses class strategy so Tailwind's `dark:` variant works natively
```

```typescript
// src/components/providers/app-providers.tsx
// Composes all providers in correct nesting order

interface AppProvidersProps {
  children: React.ReactNode;
}

// Nesting order (outermost → innermost):
// ThemeProvider → AuthProvider → WorkspaceProvider → children
```

#### Theme Tokens (CSS Custom Properties)

All colors are defined as HSL CSS custom properties on `:root` (light) and `.dark` (dark), following the shadcn/ui convention. Components reference these tokens via Tailwind classes — never raw color values.

```css
/* src/app/globals.css */

@layer base {
  :root {
    /* Core surface tokens */
    --background: 0 0% 100%;
    --foreground: 222.2 84% 4.9%;

    /* Card / Panel surfaces */
    --card: 0 0% 100%;
    --card-foreground: 222.2 84% 4.9%;

    /* Popover / Dropdown surfaces */
    --popover: 0 0% 100%;
    --popover-foreground: 222.2 84% 4.9%;

    /* Primary action color */
    --primary: 221.2 83.2% 53.3%;
    --primary-foreground: 210 40% 98%;

    /* Secondary / muted action */
    --secondary: 210 40% 96.1%;
    --secondary-foreground: 222.2 47.4% 11.2%;

    /* Muted / disabled surfaces */
    --muted: 210 40% 96.1%;
    --muted-foreground: 215.4 16.3% 46.9%;

    /* Accent / hover highlights */
    --accent: 210 40% 96.1%;
    --accent-foreground: 222.2 47.4% 11.2%;

    /* Destructive / error */
    --destructive: 0 84.2% 60.2%;
    --destructive-foreground: 210 40% 98%;

    /* Borders and inputs */
    --border: 214.3 31.8% 91.4%;
    --input: 214.3 31.8% 91.4%;
    --ring: 221.2 83.2% 53.3%;

    /* Sidebar tokens */
    --sidebar-background: 0 0% 98%;
    --sidebar-foreground: 240 5.3% 26.1%;
    --sidebar-primary: 221.2 83.2% 53.3%;
    --sidebar-primary-foreground: 0 0% 100%;
    --sidebar-accent: 240 4.8% 95.9%;
    --sidebar-accent-foreground: 240 5.9% 10%;
    --sidebar-border: 220 13% 91%;
    --sidebar-ring: 221.2 83.2% 53.3%;

    /* Chart palette */
    --chart-1: 221.2 83.2% 53.3%;
    --chart-2: 160 60% 45%;
    --chart-3: 30 80% 55%;
    --chart-4: 280 65% 60%;
    --chart-5: 340 75% 55%;

    /* Layout */
    --radius: 0.5rem;
  }

  .dark {
    --background: 222.2 84% 4.9%;
    --foreground: 210 40% 98%;

    --card: 222.2 84% 4.9%;
    --card-foreground: 210 40% 98%;

    --popover: 222.2 84% 4.9%;
    --popover-foreground: 210 40% 98%;

    --primary: 217.2 91.2% 59.8%;
    --primary-foreground: 222.2 47.4% 11.2%;

    --secondary: 217.2 32.6% 17.5%;
    --secondary-foreground: 210 40% 98%;

    --muted: 217.2 32.6% 17.5%;
    --muted-foreground: 215 20.2% 65.1%;

    --accent: 217.2 32.6% 17.5%;
    --accent-foreground: 210 40% 98%;

    --destructive: 0 62.8% 30.6%;
    --destructive-foreground: 210 40% 98%;

    --border: 217.2 32.6% 17.5%;
    --input: 217.2 32.6% 17.5%;
    --ring: 224.3 76.3% 48%;

    --sidebar-background: 240 5.9% 10%;
    --sidebar-foreground: 240 4.8% 95.9%;
    --sidebar-primary: 224.3 76.3% 48%;
    --sidebar-primary-foreground: 0 0% 100%;
    --sidebar-accent: 240 3.7% 15.9%;
    --sidebar-accent-foreground: 240 4.8% 95.9%;
    --sidebar-border: 240 3.7% 15.9%;
    --sidebar-ring: 217.2 91.2% 59.8%;

    --chart-1: 217.2 91.2% 59.8%;
    --chart-2: 160 60% 45%;
    --chart-3: 30 80% 55%;
    --chart-4: 280 65% 60%;
    --chart-5: 340 75% 55%;
  }
}
```

#### useTheme Hook

```typescript
// src/lib/hooks/use-theme.ts
// Wraps next-themes useTheme with typed interface

interface UseThemeReturn {
  theme: "light" | "dark" | "system";
  resolvedTheme: "light" | "dark"; // Actual applied theme (resolves "system")
  setTheme: (theme: "light" | "dark" | "system") => void;
  toggleTheme: () => void; // Cycles: light → dark → system → light
}
```

#### useUrlState Hook — Deep Linking & URL State Synchronization

Syncs component state with URL query params so every filter, tab, page, and sort is reflected in the URL. Refresh restores state, shared URLs open the exact same view, and browser back/forward works correctly.

```typescript
// src/lib/hooks/use-url-state.ts

/**
 * Preconditions:
 *   - Called inside a client component within Next.js App Router
 *   - schema is a Zod object schema defining param names, types, and defaults
 * Postconditions:
 *   - Returns parsed + validated state from current URL search params
 *   - setState updates both local state AND URL query params (shallow, no navigation)
 *   - Invalid/missing params fall back to schema defaults
 *   - URL is updated via router.replace (no history entry for every keystroke)
 *   - Rapid updates are debounced at 150ms to avoid URL thrashing
 */

interface UseUrlStateOptions<T extends z.ZodObject<any>> {
  schema: T;                              // Zod schema with .default() on each field
  debounceMs?: number;                    // Default: 150ms
  prefix?: string;                        // Optional param prefix to avoid collisions (e.g. "src_")
}

type UseUrlStateReturn<T extends z.ZodObject<any>> = [
  z.infer<T>,                             // Current parsed state
  (updates: Partial<z.infer<T>>) => void, // Setter — merges partial updates into URL
  () => void,                             // Reset — clears all params back to defaults
];

function useUrlState<T extends z.ZodObject<any>>(
  options: UseUrlStateOptions<T>
): UseUrlStateReturn<T>;
```

```typescript
// Example Zod schema for a list page's URL state

const sourceListUrlSchema = z.object({
  page:    z.coerce.number().int().min(1).default(1),
  size:    z.coerce.number().int().min(10).max(100).default(20),
  search:  z.string().default(""),
  status:  z.enum(["all", "active", "paused", "error", "syncing"]).default("all"),
  sortBy:  z.enum(["name", "createdAt", "lastSyncAt", "status"]).default("createdAt"),
  sortDir: z.enum(["asc", "desc"]).default("desc"),
  tab:     z.enum(["grid", "list"]).default("grid"),
});

// URL produced: /sources?page=2&status=active&sortBy=name&sortDir=asc&tab=list
// Missing params use defaults: /sources → page=1, size=20, search="", status="all", ...
```

```typescript
// Usage in a page component
"use client";

import { useUrlState } from "@/lib/hooks/use-url-state";

export default function SourceExplorerPage() {
  const [urlState, setUrlState, resetUrlState] = useUrlState({
    schema: sourceListUrlSchema,
  });

  const { sources, loading, fetchSources } = useDataStore();

  // Fetch whenever URL state changes
  useEffect(() => {
    fetchSources({
      page: urlState.page,
      pageSize: urlState.size,
      search: urlState.search,
      sortBy: urlState.sortBy,
      sortOrder: urlState.sortDir,
      filters: urlState.status !== "all" ? { status: [urlState.status] } : {},
    });
  }, [urlState, fetchSources]);

  return (
    <div className="space-y-4">
      <SearchFilter
        value={urlState.search}
        onChange={(search) => setUrlState({ search, page: 1 })}
        placeholder="Search sources..."
        filters={[{ key: "status", label: "Status", type: "select", options: statusOptions }]}
        activeFilters={{ status: [urlState.status] }}
        onFilterChange={(f) => setUrlState({ status: f.status?.[0] ?? "all", page: 1 })}
      />
      <DataTable
        columns={sourceColumns}
        data={sources}
        loading={loading.sources}
        pagination={{ pageIndex: urlState.page, pageSize: urlState.size, totalCount: pagination.totalCount }}
        onPaginationChange={(p) => setUrlState({ page: p.pageIndex, size: p.pageSize })}
        sorting={[{ id: urlState.sortBy, desc: urlState.sortDir === "desc" }]}
        onSortingChange={(s) => setUrlState({ sortBy: s[0]?.id, sortDir: s[0]?.desc ? "desc" : "asc" })}
      />
    </div>
  );
}
```

**Pages that use URL state synchronization:**

| Section | Page | URL Params |
|---------|------|------------|
| Data | Source Explorer | `page`, `size`, `search`, `status`, `sortBy`, `sortDir`, `tab` |
| Data | Source Detail | `tab` (tables / profile / lineage) |
| Data | Destination Explorer | `page`, `search`, `status` |
| Data | Connector Marketplace | `search`, `category` |
| Data | Sync Configuration | `sourceId`, `tab` |
| Models | Object Library | `page`, `search`, `status`, `domain` |
| Models | Schema Versioning | `objectId`, `version`, `diff` |
| Models | Lineage Explorer | `nodeId`, `depth` |
| Pipelines | Pipeline Dashboard | `page`, `status`, `search`, `sortBy` |
| Pipelines | Pipeline Runs Log | `pipelineId`, `status`, `dateFrom`, `dateTo`, `page` |
| Pipelines | Run & Debug Console | `runId`, `step` |
| Pipelines | ETL Serializer | `language`, `runtime_engine`, `tab` (visual / code) |
| Pipelines | Code Executor | `jobId`, `language`, `runtime_engine` |
| Agents | Agent Library | `page`, `search`, `status`, `capability` |
| Agents | Agent Run Monitoring | `agentId`, `status`, `dateFrom`, `dateTo`, `page` |
| AI Models | Model Registry | `page`, `provider`, `type`, `status` |
| AI Models | Evaluation Dashboard | `modelId`, `datasetId` |
| Reports | Report Explorer | `page`, `search`, `owner`, `tag` |
| Reports | Dashboard Builder | `dashboardId`, `edit` |
| Rules | Rule Library | `page`, `type`, `status`, `search` |
| Rules | Rule Monitoring | `ruleId`, `status`, `dateFrom`, `dateTo` |
| Rules | Policy Governance | `policyId`, `domain` |
| Operations | System Overview | `tab` (health / alerts / workflows) |
| Operations | Agent Runs Monitor | `agentId`, `status`, `page` |
| Operations | Alerts & Incidents | `severity`, `status`, `page` |
| Operations | Cost Analytics | `period`, `groupBy`, `dateFrom`, `dateTo` |
| Admin | User & Role Mgmt | `page`, `search`, `role`, `status` |
| Admin | Audit Logs | `userId`, `action`, `resource`, `dateFrom`, `dateTo`, `page` |
| Admin | Billing & Usage | `tab` (plan / invoices / usage) |

#### Sidebar

```typescript
interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
  activeSection: SectionId;
}

type SectionId =
  | "overview"
  | "data"
  | "models"
  | "pipelines"
  | "agents"
  | "ai-models"
  | "reports"
  | "rules"
  | "operations"
  | "admin";

interface NavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  href: string;
  section: SectionId;
  badge?: string | number;
  children?: NavItem[];
  requiredRole?: Role;
}
```

#### Topbar

```typescript
interface TopbarProps {
  title: string;
  breadcrumbs: BreadcrumbItem[];
  actions?: React.ReactNode;
}

interface BreadcrumbItem {
  label: string;
  href?: string;
}
```

### Shared Components

#### DataTable

A reusable table component wrapping TanStack Table with shadcn/ui styling.

```typescript
interface DataTableProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[];
  data: TData[];
  pagination?: PaginationState;
  onPaginationChange?: (pagination: PaginationState) => void;
  sorting?: SortingState;
  onSortingChange?: (sorting: SortingState) => void;
  filtering?: ColumnFiltersState;
  onFilteringChange?: (filters: ColumnFiltersState) => void;
  searchPlaceholder?: string;
  emptyState?: React.ReactNode;
  loading?: boolean;
  rowActions?: (row: TData) => DropdownMenuItem[];
  selectable?: boolean;
  onSelectionChange?: (selected: TData[]) => void;
  toolbar?: React.ReactNode;
}

interface PaginationState {
  pageIndex: number;
  pageSize: number;
  totalCount: number;
}
```

#### MetricCard

```typescript
interface MetricCardProps {
  title: string;
  value: string | number;
  change?: {
    value: number;
    direction: "up" | "down" | "neutral";
    period: string;
  };
  icon?: LucideIcon;
  loading?: boolean;
  href?: string;
}
```

#### SearchFilter

```typescript
interface SearchFilterProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  filters?: FilterConfig[];
  activeFilters?: Record<string, string[]>;
  onFilterChange?: (filters: Record<string, string[]>) => void;
}

interface FilterConfig {
  key: string;
  label: string;
  type: "select" | "multi-select" | "date-range";
  options?: { label: string; value: string }[];
}
```

#### StatusBadge

```typescript
interface StatusBadgeProps {
  status: "active" | "inactive" | "pending" | "error" | "running" | "completed" | "failed" | "queued";
  label?: string;
  size?: "sm" | "md";
  pulse?: boolean; // Animated pulse for running states
}
```

#### CodeEditor

```typescript
interface CodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  language: "python" | "sql" | "json" | "yaml" | "javascript";
  readOnly?: boolean;
  height?: string;
  minimap?: boolean;
  lineNumbers?: boolean;
  theme?: "light" | "dark";
}
```


## Data Models

### Common Types

```typescript
// src/lib/types/common.ts

type UUID = string;
type ISODateTime = string;
type Role = "admin" | "editor" | "viewer" | "operator";

interface User {
  id: UUID;
  email: string;
  name: string;
  avatar?: string;
  roles: Role[];
  workspaceId: UUID;
}

interface Workspace {
  id: UUID;
  name: string;
  slug: string;
  plan: "free" | "pro" | "enterprise";
  createdAt: ISODateTime;
  settings: WorkspaceSettings;
}

interface WorkspaceSettings {
  defaultTimezone: string;
  retentionDays: number;
  features: Record<string, boolean>;
}

/**
 * Standardized API response envelope.
 * ALL backend responses are wrapped in this structure (Requirement 17.10-13).
 */
interface ApiEnvelope<T> {
  success: boolean;
  data: T | null;
  message: string;
  metadata?: Record<string, unknown>;
}

/**
 * Paginated list response — the backend returns this inside the ApiEnvelope.
 * `metadata` in the envelope contains pagination, sort, and active filters.
 */
interface PaginatedResponse<T> {
  success: true;
  data: T[];
  message: string;
  metadata: {
    pagination: {
      page: number;
      page_size: number;
      total_count: number;
      total_pages: number;
    };
    sort: {
      sort_by: string;
      sort_order: "asc" | "desc";
    };
    filters: Record<string, string | string[]>;
  };
}

/**
 * Error response from the backend — success is false, data is null.
 */
interface ApiErrorResponse {
  success: false;
  data: null;
  message: string;
  metadata?: Record<string, unknown>;
}

interface ApiError {
  code: string;
  message: string;
  details?: Record<string, string[]>;
}

interface ListParams {
  page?: number;
  page_size?: number;
  search?: string;
  sort_by?: string;
  sort_order?: "asc" | "desc";
  filters?: Record<string, string | string[]>;
}
```

### Data Section Types

```typescript
// src/lib/types/data.ts

/**
 * Connector types — aligned with backend ConnectorProvider registry names.
 * Initial implementation: "postgres" only. Others added as ConnectorProviders are registered.
 */
type ConnectorType = "postgres" | "mysql" | "s3" | "api" | "mongodb" | "gcs" | "bigquery" | "snowflake" | "kafka" | "rest_api" | "file_upload";
type SyncMode = "full" | "incremental" | "cdc"; // Aligned with backend Connector.sync_mode values
type SyncStatus = "active" | "paused" | "error" | "syncing";

interface Source {
  id: UUID;
  name: string;
  connectorType: ConnectorType;
  status: SyncStatus;
  config: Record<string, unknown>; // Connector-specific config
  lastSyncAt?: ISODateTime;
  nextSyncAt?: ISODateTime;
  createdAt: ISODateTime;
  stats: {
    tablesDiscovered: number;
    rowsSynced: number;
    lastSyncDuration?: number; // seconds
  };
}

interface Destination {
  id: UUID;
  name: string;
  connectorType: ConnectorType;
  status: "active" | "inactive" | "error";
  config: Record<string, unknown>;
  createdAt: ISODateTime;
}

interface SyncConfig {
  id: UUID;
  sourceId: UUID;
  destinationId: UUID;
  streams: StreamConfig[];
  schedule: CronSchedule;
  syncMode: SyncMode;
  status: SyncStatus;
}

interface StreamConfig {
  name: string;
  selected: boolean;
  syncMode: SyncMode;
  cursorField?: string;
  primaryKey?: string[];
  destinationMapping?: string;
}

interface CronSchedule {
  expression: string;
  timezone: string;
  enabled: boolean;
}

interface DataPreview {
  columns: ColumnProfile[];
  sampleRows: Record<string, unknown>[];
  totalRows: number;
}

interface ColumnProfile {
  name: string;
  type: string;
  nullable: boolean;
  uniqueCount: number;
  nullCount: number;
  sampleValues: unknown[];
  stats?: {
    min?: number;
    max?: number;
    mean?: number;
    median?: number;
  };
}

interface ConnectorMarketplaceItem {
  id: string;
  name: string;
  type: ConnectorType;
  category: "database" | "warehouse" | "file" | "api" | "streaming";
  icon: string;
  description: string;
  status: "ga" | "beta" | "alpha";
  configSchema: Record<string, unknown>; // JSON Schema for config form
}
```

### Models Section Types

```typescript
// src/lib/types/models.ts

interface DataObject {
  id: UUID;
  name: string;
  description?: string;
  fields: ObjectField[];
  sourceId?: UUID;
  version: number;
  status: "draft" | "published" | "deprecated";
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

interface ObjectField {
  name: string;
  type: FieldType;
  nullable: boolean;
  primaryKey: boolean;
  description?: string;
  constraints?: FieldConstraint[];
  semanticType?: string; // e.g., "email", "currency", "phone"
}

type FieldType = "string" | "integer" | "float" | "boolean" | "date" | "datetime" | "json" | "array" | "uuid";

interface FieldConstraint {
  type: "unique" | "min" | "max" | "pattern" | "enum" | "foreign_key";
  value: unknown;
}

interface Relationship {
  id: UUID;
  name: string;
  sourceObjectId: UUID;
  targetObjectId: UUID;
  sourceField: string;
  targetField: string;
  type: "one_to_one" | "one_to_many" | "many_to_many";
  description?: string;
}

interface SchemaVersion {
  id: UUID;
  objectId: UUID;
  version: number;
  changes: SchemaDiff[];
  createdAt: ISODateTime;
  createdBy: UUID;
  status: "pending" | "applied" | "rolled_back";
}

interface SchemaDiff {
  type: "field_added" | "field_removed" | "field_modified" | "field_renamed";
  field: string;
  before?: Partial<ObjectField>;
  after?: Partial<ObjectField>;
}

interface DataContract {
  id: UUID;
  objectId: UUID;
  rules: ContractRule[];
  status: "active" | "draft" | "violated";
  lastValidatedAt?: ISODateTime;
}

interface ContractRule {
  field: string;
  type: "not_null" | "unique" | "range" | "pattern" | "custom_sql";
  config: Record<string, unknown>;
  severity: "error" | "warning";
}

interface LineageNode {
  id: UUID;
  type: "source" | "object" | "pipeline" | "destination";
  name: string;
  metadata?: Record<string, unknown>;
}

interface LineageEdge {
  source: UUID;
  target: UUID;
  transformationType?: string;
}
```

### Pipeline Section Types

```typescript
// src/lib/types/pipelines.ts

type PipelineStatus = "draft" | "active" | "paused" | "error" | "archived";
type NodeType = "source" | "transform" | "filter" | "join" | "aggregate" | "destination" | "branch" | "custom_code";
type RunStatus = "queued" | "running" | "completed" | "failed" | "cancelled";

interface Pipeline {
  id: UUID;
  name: string;
  description?: string;
  status: PipelineStatus;
  graph: PipelineGraph;
  schedule?: CronSchedule;
  triggers?: PipelineTrigger[];
  lastRunAt?: ISODateTime;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

interface PipelineGraph {
  nodes: PipelineNode[];
  edges: PipelineEdge[];
}

interface PipelineNode {
  id: string;
  type: NodeType;
  position: { x: number; y: number };
  data: {
    label: string;
    config: Record<string, unknown>; // Node-type-specific config
    status?: RunStatus;
  };
}

interface PipelineEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
}

interface PipelineTrigger {
  type: "cron" | "event" | "webhook" | "dependency";
  config: Record<string, unknown>;
  enabled: boolean;
}

interface PipelineRun {
  id: UUID;
  pipelineId: UUID;
  status: RunStatus;
  startedAt: ISODateTime;
  completedAt?: ISODateTime;
  duration?: number;
  nodeStatuses: Record<string, NodeRunStatus>;
  error?: string;
  triggeredBy: "manual" | "schedule" | "event";
}

interface NodeRunStatus {
  status: RunStatus;
  startedAt?: ISODateTime;
  completedAt?: ISODateTime;
  rowsProcessed?: number;
  error?: string;
  logs?: string[];
}

interface PipelineValidation {
  valid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
}

interface ValidationError {
  nodeId: string;
  message: string;
  type: "missing_config" | "invalid_connection" | "cycle_detected" | "type_mismatch";
}

interface ValidationWarning {
  nodeId: string;
  message: string;
  type: "performance" | "deprecated" | "best_practice";
}

/**
 * Runtime engine selection — aligned with backend RuntimeEngineManager (Requirement 9).
 * Each pipeline step can specify which engine to use for data processing.
 */
type RuntimeEngine = "polars" | "duckdb" | "pandas" | "spark";

/**
 * Dry run / preview mode — aligned with backend Requirement 29.
 * All job submission forms support an optional dry_run toggle.
 */
interface DryRunConfig {
  dry_run: boolean;
  sample_size?: number; // Default: 100 records
}

interface DryRunPreview {
  input_record_count: number;
  output_record_count: number;
  sample_output: Record<string, unknown>[];
  output_schema: { name: string; type: string }[];
  warnings: string[];
}

/**
 * ETL Serialization Engine types — aligned with backend Requirement 31.
 * Supports visual-to-code and code-to-visual conversion.
 */
interface ETLStageConfig {
  id: string;
  type: "filter" | "join" | "aggregate" | "source" | "sink" | "transform";
  config: Record<string, unknown>;
  dependencies?: string[];
}

interface SerializationRequest {
  stages: ETLStageConfig[];
  target_language: "sql" | "python" | "yaml";
  runtime_engine?: RuntimeEngine;
}

interface SerializationResponse {
  code: string;
  language: "sql" | "python" | "yaml";
  execution_hints: Record<string, unknown>;
  dependencies: string[];
  runtime_engine: RuntimeEngine;
}

interface DeserializationRequest {
  code: string;
  language: "sql" | "python" | "yaml";
}

interface DeserializationResponse {
  stages: ETLStageConfig[];
}

/**
 * Code Execution Engine types — aligned with backend Requirement 32.
 * Supports interactive code execution with real-time streaming.
 */
interface CodeExecutionRequest {
  code: string;
  language: "sql" | "python";
  context: {
    source_id?: UUID;
    runtime_engine?: RuntimeEngine;
    timeout_seconds?: number;
    memory_limit_mb?: number;
  };
}

interface CodeExecutionResult {
  job_id: UUID;
  status: "queued" | "running" | "completed" | "failed" | "cancelled";
  output_data?: Record<string, unknown>[];
  execution_duration_ms?: number;
  rows_processed?: number;
  runtime_engine: RuntimeEngine;
  warnings?: string[];
  errors?: string[];
}

/**
 * WebSocket message types for code execution streaming (WS /api/v1/executor/stream).
 */
interface ExecutionStreamMessage {
  type: "log" | "output" | "error" | "complete";
  payload: unknown;
}
```

### Agent Section Types

```typescript
// src/lib/types/agents.ts

type AgentStatus = "draft" | "deployed" | "paused" | "error";

interface Agent {
  id: UUID;
  name: string;
  description?: string;
  status: AgentStatus;
  modelId: UUID;
  prompts: AgentPrompt[];
  tools: AgentTool[];
  ragContextId?: UUID;
  config: AgentConfig;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

interface AgentConfig {
  temperature: number;
  maxTokens: number;
  topP: number;
  systemPrompt?: string;
  responseFormat?: "text" | "json" | "structured";
}

interface AgentPrompt {
  id: UUID;
  name: string;
  template: string;
  variables: PromptVariable[];
  version: number;
  tags: string[];
}

interface PromptVariable {
  name: string;
  type: "string" | "number" | "boolean" | "json";
  required: boolean;
  defaultValue?: unknown;
  description?: string;
}

interface AgentTool {
  id: UUID;
  name: string;
  type: "mcp" | "function" | "api";
  description: string;
  schema: Record<string, unknown>; // JSON Schema for tool input
  endpoint?: string;
  config?: Record<string, unknown>;
}

interface RAGContext {
  id: UUID;
  name: string;
  description?: string;
  documents: RAGDocument[];
  embeddingModel: string;
  chunkSize: number;
  chunkOverlap: number;
  retrievalConfig: {
    topK: number;
    scoreThreshold: number;
    strategy: "similarity" | "mmr" | "hybrid";
  };
}

interface RAGDocument {
  id: UUID;
  name: string;
  type: "pdf" | "text" | "markdown" | "html" | "csv";
  size: number;
  chunksCount: number;
  status: "processing" | "indexed" | "error";
  uploadedAt: ISODateTime;
}

interface AgentRun {
  id: UUID;
  agentId: UUID;
  status: RunStatus;
  input: string;
  output?: string;
  toolCalls?: ToolCall[];
  tokensUsed: { prompt: number; completion: number };
  duration?: number;
  startedAt: ISODateTime;
  completedAt?: ISODateTime;
}

interface ToolCall {
  toolId: UUID;
  toolName: string;
  input: Record<string, unknown>;
  output?: unknown;
  duration?: number;
  status: "success" | "error";
}
```

### AI Models Section Types

```typescript
// src/lib/types/ai-models.ts

interface AIModel {
  id: UUID;
  name: string;
  provider: "openai" | "anthropic" | "huggingface" | "custom";
  modelType: "llm" | "embedding" | "classification" | "generation";
  version: string;
  status: "active" | "deprecated" | "testing";
  config: ModelConfig;
  metrics?: ModelMetrics;
  createdAt: ISODateTime;
}

interface ModelConfig {
  endpoint?: string;
  apiKeyRef: string; // Reference to secret in etcd
  maxTokens: number;
  contextWindow: number;
  costPerToken?: { input: number; output: number };
}

interface ModelMetrics {
  totalRequests: number;
  avgLatency: number;
  errorRate: number;
  avgTokensPerRequest: number;
  costLast30Days: number;
}

interface ModelEvaluation {
  id: UUID;
  modelId: UUID;
  datasetId: UUID;
  metrics: EvalMetrics;
  status: "running" | "completed" | "failed";
  startedAt: ISODateTime;
  completedAt?: ISODateTime;
}

interface EvalMetrics {
  accuracy?: number;
  precision?: number;
  recall?: number;
  f1Score?: number;
  latencyP50: number;
  latencyP99: number;
  customMetrics?: Record<string, number>;
}

interface RuntimeInstance {
  id: UUID;
  modelId: UUID;
  status: "running" | "stopped" | "scaling" | "error";
  replicas: number;
  resourceUsage: {
    cpuPercent: number;
    memoryMB: number;
    gpuPercent?: number;
  };
  endpoint: string;
  createdAt: ISODateTime;
}
```

### Rules Section Types

```typescript
// src/lib/types/rules.ts

type RuleType = "validation" | "transformation" | "routing" | "alerting" | "policy";
type RuleStatus = "active" | "draft" | "disabled" | "error";

interface Rule {
  id: UUID;
  name: string;
  description?: string;
  type: RuleType;
  status: RuleStatus;
  conditions: RuleCondition[];
  actions: RuleAction[];
  attachments: RuleAttachment[];
  priority: number;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

interface RuleCondition {
  field: string;
  operator: "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "in" | "not_in" | "contains" | "regex" | "is_null" | "is_not_null";
  value: unknown;
  logicalOperator?: "and" | "or";
}

interface RuleAction {
  type: "reject" | "transform" | "alert" | "route" | "log" | "custom";
  config: Record<string, unknown>;
}

interface RuleAttachment {
  id: UUID;
  ruleId: UUID;
  targetType: "source" | "pipeline" | "object" | "agent";
  targetId: UUID;
  targetName: string;
}

interface Policy {
  id: UUID;
  name: string;
  description?: string;
  rules: UUID[]; // Rule IDs
  scope: "workspace" | "section" | "resource";
  enforcement: "strict" | "advisory";
  status: "active" | "draft" | "archived";
  createdAt: ISODateTime;
}

interface RuleSimulation {
  id: UUID;
  ruleId: UUID;
  sampleData: Record<string, unknown>[];
  results: SimulationResult[];
  executedAt: ISODateTime;
}

interface SimulationResult {
  input: Record<string, unknown>;
  matched: boolean;
  actionsTriggered: string[];
  output?: Record<string, unknown>;
}
```

### Reports & Operations Types

```typescript
// src/lib/types/reports.ts

interface Report {
  id: UUID;
  name: string;
  description?: string;
  type: "table" | "chart" | "dashboard" | "ai_insight";
  config: ReportConfig;
  schedule?: CronSchedule;
  lastGeneratedAt?: ISODateTime;
  createdAt: ISODateTime;
}

interface ReportConfig {
  dataSource: { type: "query" | "object" | "pipeline_output"; id: UUID };
  visualization: VisualizationConfig;
  filters?: ReportFilter[];
}

interface VisualizationConfig {
  type: "bar" | "line" | "pie" | "scatter" | "table" | "metric" | "heatmap";
  xAxis?: string;
  yAxis?: string;
  groupBy?: string;
  aggregation?: "sum" | "avg" | "count" | "min" | "max";
}

interface ReportFilter {
  field: string;
  operator: string;
  value: unknown;
  userConfigurable: boolean;
}

interface DashboardLayout {
  id: UUID;
  name: string;
  widgets: DashboardWidget[];
  createdAt: ISODateTime;
}

interface DashboardWidget {
  id: string;
  reportId: UUID;
  position: { x: number; y: number; w: number; h: number };
  title?: string;
}

// src/lib/types/operations.ts

/**
 * Backend health check response from /health/ready endpoint (Requirement 27).
 * Follows the standardized ApiEnvelope with per-provider health in `data`.
 */
interface SystemHealth {
  status: "healthy" | "degraded" | "down";
  providers: ProviderHealth;
  services: ServiceHealth[];
  lastCheckedAt: ISODateTime;
}

/**
 * Per-provider health status returned by /health/ready.
 * Maps to backend Manager health_check() results.
 */
interface ProviderHealth {
  storage: boolean;
  config: boolean;
  workflow: boolean;
  auth: boolean;
  compute: boolean;
  observability: {
    metrics: boolean;
    logs: boolean;
    traces: boolean;
  };
  runtime_engine: boolean;
}

interface ServiceHealth {
  name: string;
  status: "healthy" | "degraded" | "down";
  latency: number;
  uptime: number;
  lastError?: string;
}

interface Alert {
  id: UUID;
  severity: "critical" | "warning" | "info";
  title: string;
  message: string;
  source: string;
  status: "active" | "acknowledged" | "resolved";
  createdAt: ISODateTime;
  resolvedAt?: ISODateTime;
}

interface CostMetrics {
  totalCost: number;
  period: "daily" | "weekly" | "monthly";
  breakdown: {
    compute: number;
    storage: number;
    aiModels: number;
    networking: number;
  };
  trend: { date: string; cost: number }[];
}
```

### Admin Types

```typescript
// src/lib/types/admin.ts

interface WorkspaceMember {
  id: UUID;
  userId: UUID;
  email: string;
  name: string;
  role: Role;
  status: "active" | "invited" | "disabled";
  lastActiveAt?: ISODateTime;
  joinedAt: ISODateTime;
}

interface AuditLogEntry {
  id: UUID;
  userId: UUID;
  userName: string;
  action: string;
  resourceType: string;
  resourceId: UUID;
  resourceName: string;
  details?: Record<string, unknown>;
  ipAddress: string;
  timestamp: ISODateTime;
}

interface Secret {
  id: UUID;
  name: string;
  type: "api_key" | "connection_string" | "certificate" | "token";
  lastRotatedAt?: ISODateTime;
  expiresAt?: ISODateTime;
  usedBy: { type: string; id: UUID; name: string }[];
  createdAt: ISODateTime;
}

interface BillingInfo {
  plan: "free" | "pro" | "enterprise";
  currentPeriod: { start: ISODateTime; end: ISODateTime };
  usage: {
    pipelineRuns: { used: number; limit: number };
    agentCalls: { used: number; limit: number };
    storageGB: { used: number; limit: number };
    seats: { used: number; limit: number };
  };
  invoices: Invoice[];
}

interface Invoice {
  id: UUID;
  amount: number;
  currency: string;
  status: "paid" | "pending" | "overdue";
  periodStart: ISODateTime;
  periodEnd: ISODateTime;
  pdfUrl: string;
}
```


## Key Functions with Formal Specifications

### API Client Layer

```typescript
// src/lib/api/client.ts

interface ApiClientConfig {
  baseUrl: string;
  getAccessToken: () => Promise<string | null>;
  onUnauthorized: () => void;
  onError?: (error: ApiError) => void;
}

class ApiClient {
  constructor(config: ApiClientConfig);

  /**
   * All responses from the backend are wrapped in the standardized envelope:
   *   { success: boolean, data: T | null, message: string, metadata?: Record<string, unknown> }
   *
   * The ApiClient automatically unwraps the envelope:
   *   - If success=true: returns envelope.data as T
   *   - If success=false: throws ApiError with envelope.message
   *   - For paginated endpoints: returns the full envelope (PaginatedResponse<T>)
   */

  /**
   * Preconditions:
   *   - endpoint is a valid relative URL path (versioned, e.g. "/sources")
   *   - params values are serializable
   * Postconditions:
   *   - Returns unwrapped data from ApiEnvelope<T>
   *   - On 401: calls onUnauthorized callback, throws ApiError
   *   - On 4xx/5xx: throws ApiError with code and message from envelope
   *   - Authorization header is set with Bearer token
   */
  get<T>(endpoint: string, params?: Record<string, string>): Promise<T>;

  /**
   * Preconditions:
   *   - endpoint is a valid relative URL path
   *   - body is JSON-serializable
   * Postconditions:
   *   - Returns unwrapped data from ApiEnvelope<T>
   *   - Request body is JSON-encoded
   *   - Content-Type header is application/json
   *   - For job submissions: returns with HTTP 202 Accepted
   */
  post<T>(endpoint: string, body?: unknown): Promise<T>;

  /**
   * Same contract as post, but uses PUT method
   */
  put<T>(endpoint: string, body?: unknown): Promise<T>;

  /**
   * Preconditions:
   *   - endpoint is a valid relative URL path
   * Postconditions:
   *   - Resource at endpoint is deleted
   *   - Returns void on success
   */
  delete(endpoint: string): Promise<void>;

  /**
   * Preconditions:
   *   - endpoint supports multipart/form-data
   *   - file is a valid File object
   * Postconditions:
   *   - File is uploaded with progress tracking
   *   - onProgress called with 0-100 percentage
   */
  upload<T>(endpoint: string, file: File, onProgress?: (pct: number) => void): Promise<T>;
}
```

### Service Layer Example (Data Service)

```typescript
// src/lib/api/services/data.service.ts

/**
 * Preconditions:
 *   - apiClient is initialized with valid config
 *   - User has authenticated session
 * Postconditions:
 *   - All methods return typed responses
 *   - Pagination params are forwarded correctly
 *   - Errors are ApiError instances
 */
interface DataService {
  // Sources
  listSources(params?: ListParams): Promise<PaginatedResponse<Source>>;
  getSource(id: UUID): Promise<Source>;
  createSource(data: CreateSourceInput): Promise<Source>;
  updateSource(id: UUID, data: UpdateSourceInput): Promise<Source>;
  deleteSource(id: UUID): Promise<void>;
  testConnection(config: Record<string, unknown>): Promise<{ success: boolean; error?: string }>;

  // Destinations
  listDestinations(params?: ListParams): Promise<PaginatedResponse<Destination>>;
  getDestination(id: UUID): Promise<Destination>;
  createDestination(data: CreateDestinationInput): Promise<Destination>;

  // Sync
  getSyncConfig(sourceId: UUID): Promise<SyncConfig>;
  updateSyncConfig(id: UUID, data: Partial<SyncConfig>): Promise<SyncConfig>;
  triggerSync(sourceId: UUID): Promise<{ runId: UUID }>;

  // Preview
  getDataPreview(sourceId: UUID, table: string): Promise<DataPreview>;

  // Marketplace
  listConnectors(): Promise<ConnectorMarketplaceItem[]>;
  getConnectorSchema(type: ConnectorType): Promise<Record<string, unknown>>;
}
```

### Serializer Service (Backend Requirement 31)

```typescript
// src/lib/api/services/serializer.service.ts

/**
 * ETL Configuration Serialization Engine — converts between visual pipeline
 * configs and executable code (SQL, Python, YAML) via the backend's
 * intermediate AST layer. Supports round-trip conversion.
 *
 * Backend endpoints:
 *   POST /api/v1/serializer/config-to-code
 *   POST /api/v1/serializer/code-to-config
 */
interface SerializerService {
  /**
   * Preconditions: stages array is non-empty, target_language is valid
   * Postconditions: Returns generated code string with metadata
   */
  configToCode(request: SerializationRequest): Promise<SerializationResponse>;

  /**
   * Preconditions: code is non-empty, language matches the code syntax
   * Postconditions: Returns reconstructed ETL stage config
   */
  codeToConfig(request: DeserializationRequest): Promise<DeserializationResponse>;
}
```

### Code Execution Service (Backend Requirement 32)

```typescript
// src/lib/api/services/executor.service.ts

/**
 * Interactive code execution engine — runs SQL/Python code in sandboxed
 * environments with real-time WebSocket streaming of logs and output.
 *
 * Backend endpoints:
 *   POST /api/v1/executor/run          → HTTP 202 + job_id
 *   WS   /api/v1/executor/stream       → Real-time log/output streaming
 *   POST /api/v1/executor/cancel/{id}  → Cancel running execution
 */
interface ExecutorService {
  /**
   * Preconditions: code is non-empty, context has valid source/engine refs
   * Postconditions: Returns job_id immediately (async execution)
   */
  runCode(request: CodeExecutionRequest): Promise<{ job_id: UUID; status: "queued" }>;

  /**
   * Preconditions: job_id references an existing execution
   * Postconditions: Returns current execution result (poll-based)
   */
  getResult(jobId: UUID): Promise<CodeExecutionResult>;

  /**
   * Preconditions: job_id references a running execution
   * Postconditions: Execution is cancelled via WorkflowManager
   */
  cancelExecution(jobId: UUID): Promise<void>;

  /**
   * Opens a WebSocket connection for real-time execution streaming.
   * Messages follow ExecutionStreamMessage format.
   */
  streamExecution(jobId: UUID): WebSocket;
}
```

### Health Service (Backend Requirement 27)

```typescript
// src/lib/api/services/health.service.ts

/**
 * Health check endpoints — used by the Operations dashboard to show
 * per-provider health status. These endpoints do NOT require authentication.
 *
 * Backend endpoints:
 *   GET /health/live   → 200 if Django process is running
 *   GET /health/ready  → 200 if all providers healthy, 503 if any unhealthy
 */
interface HealthService {
  /**
   * Preconditions: None (no auth required)
   * Postconditions: Returns true if backend process is alive
   */
  checkLiveness(): Promise<boolean>;

  /**
   * Preconditions: None (no auth required)
   * Postconditions: Returns per-provider health status in ApiEnvelope format
   */
  checkReadiness(): Promise<ApiEnvelope<ProviderHealth>>;
}
```

### Pipeline Service (Updated with Dry Run support)

```typescript
// src/lib/api/services/pipelines.service.ts

interface PipelinesService {
  listPipelines(params?: ListParams): Promise<PaginatedResponse<Pipeline>>;
  getPipeline(id: UUID): Promise<Pipeline>;
  createPipeline(data: Partial<Pipeline>): Promise<Pipeline>;
  updatePipeline(id: UUID, data: Partial<Pipeline>): Promise<Pipeline>;
  deletePipeline(id: UUID): Promise<void>;
  validatePipeline(id: UUID): Promise<PipelineValidation>;

  /**
   * Run a pipeline — supports dry_run mode (Backend Requirement 29).
   * When dry_run=true, executes against a sample subset and returns preview.
   * Dry run output is stored temporarily and auto-cleaned after 1 hour.
   */
  runPipeline(id: UUID, options?: DryRunConfig): Promise<{ run_id: UUID; status: "queued"; is_dry_run: boolean }>;

  /**
   * Get dry run preview results after a dry run completes.
   */
  getDryRunPreview(runId: UUID): Promise<DryRunPreview>;

  getPipelineRun(runId: UUID): Promise<PipelineRun>;
  listPipelineRuns(pipelineId: UUID, params?: ListParams): Promise<PaginatedResponse<PipelineRun>>;
  cancelPipelineRun(runId: UUID): Promise<void>;
}
```

### Zustand Store Pattern

```typescript
// src/lib/stores/data.store.ts

interface DataStoreState {
  // State
  sources: Source[];
  selectedSource: Source | null;
  destinations: Destination[];
  connectors: ConnectorMarketplaceItem[];
  loading: {
    sources: boolean;
    destinations: boolean;
    connectors: boolean;
  };
  error: string | null;
  pagination: PaginationState;
  filters: Record<string, string[]>;
  searchQuery: string;
}

interface DataStoreActions {
  /**
   * Preconditions: User is authenticated
   * Postconditions:
   *   - sources array is populated from API
   *   - loading.sources transitions: false → true → false
   *   - On error: error is set, sources unchanged
   *   - pagination is updated from response
   */
  fetchSources: (params?: ListParams) => Promise<void>;

  /**
   * Preconditions: id is a valid source UUID
   * Postconditions:
   *   - selectedSource is set to fetched source
   *   - On error: selectedSource is null, error is set
   */
  selectSource: (id: UUID) => Promise<void>;

  /**
   * Preconditions: data passes Zod validation
   * Postconditions:
   *   - New source is appended to sources array
   *   - Returns created source
   */
  createSource: (data: CreateSourceInput) => Promise<Source>;

  /**
   * Preconditions: id exists in sources array
   * Postconditions:
   *   - Source is removed from sources array
   *   - If selectedSource.id === id, selectedSource is set to null
   */
  deleteSource: (id: UUID) => Promise<void>;

  setSearchQuery: (query: string) => void;
  setFilters: (filters: Record<string, string[]>) => void;
  setPagination: (pagination: Partial<PaginationState>) => void;
  reset: () => void;
}

type DataStore = DataStoreState & DataStoreActions;
```

### Auth Store

```typescript
// src/lib/stores/auth.store.ts

interface AuthStoreState {
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  roles: Role[];
}

interface AuthStoreActions {
  /**
   * Preconditions: Keycloak client is initialized
   * Postconditions:
   *   - On success: user, tokens, roles are populated; isAuthenticated = true
   *   - On failure: all fields reset to defaults; isAuthenticated = false
   */
  initialize: () => Promise<void>;

  /**
   * Preconditions: None
   * Postconditions:
   *   - Redirects to Keycloak login page
   *   - Current URL stored for post-login redirect
   */
  login: (redirectUrl?: string) => void;

  /**
   * Preconditions: isAuthenticated = true
   * Postconditions:
   *   - Keycloak session terminated
   *   - All state reset to defaults
   *   - Redirects to login page
   */
  logout: () => Promise<void>;

  /**
   * Preconditions: refreshToken is valid and not expired
   * Postconditions:
   *   - accessToken is updated with new token
   *   - On failure: triggers logout
   */
  refreshSession: () => Promise<void>;

  /**
   * Preconditions: user is authenticated
   * Postconditions: returns true if user has the specified role
   */
  hasRole: (role: Role) => boolean;
}

type AuthStore = AuthStoreState & AuthStoreActions;
```

### Workspace Store

```typescript
// src/lib/stores/workspace.store.ts

interface WorkspaceStoreState {
  workspace: Workspace | null;
  isOnboarded: boolean;
  sidebarCollapsed: boolean;
  activeSection: SectionId;
}

interface WorkspaceStoreActions {
  /**
   * Preconditions: User is authenticated
   * Postconditions: workspace is populated from API
   */
  fetchWorkspace: () => Promise<void>;

  /**
   * Preconditions: User has admin role
   * Postconditions: workspace.settings is updated
   */
  updateSettings: (settings: Partial<WorkspaceSettings>) => Promise<void>;

  toggleSidebar: () => void;
  setActiveSection: (section: SectionId) => void;
  setOnboarded: (value: boolean) => void;
}

type WorkspaceStore = WorkspaceStoreState & WorkspaceStoreActions;
```

## Algorithmic Pseudocode

### Next.js Middleware — Auth Guard

```typescript
// src/middleware.ts

/**
 * ALGORITHM: Route Protection Middleware
 * INPUT: NextRequest
 * OUTPUT: NextResponse (continue or redirect)
 *
 * Preconditions:
 *   - Keycloak is configured and reachable
 *   - AUTH_COOKIE_NAME is defined in env
 * Postconditions:
 *   - Public routes always pass through
 *   - Protected routes require valid, non-expired JWT
 *   - Expired tokens trigger refresh attempt
 *   - Failed auth redirects to /login with return URL
 *   - User roles are injected into request headers
 */

const PUBLIC_ROUTES = ["/login", "/callback", "/_next", "/favicon.ico"];

function middleware(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl;

  // Step 1: Allow public routes
  if (PUBLIC_ROUTES.some(route => pathname.startsWith(route))) {
    return NextResponse.next();
  }

  // Step 2: Extract token from cookie
  const token = request.cookies.get("dataagentx_access_token")?.value;

  if (!token) {
    return redirectToLogin(request);
  }

  // Step 3: Decode and validate JWT (without full verification — gateway handles that)
  const payload = decodeJwtPayload(token);

  if (!payload || payload.exp * 1000 < Date.now()) {
    // Token expired — attempt refresh via API route
    return redirectToLogin(request);
  }

  // Step 4: Inject user context into headers for server components
  const response = NextResponse.next();
  response.headers.set("x-user-id", payload.sub);
  response.headers.set("x-user-roles", JSON.stringify(payload.realm_access?.roles ?? []));

  // Step 5: Role-based route protection
  if (pathname.startsWith("/admin") && !payload.realm_access?.roles?.includes("admin")) {
    return NextResponse.redirect(new URL("/overview/dashboard", request.url));
  }

  return response;
}
```

### Pipeline Builder — Graph Validation Algorithm

```typescript
/**
 * ALGORITHM: Validate Pipeline DAG
 * INPUT: PipelineGraph (nodes, edges)
 * OUTPUT: PipelineValidation
 *
 * Preconditions:
 *   - graph.nodes.length > 0
 *   - All edge source/target IDs reference existing nodes
 * Postconditions:
 *   - valid = true iff no errors found
 *   - Detects: cycles, disconnected nodes, missing configs, type mismatches
 * Loop Invariants:
 *   - visited set grows monotonically
 *   - recursionStack accurately tracks current DFS path
 */

function validatePipelineGraph(graph: PipelineGraph): PipelineValidation {
  const errors: ValidationError[] = [];
  const warnings: ValidationWarning[] = [];

  // Step 1: Build adjacency list
  const adjacency = new Map<string, string[]>();
  for (const node of graph.nodes) {
    adjacency.set(node.id, []);
  }
  for (const edge of graph.edges) {
    adjacency.get(edge.source)?.push(edge.target);
  }

  // Step 2: Detect cycles using DFS
  const visited = new Set<string>();
  const recursionStack = new Set<string>();

  function hasCycle(nodeId: string): boolean {
    visited.add(nodeId);
    recursionStack.add(nodeId);

    for (const neighbor of adjacency.get(nodeId) ?? []) {
      if (!visited.has(neighbor)) {
        if (hasCycle(neighbor)) return true;
      } else if (recursionStack.has(neighbor)) {
        return true;
      }
    }

    recursionStack.delete(nodeId);
    return false;
  }

  for (const node of graph.nodes) {
    if (!visited.has(node.id) && hasCycle(node.id)) {
      errors.push({ nodeId: node.id, message: "Cycle detected in pipeline graph", type: "cycle_detected" });
    }
  }

  // Step 3: Check for disconnected nodes (no incoming or outgoing edges)
  const hasIncoming = new Set(graph.edges.map(e => e.target));
  const hasOutgoing = new Set(graph.edges.map(e => e.source));

  for (const node of graph.nodes) {
    if (!hasIncoming.has(node.id) && !hasOutgoing.has(node.id) && graph.nodes.length > 1) {
      warnings.push({ nodeId: node.id, message: "Node is disconnected from pipeline", type: "best_practice" });
    }
  }

  // Step 4: Validate node configurations
  for (const node of graph.nodes) {
    if (!node.data.config || Object.keys(node.data.config).length === 0) {
      errors.push({ nodeId: node.id, message: `${node.type} node missing configuration`, type: "missing_config" });
    }
  }

  // Step 5: Ensure at least one source and one destination
  const hasSource = graph.nodes.some(n => n.type === "source");
  const hasDest = graph.nodes.some(n => n.type === "destination");

  if (!hasSource) errors.push({ nodeId: "", message: "Pipeline must have at least one source node", type: "missing_config" });
  if (!hasDest) errors.push({ nodeId: "", message: "Pipeline must have at least one destination node", type: "missing_config" });

  return { valid: errors.length === 0, errors, warnings };
}
```

### Rule Engine — Condition Evaluation

```typescript
/**
 * ALGORITHM: Evaluate Rule Conditions Against Data Row
 * INPUT: conditions: RuleCondition[], row: Record<string, unknown>
 * OUTPUT: boolean (whether all conditions match)
 *
 * Preconditions:
 *   - conditions array is non-empty
 *   - row contains the fields referenced by conditions
 * Postconditions:
 *   - Returns true iff all AND-grouped conditions match
 *   - OR-grouped conditions: at least one in group matches
 *   - Null field values handled gracefully per operator
 * Loop Invariants:
 *   - Evaluation is side-effect free on input data
 */

function evaluateConditions(conditions: RuleCondition[], row: Record<string, unknown>): boolean {
  // Group conditions by logical operator
  // Default is AND between conditions
  let result = true;

  for (const condition of conditions) {
    const fieldValue = row[condition.field];
    const matches = evaluateOperator(condition.operator, fieldValue, condition.value);

    if (condition.logicalOperator === "or") {
      result = result || matches;
    } else {
      result = result && matches;
    }
  }

  return result;
}

function evaluateOperator(operator: RuleCondition["operator"], fieldValue: unknown, conditionValue: unknown): boolean {
  switch (operator) {
    case "eq": return fieldValue === conditionValue;
    case "neq": return fieldValue !== conditionValue;
    case "gt": return Number(fieldValue) > Number(conditionValue);
    case "gte": return Number(fieldValue) >= Number(conditionValue);
    case "lt": return Number(fieldValue) < Number(conditionValue);
    case "lte": return Number(fieldValue) <= Number(conditionValue);
    case "in": return Array.isArray(conditionValue) && conditionValue.includes(fieldValue);
    case "not_in": return Array.isArray(conditionValue) && !conditionValue.includes(fieldValue);
    case "contains": return String(fieldValue).includes(String(conditionValue));
    case "regex": return new RegExp(String(conditionValue)).test(String(fieldValue));
    case "is_null": return fieldValue === null || fieldValue === undefined;
    case "is_not_null": return fieldValue !== null && fieldValue !== undefined;
    default: return false;
  }
}
```


## Zod Validation Schemas

```typescript
// src/lib/schemas/data.schemas.ts

import { z } from "zod";

export const createSourceSchema = z.object({
  name: z.string().min(1, "Name is required").max(100),
  connectorType: z.enum([
    "postgres", "mysql", "s3", "api", "mongodb", "gcs",
    "bigquery", "snowflake", "kafka", "rest_api", "file_upload",
  ]),
  config: z.record(z.unknown()).refine(
    (config) => Object.keys(config).length > 0,
    "Connection configuration is required"
  ),
});

export const syncConfigSchema = z.object({
  sourceId: z.string().uuid(),
  destinationId: z.string().uuid(),
  syncMode: z.enum(["full", "incremental", "cdc"]),
  schedule: z.object({
    expression: z.string().regex(/^[\d*,\-/\s]+$/, "Invalid cron expression"),
    timezone: z.string(),
    enabled: z.boolean(),
  }),
  streams: z.array(z.object({
    name: z.string(),
    selected: z.boolean(),
    syncMode: z.enum(["full", "incremental", "cdc"]),
    cursorField: z.string().optional(),
    primaryKey: z.array(z.string()).optional(),
  })).min(1, "Select at least one stream"),
});

// src/lib/schemas/pipelines.schemas.ts

export const pipelineSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(1000).optional(),
  schedule: z.object({
    expression: z.string(),
    timezone: z.string(),
    enabled: z.boolean(),
  }).optional(),
});

export const pipelineNodeSchema = z.object({
  type: z.enum(["source", "transform", "filter", "join", "aggregate", "destination", "branch", "custom_code"]),
  position: z.object({ x: z.number(), y: z.number() }),
  data: z.object({
    label: z.string().min(1),
    config: z.record(z.unknown()),
  }),
});

// src/lib/schemas/agents.schemas.ts

export const agentSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(1000).optional(),
  modelId: z.string().uuid(),
  config: z.object({
    temperature: z.number().min(0).max(2),
    maxTokens: z.number().int().min(1).max(128000),
    topP: z.number().min(0).max(1),
    systemPrompt: z.string().max(10000).optional(),
    responseFormat: z.enum(["text", "json", "structured"]).optional(),
  }),
});

export const promptSchema = z.object({
  name: z.string().min(1).max(200),
  template: z.string().min(1).max(50000),
  variables: z.array(z.object({
    name: z.string().min(1).regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/, "Invalid variable name"),
    type: z.enum(["string", "number", "boolean", "json"]),
    required: z.boolean(),
    defaultValue: z.unknown().optional(),
    description: z.string().max(500).optional(),
  })),
  tags: z.array(z.string()).optional(),
});

// src/lib/schemas/rules.schemas.ts

export const ruleSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(1000).optional(),
  type: z.enum(["validation", "transformation", "routing", "alerting", "policy"]),
  priority: z.number().int().min(0).max(1000),
  conditions: z.array(z.object({
    field: z.string().min(1),
    operator: z.enum(["eq", "neq", "gt", "gte", "lt", "lte", "in", "not_in", "contains", "regex", "is_null", "is_not_null"]),
    value: z.unknown(),
    logicalOperator: z.enum(["and", "or"]).optional(),
  })).min(1, "At least one condition is required"),
  actions: z.array(z.object({
    type: z.enum(["reject", "transform", "alert", "route", "log", "custom"]),
    config: z.record(z.unknown()),
  })).min(1, "At least one action is required"),
});

// src/lib/schemas/admin.schemas.ts

export const inviteMemberSchema = z.object({
  email: z.string().email("Invalid email address"),
  role: z.enum(["admin", "editor", "viewer", "operator"]),
});

export const workspaceSettingsSchema = z.object({
  name: z.string().min(1).max(100),
  defaultTimezone: z.string(),
  retentionDays: z.number().int().min(1).max(365),
});

export const secretSchema = z.object({
  name: z.string().min(1).max(100).regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/, "Name must be alphanumeric with underscores"),
  type: z.enum(["api_key", "connection_string", "certificate", "token"]),
  value: z.string().min(1, "Secret value is required"),
});
```

## Example Usage

### API Client Setup and Usage

```typescript
// src/lib/api/client.ts — initialization

import { useAuthStore } from "@/lib/stores/auth.store";

const apiClient = new ApiClient({
  baseUrl: process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1",
  getAccessToken: async () => useAuthStore.getState().accessToken,
  onUnauthorized: () => useAuthStore.getState().logout(),
});

// Usage in a service
const dataService: DataService = {
  listSources: (params) => apiClient.get("/sources", params),
  getSource: (id) => apiClient.get(`/sources/${id}`),
  createSource: (data) => apiClient.post("/sources", data),
  testConnection: (config) => apiClient.post("/sources/test-connection", config),
  // ...
};
```

### Zustand Store Usage in Components

```typescript
// See useUrlState hook section above for the full SourceExplorerPage example
// demonstrating URL state sync with Zustand stores, DataTable, and SearchFilter.
// All list pages follow this same pattern: useUrlState drives fetch params,
// and UI controls call setUrlState to update both state and URL.
```

### Form with React Hook Form + Zod

```typescript
"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { createSourceSchema } from "@/lib/schemas/data.schemas";
import { z } from "zod";

type CreateSourceForm = z.infer<typeof createSourceSchema>;

export function CreateSourceDialog() {
  const form = useForm<CreateSourceForm>({
    resolver: zodResolver(createSourceSchema),
    defaultValues: { name: "", connectorType: "postgres", config: {} },
  });

  const onSubmit = async (data: CreateSourceForm) => {
    const testResult = await dataService.testConnection(data.config);
    if (testResult.success) {
      await dataService.createSource(data);
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <FormField control={form.control} name="name" render={({ field }) => (
          <FormItem>
            <FormLabel>Source Name</FormLabel>
            <FormControl><Input {...field} /></FormControl>
            <FormMessage />
          </FormItem>
        )} />
        {/* Connector type select, dynamic config fields */}
        <Button type="submit" disabled={form.formState.isSubmitting}>
          Create Source
        </Button>
      </form>
    </Form>
  );
}
```

### WebSocket Real-time Updates

```typescript
// src/lib/hooks/use-websocket.ts

interface UseWebSocketOptions {
  url: string;
  onMessage: (data: unknown) => void;
  onError?: (error: Event) => void;
  enabled?: boolean;
}

function useWebSocket({ url, onMessage, onError, enabled = true }: UseWebSocketOptions) {
  useEffect(() => {
    if (!enabled) return;

    const ws = new WebSocket(url);
    ws.onmessage = (event) => onMessage(JSON.parse(event.data));
    ws.onerror = (event) => onError?.(event);

    return () => ws.close();
  }, [url, enabled]);
}

// Usage: Pipeline run monitoring
function PipelineConsole({ runId }: { runId: string }) {
  const updateNodeStatus = usePipelineStore((s) => s.updateNodeStatus);

  useWebSocket({
    url: `${WS_URL}/pipeline-runs/${runId}`,
    onMessage: (data) => {
      const update = data as NodeRunStatus & { nodeId: string };
      updateNodeStatus(update.nodeId, update);
    },
    enabled: !!runId,
  });

  // ... render pipeline graph with live status
}
```

## Correctness Properties

The following properties must hold across the application:

```typescript
// P1: Auth Invariant
// ∀ protectedRoute ∈ Routes: accessing protectedRoute requires isAuthenticated = true
// If !isAuthenticated → redirect to /login with returnUrl = protectedRoute

// P2: Token Freshness
// ∀ apiCall: accessToken.exp > Date.now() OR refreshSession() is called before request
// If refreshSession() fails → logout() is triggered

// P3: Role-Based Access
// ∀ page with requiredRole R: user.roles.includes(R) must be true
// Admin pages require "admin" role
// Editor pages require "admin" OR "editor" role

// P4: Store Consistency
// ∀ store S: after S.fetch() completes:
//   S.loading = false AND (S.data.length >= 0 OR S.error !== null)
// Loading and error states are mutually exclusive with success

// P5: Form Validation
// ∀ form F with schema Z: F.onSubmit() is only called when Z.parse(F.values) succeeds
// Invalid submissions show field-level error messages

// P6: Pipeline DAG Validity
// ∀ pipeline P: P can only be executed if validatePipelineGraph(P.graph).valid = true
// No cycles exist in the pipeline graph
// At least one source and one destination node exist

// P7: Pagination Consistency
// ∀ paginated list L: L.pagination.page * L.pagination.pageSize <= L.pagination.totalCount
// Changing page triggers new API call with correct offset

// P8: Optimistic Update Rollback
// ∀ optimistic update U: if API call fails, state reverts to pre-update value
// User sees error notification on rollback

// P9: WebSocket Reconnection
// ∀ WebSocket connection W: if W disconnects, reconnection is attempted with exponential backoff
// Max 5 reconnection attempts before showing error state

// P10: Sidebar Navigation State
// ∀ navigation event: activeSection matches the current route's section
// Sidebar highlights the correct section at all times

// P11: Data Contract Enforcement
// ∀ data object O with contract C: C.rules are evaluated on schema changes
// Violations are surfaced in the UI with severity indicators

// P12: Workspace Isolation
// ∀ API request R: R includes workspace context (header or path param)
// Users cannot access resources from other workspaces

// P13: Theme Consistency
// ∀ component C: C uses only CSS custom property tokens (--background, --foreground, etc.)
// No hardcoded color values; all colors resolve through theme tokens
// Theme preference persists across sessions via localStorage
// ThemeProvider wraps the entire component tree; class="dark" on <html> toggles all tokens

// P14: Deep Linking & URL State Synchronization
// ∀ page P with filterable/paginated/tabbed state:
//   URL query params are the single source of truth for UI state
// Invariants:
//   - Refresh: reloading the page restores exact same view (filters, page, tab, sort)
//   - Shareability: copying the URL and opening in another browser reproduces the same state
//   - Back/Forward: browser navigation correctly restores previous URL states
//   - Defaults: omitting a param falls back to a defined default (e.g. page=1, tab=first)
//   - Consistency: updating state via UI immediately reflects in URL; updating URL reflects in UI
//   - Serialization: all URL param values are string-serializable and Zod-validated on read

// P15: Accessibility
// ∀ interactive element E: E is reachable via keyboard Tab navigation
// ∀ modal/dialog D: focus is trapped inside D while open; Escape closes D
// ∀ form input I: I has an associated <label> via htmlFor/id; errors linked via aria-describedby
// ∀ image/icon: decorative → aria-hidden="true"; informative → descriptive alt text
// ∀ dynamic content update: announced via aria-live region
// ∀ color-only indicator: accompanied by text or icon alternative

// P16: Optimistic Update Integrity
// ∀ optimistic mutation M:
//   previousState is captured before M applies
//   If API call succeeds → state reconciled with server response
//   If API call fails → state reverts to previousState AND error toast shown
//   At no point is stale optimistic state persisted to localStorage

// P17: State Persistence
// ∀ persisted preference P: P survives page refresh via localStorage
// ∀ session-scoped state S: S survives in-page navigation but clears on tab close
// ∀ storage read: value is validated against Zod schema; invalid → fallback to default

// P18: Error Tracking
// ∀ unhandled exception E: E is captured by Sentry with user context and breadcrumbs
// ∀ API error (4xx/5xx): captured with endpoint, status code, and request context
// No PII beyond userId and email is sent to Sentry

// P19: API Response Envelope Handling
// ∀ API response R from the backend:
//   R conforms to ApiEnvelope<T> = { success: boolean, data: T | null, message: string, metadata?: ... }
//   If R.success = true → ApiClient returns R.data as T
//   If R.success = false → ApiClient throws ApiError with R.message
//   For paginated responses: R.metadata contains pagination, sort, and filter info
//   The frontend NEVER accesses raw response body — always goes through ApiClient unwrapping

// P20: API Versioning Consistency
// ∀ API request: baseUrl includes /api/v1/ prefix
// ∀ endpoint constant: does NOT include version prefix (version is in baseUrl)
// If backend introduces /api/v2/, a new ApiClient instance or version param is used

// P21: Dry Run Isolation
// ∀ dry run execution D:
//   D.output is stored under preview/{workspace_id}/{job_id}/ (not final destination)
//   D.output is auto-cleaned after TTL (default 1 hour)
//   D.job_type is suffixed with _dry_run in job listings
//   D uses the same code path as full runs but with LIMIT on input data

// P22: Code Execution Sandboxing (Frontend Perspective)
// ∀ code execution request E:
//   E returns job_id immediately (HTTP 202) — never blocks the UI
//   E.results are retrievable via polling OR WebSocket streaming
//   E respects per-user and per-workspace concurrency limits (server-enforced)
//   E.cancel is available for any running execution
```

## Error Handling

### Error Scenario 1: API Request Failure

**Condition**: Any API call returns 4xx or 5xx status
**Response**:
- 400 Bad Request: Display field-level validation errors from response body
- 401 Unauthorized: Attempt token refresh; if fails, redirect to login
- 403 Forbidden: Show "Access Denied" toast, do not redirect
- 404 Not Found: Show empty state or "Resource not found" page
- 429 Rate Limited: Show "Too many requests" toast with retry-after countdown
- 500+ Server Error: Show generic error toast with "Retry" action
**Recovery**: Zustand stores maintain last-known-good state; retry button re-fetches

### Error Scenario 2: WebSocket Disconnection

**Condition**: WebSocket connection drops during real-time monitoring (pipeline runs, agent monitoring)
**Response**: Show "Connection lost" banner at top of monitoring view; attempt reconnection with exponential backoff (1s, 2s, 4s, 8s, 16s)
**Recovery**: On reconnect, fetch latest state via REST API to sync missed updates; resume WebSocket stream

### Error Scenario 3: Form Submission Failure

**Condition**: Form data passes client-side Zod validation but server rejects
**Response**: Map server validation errors to form fields using `form.setError()`; show toast for non-field errors
**Recovery**: User corrects fields and resubmits; form retains all entered data

### Error Scenario 4: Keycloak Unavailable

**Condition**: Keycloak server is unreachable during login or token refresh
**Response**: Show "Authentication service unavailable" page with retry button; do not expose internal service details
**Recovery**: Retry with exponential backoff; if persistent, suggest user check network or contact admin

### Error Scenario 5: Pipeline Validation Failure

**Condition**: User attempts to run a pipeline with invalid graph
**Response**: Highlight invalid nodes with red borders; show error messages inline on each node; disable "Run" button
**Recovery**: User fixes node configurations; validation runs automatically on graph changes

### Error Scenario 6: File Upload Failure

**Condition**: File upload (RAG documents, data imports) fails mid-transfer
**Response**: Show upload progress bar in error state with file name; offer "Retry" button
**Recovery**: Retry uploads the same file; for large files, use chunked upload with resume capability

## Testing Strategy

### Unit Testing Approach

- Framework: Vitest + React Testing Library
- Coverage target: 80% for shared components, stores, and utility functions
- Key test areas:
  - Zustand stores: Test state transitions, action side effects, error handling
  - Zod schemas: Test valid/invalid inputs, edge cases, error messages
  - Utility functions: Test formatters, parsers, validators
  - Shared components: Test rendering, user interactions, accessibility

### Property-Based Testing Approach

- Library: fast-check
- Key properties to test:
  - Pipeline graph validation: Random graphs always produce valid/invalid classification
  - Rule condition evaluation: Operator semantics match specification for all input types
  - Pagination: Page calculations are consistent for any totalCount/pageSize combination
  - Zod schemas: Roundtrip serialization (parse → serialize → parse) preserves data
  - Search/filter: Filtering never produces results outside the filter criteria

### Integration Testing Approach

- Framework: Playwright for E2E tests
- Key flows to test:
  - Full auth flow: Login → Dashboard → Logout
  - Source creation: Marketplace → Configure → Test → Create
  - Pipeline builder: Create → Add nodes → Connect → Validate → Run
  - Agent builder: Create → Configure → Add tools → Test → Deploy
- API mocking: MSW (Mock Service Worker) for consistent test data

### Component Testing

- Storybook for visual component testing
- Chromatic for visual regression detection
- Accessibility testing with axe-core integration in Storybook

### Accessibility Testing

- `@axe-core/playwright` for automated a11y checks in E2E tests
- `jest-axe` / `vitest-axe` for component-level a11y assertions in unit tests
- Storybook a11y addon runs axe on every story
- CI pipeline fails on any WCAG 2.1 AA violation (critical/serious severity)
- Manual testing checklist: keyboard-only navigation, screen reader (NVDA/VoiceOver), zoom to 200%

## Performance Considerations

- **Code Splitting**: Next.js App Router automatically code-splits by route; each section loads independently
- **Data Fetching**: Use React Server Components for initial page data; client components for interactive state
- **Virtualization**: Use `@tanstack/react-virtual` for large lists (pipeline runs, audit logs, data previews)
- **Debounced Search**: All search inputs debounced at 300ms to reduce API calls
- **Image/Asset Optimization**: Next.js Image component for all images; SVG icons via lucide-react
- **Bundle Size**: Monitor with `@next/bundle-analyzer`; keep initial JS bundle under 200KB
- **Caching**: API responses cached in Zustand stores with TTL; stale-while-revalidate pattern for lists
- **URL State Sync**: `useUrlState` uses `useSearchParams` with shallow updates via `router.replace` — no full page re-renders on param changes; debounced at 150ms for rapid filter changes
- **WebSocket Efficiency**: Single WebSocket connection per monitoring page; multiplex events by type

## Security Considerations

- **Token Storage**: Access tokens stored in httpOnly cookies (not localStorage) to prevent XSS
- **CSRF Protection**: SameSite=Strict cookie attribute; Django CSRF token for mutations via `X-CSRFToken` header on all POST/PUT/DELETE requests
- **Input Sanitization**: All user inputs validated with Zod before submission; HTML content sanitized with DOMPurify before rendering via `dangerouslySetInnerHTML`
- **XSS Prevention**: React's default JSX escaping + DOMPurify for any raw HTML; CSP `script-src 'self'` blocks inline scripts; no `eval()` or `new Function()`
- **Role Enforcement**: Client-side role checks for UI visibility; server-side enforcement for all API calls
- **Secret Management**: Secrets never exposed in frontend; only secret references (IDs/names) displayed
- **CSP Headers**: Strict Content-Security-Policy configured in Next.js middleware — `default-src 'self'`, `script-src 'self'`, `style-src 'self' 'unsafe-inline'` (required by Tailwind), `connect-src` whitelisted to API gateway and Keycloak
- **Dependency Security**: Automated vulnerability scanning with `npm audit` in CI
- **API Rate Limiting**: Client-side request throttling to complement server-side rate limits
- **Secure Token Handling**: Tokens never stored in localStorage; httpOnly + Secure + SameSite=Strict cookies; refresh tokens rotated on each use

```typescript
// src/lib/utils/sanitize.ts

import DOMPurify from "dompurify";

/**
 * Preconditions: input is a string (may contain HTML)
 * Postconditions: returns string with all dangerous tags/attributes stripped
 * Allowed: basic formatting tags (b, i, em, strong, a, p, br, ul, ol, li, code, pre)
 * Stripped: script, iframe, object, embed, form, input, on* attributes
 */
function sanitizeHtml(dirty: string): string;

/**
 * Preconditions: input is any user-provided string
 * Postconditions: returns string safe for use in text content (all HTML escaped)
 */
function escapeHtml(input: string): string;
```

## Accessibility (A11y)

All components follow WAI-ARIA patterns. shadcn/ui (built on Radix UI) provides accessible primitives out of the box. The following standards apply across the entire platform:

### Keyboard Navigation

- All interactive elements are reachable via Tab key in logical DOM order
- Focus trapping in modals, dialogs, and drawers (Radix handles this)
- `Escape` closes any open overlay (dialog, popover, dropdown, command palette)
- Arrow keys navigate within composite widgets (tabs, menus, tree views, data tables)
- `Enter` / `Space` activate buttons and toggleable controls
- Skip-to-content link as first focusable element on every page
- Visible focus ring on all interactive elements (`:focus-visible` via Tailwind `ring` utilities)
- Pipeline builder: keyboard shortcuts for node operations (Delete, Ctrl+C/V, Ctrl+Z)

```typescript
// src/components/shared/skip-nav.tsx

interface SkipNavProps {
  contentId?: string; // Default: "main-content"
}

// Renders a visually hidden link that becomes visible on focus
// Clicking jumps focus to <main id="main-content">
// Mounted in root layout as first child inside <body>
```

### Screen Reader Support

- All images have descriptive `alt` text; decorative icons use `aria-hidden="true"`
- Form inputs linked to labels via `htmlFor` / `id`; error messages linked via `aria-describedby`
- Dynamic content updates announced via `aria-live="polite"` regions (toast notifications, loading states, real-time status changes)
- Data tables use proper `<table>`, `<thead>`, `<th scope="col">` semantics
- Status badges include `aria-label` with full status text (not just color)
- Pipeline builder nodes have `aria-label` describing node type and name
- Page titles set via Next.js `metadata` for each route — screen readers announce on navigation
- Loading states use `aria-busy="true"` on the container

### ARIA Labels & Roles

- Navigation landmarks: `<nav aria-label="Main navigation">`, `<main>`, `<aside aria-label="Sidebar">`
- Sidebar sections use `role="navigation"` with `aria-label` per section
- Tabs use `role="tablist"`, `role="tab"`, `role="tabpanel"` with `aria-selected` and `aria-controls`
- Alerts and toasts use `role="alert"` or `role="status"` depending on urgency
- Confirm dialogs use `role="alertdialog"` with `aria-describedby` pointing to the message
- Search inputs use `role="searchbox"` with `aria-label`
- Sortable table headers use `aria-sort="ascending" | "descending" | "none"`

### Contrast & Usability

- All theme tokens meet WCAG 2.1 AA contrast ratios (4.5:1 for normal text, 3:1 for large text)
- Both light and dark themes validated for contrast compliance
- Interactive elements have minimum 44×44px touch target (mobile)
- Error states use both color AND icon/text — never color alone
- Focus indicators have minimum 3:1 contrast against adjacent colors
- Reduced motion: `prefers-reduced-motion` media query disables animations (pulse, transitions)

```css
/* In globals.css */
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
```

## User Experience Features

### Toast Notifications

Uses `sonner` for toast notifications — lightweight, accessible, and stackable.

```typescript
// src/components/shared/toast-provider.tsx
// Mounted in root layout; all toasts rendered via this single instance

// Toast types:
// - success: Green check — "Source created successfully"
// - error: Red X — "Failed to connect to source" with optional "Retry" action
// - warning: Yellow triangle — "API rate limit approaching"
// - info: Blue info — "Pipeline run started"
// - loading: Spinner — "Testing connection..." (auto-dismissed on resolve)
// - promise: Wraps async operation — shows loading → success/error automatically

interface ToastAction {
  label: string;
  onClick: () => void;
}

// Usage pattern across the app:
// toast.success("Source created");
// toast.error("Connection failed", { action: { label: "Retry", onClick: retryFn } });
// toast.promise(createSource(data), { loading: "Creating...", success: "Created", error: "Failed" });
```

### Confirmation Dialogs

```typescript
// src/components/shared/confirm-dialog.tsx

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;           // Default: "Confirm"
  cancelLabel?: string;            // Default: "Cancel"
  variant?: "default" | "destructive"; // Destructive = red confirm button
  onConfirm: () => void | Promise<void>;
  loading?: boolean;
}

// Used for: delete source, cancel pipeline run, revoke secret, remove team member
// Uses role="alertdialog" with aria-describedby for screen readers
// Focus trapped inside dialog; Escape or Cancel closes without action
```

### Form Validation (Client + Server)

```typescript
// Client-side: Zod schemas validate on blur and on submit via React Hook Form
// Server-side: API returns 400 with field-level errors mapped back to form

/**
 * Pattern for handling server validation errors:
 *
 * 1. Client validates with Zod → blocks submit if invalid
 * 2. On submit, API call made
 * 3. If API returns 400 with { details: { fieldName: ["error msg"] } }:
 *    - Map each field error via form.setError(fieldName, { message })
 *    - Show toast for non-field errors (e.g. "Duplicate name")
 * 4. User corrects and resubmits — form retains all entered data
 */

// Helper to map API errors to form
function mapApiErrorsToForm<T extends FieldValues>(
  error: ApiError,
  form: UseFormReturn<T>
): void {
  if (error.details) {
    for (const [field, messages] of Object.entries(error.details)) {
      form.setError(field as Path<T>, { message: messages[0] });
    }
  }
}
```

### Optimistic UI Updates

```typescript
// Pattern used for: toggle source status, acknowledge alert, delete rule, update settings

/**
 * ALGORITHM: Optimistic Update with Rollback
 *
 * Preconditions:
 *   - Current state snapshot is captured before mutation
 * Postconditions:
 *   - On success: state reflects server response
 *   - On failure: state reverts to snapshot; error toast shown
 *
 * Steps:
 * 1. Capture previousState = store.getState()
 * 2. Apply optimistic update to store immediately
 * 3. Fire API request
 * 4. On success: optionally reconcile with server response
 * 5. On failure: store.setState(previousState); toast.error(message)
 */

// Example in Zustand store:
// deleteSource: async (id) => {
//   const prev = get().sources;
//   set({ sources: prev.filter(s => s.id !== id) }); // optimistic
//   try {
//     await dataService.deleteSource(id);
//   } catch (e) {
//     set({ sources: prev }); // rollback
//     toast.error("Failed to delete source");
//   }
// }
```

## State Persistence

### Storage Utilities

```typescript
// src/lib/utils/storage.ts

/**
 * SSR-safe localStorage/sessionStorage wrapper.
 * All reads/writes are no-ops during server-side rendering.
 * Values are JSON-serialized; Zod schema validates on read.
 */

interface StorageOptions<T> {
  key: string;
  storage?: "local" | "session";   // Default: "local"
  schema?: z.ZodType<T>;           // Optional Zod schema for validation on read
  defaultValue: T;
}

function getStorageItem<T>(options: StorageOptions<T>): T;
function setStorageItem<T>(key: string, value: T, storage?: "local" | "session"): void;
function removeStorageItem(key: string, storage?: "local" | "session"): void;
```

### Persisted Preferences

The following user preferences persist across sessions:

| Preference | Storage | Key | Scope |
|------------|---------|-----|-------|
| Theme (light/dark/system) | localStorage | `dataagentx-theme` | Global (handled by next-themes) |
| Sidebar collapsed state | localStorage | `dataagentx-sidebar-collapsed` | Global |
| Table page size | localStorage | `dataagentx-page-size` | Global |
| Source Explorer view mode | localStorage | `dataagentx-source-view` | Per-section |
| Pipeline builder zoom/pan | sessionStorage | `dataagentx-pipeline-viewport` | Per-session |
| Last visited section | localStorage | `dataagentx-last-section` | Global |
| Data table column visibility | localStorage | `dataagentx-columns-{tableId}` | Per-table |
| Filter presets | localStorage | `dataagentx-filters-{pageId}` | Per-page |

### Session Restoration

```typescript
// On app load (root layout):
// 1. ThemeProvider restores theme from localStorage (next-themes handles this)
// 2. AuthProvider checks httpOnly cookie for valid session
// 3. WorkspaceStore restores last workspace from localStorage
// 4. Sidebar restores collapsed state from localStorage
// 5. If user navigates to "/", redirect to last visited section (or /overview/dashboard)

// Zustand persist middleware used for stores that need persistence:
// import { persist } from "zustand/middleware";
// const useWorkspaceStore = create(persist(storeDefinition, {
//   name: "dataagentx-workspace",
//   partialize: (state) => ({ sidebarCollapsed: state.sidebarCollapsed, activeSection: state.activeSection }),
// }));
```

## Monitoring & Analytics

### Error Tracking — Sentry

```typescript
// sentry.client.config.ts

/**
 * Sentry browser SDK configuration:
 * - DSN: loaded from NEXT_PUBLIC_SENTRY_DSN env var
 * - Environment: from NEXT_PUBLIC_ENV (development / staging / production)
 * - Release: from NEXT_PUBLIC_APP_VERSION (git SHA or semver)
 * - Sample rate: 1.0 in production (capture all errors)
 * - Replay: Session replay at 10% sample rate for debugging UX issues
 * - Integrations: BrowserTracing (performance), Replay, HttpClient (failed fetch tracking)
 */

// Key behaviors:
// - Unhandled exceptions auto-captured
// - API errors (4xx/5xx) captured with request context (endpoint, status, user ID)
// - React Error Boundaries report to Sentry with component stack
// - User context attached: { id, email, role, workspaceId } (no PII beyond email)
// - Breadcrumbs: navigation, clicks, console logs, API calls
// - Source maps uploaded during CI build for readable stack traces
```

```typescript
// sentry.server.config.ts

/**
 * Sentry server SDK for Next.js server components and API routes:
 * - Captures server-side rendering errors
 * - Traces server component data fetching
 * - Middleware errors captured with route context
 */
```

### User Analytics

```typescript
// src/lib/analytics/tracker.ts

/**
 * Analytics abstraction layer — supports multiple providers.
 * Default: Google Analytics 4 (GA4) via gtag.js
 * Optional: Mixpanel for product analytics (feature usage, funnels)
 *
 * Privacy: respects Do Not Track header; no tracking in development
 * Consent: analytics only initialized after user accepts cookie consent
 */

interface AnalyticsTracker {
  /**
   * Track a page view. Called automatically on route change via Next.js router events.
   */
  pageView(path: string, title: string): void;

  /**
   * Track a user action event.
   * category: section name (e.g. "pipelines", "agents")
   * action: what happened (e.g. "pipeline_created", "agent_deployed")
   * label: optional detail (e.g. pipeline name)
   * value: optional numeric value (e.g. node count)
   */
  event(category: string, action: string, label?: string, value?: number): void;

  /**
   * Identify the user for analytics (called on login).
   * Only sends: userId, role, plan — no PII.
   */
  identify(userId: string, traits: { role: string; plan: string }): void;
}

// Key events tracked:
// - Onboarding: welcome_started, blueprint_selected, source_connected
// - Data: source_created, sync_configured, connector_deployed
// - Pipelines: pipeline_created, pipeline_run_started, pipeline_run_completed
// - Agents: agent_created, agent_deployed, agent_test_run
// - Reports: report_created, dashboard_shared, insight_pinned
// - Admin: user_invited, role_changed, secret_rotated
```

### Performance Monitoring

```typescript
// Integrated via Sentry Performance + Web Vitals

/**
 * Metrics collected:
 * - Core Web Vitals: LCP, FID, CLS, INP, TTFB (via next/web-vitals)
 * - Custom spans: API call duration, store hydration time, WebSocket latency
 * - Transaction tracing: full page load waterfall, navigation timing
 *
 * Alerting:
 * - Sentry alert if LCP > 2.5s or CLS > 0.1 for > 5% of sessions
 * - Sentry alert if API error rate > 5% in 5-minute window
 *
 * Dashboard:
 * - Sentry Performance dashboard for frontend team
 * - Web Vitals trends over time per route
 */

// next.config.ts integration:
// const { withSentryConfig } = require("@sentry/nextjs");
// module.exports = withSentryConfig(nextConfig, sentryWebpackPluginOptions);
```

## Dependencies

| Package | Purpose | Version Range |
|---------|---------|---------------|
| next | App framework (Turbopack stable) | ^16.0 |
| react / react-dom | UI library (React 19 with Compiler) | ^19.0 |
| typescript | Type safety | ^5.9 |
| tailwindcss | Utility CSS (Oxide engine, CSS-first config) | ^4.0 |
| @radix-ui/* | shadcn/ui primitives | latest |
| zustand | State management | ^5.0 |
| react-hook-form | Form handling | ^7.71 |
| @hookform/resolvers | Zod integration | ^3.0 |
| zod | Schema validation (Zod 4, 20x faster parsing) | ^4.0 |
| @tanstack/react-table | Data tables | ^8.21 |
| @tanstack/react-virtual | List virtualization | ^3.13 |
| reactflow | Pipeline visual builder | ^11.0 |
| @monaco-editor/react | Code editor | ^4.6 |
| recharts | Charts/visualizations | ^2.0 |
| lucide-react | Icons | ^0.544 |
| axios | HTTP client | ^1.7 |
| keycloak-js | Keycloak OIDC client | ^26.0 |
| date-fns | Date formatting | ^4.0 |
| class-variance-authority | Component variants | ^0.7 |
| clsx + tailwind-merge | Class merging | latest |
| next-themes | Theme provider (light/dark/system) | ^0.4 |
| sonner | Toast notifications | ^2.0 |
| dompurify | HTML sanitization (XSS prevention) | ^3.0 |
| @sentry/nextjs | Error tracking & performance monitoring | ^10.0 |
| zustand (persist middleware) | State persistence to localStorage | (included in zustand) |
| msw | API mocking (dev/test) | ^2.0 |
| playwright | E2E testing | ^1.58 |
| vitest | Unit testing | ^4.1 |
| fast-check | Property-based testing | ^4.6 |

## Docker Setup

### Development Dockerfile

```dockerfile
# .docker/Dockerfile.dev
FROM node:24-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

EXPOSE 3000

CMD ["npm", "run", "dev"]
```

### Production Dockerfile

```dockerfile
# .docker/Dockerfile
FROM node:24-alpine AS base

FROM base AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs
EXPOSE 3000
ENV PORT=3000

CMD ["node", "server.js"]
```

### Docker Compose

```yaml
# .docker/docker-compose.yml
version: "3.8"

services:
  dataagentx-frontend:
    build:
      context: ..
      dockerfile: .docker/Dockerfile.dev
    ports:
      - "3000:3000"
    volumes:
      - ..:/app
      - /app/node_modules
      - /app/.next
    environment:
      - NEXT_PUBLIC_API_URL=${API_GATEWAY_URL:-http://localhost:8000/api}
      - NEXT_PUBLIC_WS_URL=${WS_GATEWAY_URL:-ws://localhost:8000/ws}
      - NEXT_PUBLIC_KEYCLOAK_URL=${KEYCLOAK_URL:-http://localhost:8080}
      - NEXT_PUBLIC_KEYCLOAK_REALM=${KEYCLOAK_REALM:-dataagentx}
      - NEXT_PUBLIC_KEYCLOAK_CLIENT_ID=${KEYCLOAK_CLIENT_ID:-dataagentx-frontend}
    # Backend services (Django, Keycloak, PostgreSQL, etc.) run externally.
    # Configure URLs via .env file or environment variables.
```
