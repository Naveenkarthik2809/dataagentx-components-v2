# Design Document: Frontend POC (DataAgentX)

## Overview

This design covers the Frontend POC of DataAgentX — a proof-of-concept Next.js application that delivers all 65 pages across 10 platform sections with real Keycloak OIDC authentication and mock data services. The visual design faithfully reproduces the Stitch HTML prototypes using the "Brutalist Curator" design system.

The POC delivers:

- **Fully implemented**: Design system tokens (Alabaster + Obsidian), App Shell (SideNav + TopBar + AI Copilot Drawer), Keycloak OIDC auth flow, RBAC middleware, all 65 page routes, mock API client with ApiEnvelope, Zustand stores, shared UI components (Data_Table, MetricCard, StatusBadge, Code_Editor, etc.), form validation with Zod, URL state synchronization, theme switching, Docker containerization
- **Mock only (no real backend calls)**: All API data is served by the Mock_Data_Service with simulated latency, matching the ApiEnvelope contract so swapping to real APIs requires only changing the import path

The frontend connects to Keycloak running in the root `docker-compose.yml` for real authentication. All other data is mocked.

## Architecture

### High-Level System Architecture (POC)

```mermaid
graph TD
    Browser[Browser] -->|HTTPS :3000| FE[Next.js Frontend]

    FE -->|OIDC Auth Code Flow| KC[Keycloak Server :8080]
    FE -->|Mock API Client| MOCK[Mock_Data_Service]

    subgraph Next.js App
        MW[Middleware] -->|JWT decode| AUTH[Auth_Provider]
        AUTH -->|token exchange| KC
        LAYOUT[Root Layout] --> TP[ThemeProvider]
        TP --> AP[AuthProvider]
        AP --> TOAST[ToastProvider]
        TOAST --> SHELL[App_Shell]
        SHELL --> SIDENAV[SideNav]
        SHELL --> TOPBAR[TopBar]
        SHELL --> CONTENT[Page Content]
        SHELL --> COPILOT[AI_Copilot_Drawer]
    end

    subgraph Mock Layer
        MOCK -->|ApiEnvelope| STORES[Zustand Stores]
        STORES --> CONTENT
    end

    subgraph Docker Compose
        FE
        KC
        PG[(PostgreSQL)]
        DJ[Django API :8000]
    end

    KC -->|user store| PG
```

### Three-Column Layout Architecture

```mermaid
graph LR
    subgraph App Shell - Fixed Viewport
        SN[SideNav<br/>var:--sidenav-width] --- MC[Main Content<br/>fluid] --- CD[AI Copilot Drawer<br/>var:--copilot-width]
    end

    subgraph TopBar - Fixed Header
        TB[TopBar var:--topbar-height<br/>Workspace Name | Sub-Tabs | Search | Actions]
    end

    TB --> MC
```

### Provider Composition Order

```mermaid
graph TD
    ROOT[Root Layout] --> THEME[ThemeProvider<br/>next-themes, class strategy]
    THEME --> AUTH[AuthProvider<br/>Keycloak OIDC context]
    AUTH --> TOAST[ToastProvider<br/>Sonner notifications]
    TOAST --> CHILDREN[Page Children]
```

### Authentication Flow

```mermaid
sequenceDiagram
    participant B as Browser
    participant MW as Next.js Middleware
    participant AP as Auth_Provider
    participant KC as Keycloak Server
    participant P as Protected Page

    B->>MW: GET /data/sources
    MW->>MW: Check cookies for access_token
    alt No valid token
        MW-->>B: Redirect to /login?returnUrl=/data/sources
        B->>AP: GET /login
        AP->>KC: Redirect to Keycloak authorize endpoint
        KC-->>B: Keycloak login page
        B->>KC: Submit credentials
        KC-->>B: Redirect to /callback?code=AUTH_CODE
        B->>AP: GET /callback?code=AUTH_CODE
        AP->>KC: POST /token (exchange code for tokens)
        KC-->>AP: { access_token, refresh_token, id_token }
        AP->>AP: Set httpOnly cookies
        AP-->>B: Redirect to /data/sources
    end
    MW->>MW: Decode JWT, extract roles
    MW->>MW: Inject user context into headers
    MW->>P: Forward request with user context
    P-->>B: Render page
```

### Mock API Client Flow

```mermaid
sequenceDiagram
    participant C as Component
    participant S as Zustand Store
    participant M as Mock_API_Client
    participant D as Mock_Data_Service

    C->>S: store.fetchSources()
    S->>S: set loading=true
    S->>M: mockClient.get('/api/v1/data/sources', { page, pageSize })
    M->>M: Simulate delay (200-500ms)
    M->>D: Generate mock source data
    D-->>M: Mock data array (20+ records)
    M-->>S: ApiEnvelope { success: true, data: [...], meta: { totalCount, totalPages } }
    S->>S: set loading=false, data=[...], meta={...}
    S-->>C: Re-render with data
```

## Components and Interfaces

### Component 1: Design System Token Layer

**Purpose**: Single source of truth for all visual values. Defined once in CSS custom properties and Tailwind config, consumed everywhere via token references. No hardcoded values in component code.

**Stitch Reference**: Token values extracted from `frontend/designs/stitch/stitch/*/code.html` Tailwind configs and `nexloom_alabaster/DESIGN.md` + `nexloom_obsidian/DESIGN.md`.

```typescript
// tailwind.config.ts — Token definitions (values from Stitch HTML configs)
// All hex values live ONLY here. Components reference token names only.

const config = {
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        // Alabaster (light) tokens — overridden by .dark for Obsidian
        // Surface hierarchy
        "surface": "var(--color-surface)",
        "surface-container-low": "var(--color-surface-container-low)",
        "surface-container": "var(--color-surface-container)",
        "surface-container-high": "var(--color-surface-container-high)",
        "surface-container-highest": "var(--color-surface-container-highest)",
        "surface-container-lowest": "var(--color-surface-container-lowest)",
        "surface-dim": "var(--color-surface-dim)",
        "surface-bright": "var(--color-surface-bright)",
        "surface-variant": "var(--color-surface-variant)",
        "surface-tint": "var(--color-surface-tint)",
        // Primary
        "primary": "var(--color-primary)",
        "primary-container": "var(--color-primary-container)",
        "on-primary": "var(--color-on-primary)",
        "on-primary-container": "var(--color-on-primary-container)",
        // On-surface
        "on-surface": "var(--color-on-surface)",
        "on-surface-variant": "var(--color-on-surface-variant)",
        "on-background": "var(--color-on-background)",
        // Outline
        "outline": "var(--color-outline)",
        "outline-variant": "var(--color-outline-variant)",
        // Error
        "error": "var(--color-error)",
        "error-container": "var(--color-error-container)",
        "on-error": "var(--color-on-error)",
        "on-error-container": "var(--color-on-error-container)",
        // Secondary
        "secondary": "var(--color-secondary)",
        "secondary-container": "var(--color-secondary-container)",
        // Tertiary
        "tertiary": "var(--color-tertiary)",
        "tertiary-container": "var(--color-tertiary-container)",
        // Inverse
        "inverse-surface": "var(--color-inverse-surface)",
        "inverse-on-surface": "var(--color-inverse-on-surface)",
        "inverse-primary": "var(--color-inverse-primary)",
      },
      fontFamily: {
        headline: ["var(--font-headline)"],
        body: ["var(--font-body)"],
        label: ["var(--font-label)"],
        mono: ["var(--font-mono)"],
      },
      borderRadius: {
        DEFAULT: "0px",
        sm: "0px",
        md: "0px",
        lg: "0px",
        xl: "0px",
        full: "9999px",
      },
      boxShadow: {
        brutalist: "var(--shadow-brutalist)",
        "brutalist-left": "var(--shadow-brutalist-left)",
        ambient: "var(--shadow-ambient)",
        "brutalist-error": "var(--shadow-error)",
      },
      spacing: {
        sidenav: "var(--sidenav-width)",
        "sidenav-collapsed": "var(--sidenav-collapsed-width)",
        topbar: "var(--topbar-height)",
        copilot: "var(--copilot-width)",
      },
    },
  },
};
```

```css
/* globals.css — CSS Custom Properties (Alabaster + Obsidian) */

:root {
  /* Layout tokens */
  --sidenav-width: 16rem;        /* 256px */
  --sidenav-collapsed-width: 4rem; /* 64px */
  --topbar-height: 4rem;          /* 64px */
  --copilot-width: 20rem;         /* 320px */
  --content-padding: 3rem;        /* 48px */

  /* Alabaster color tokens (from Stitch tailwind.config) */
  --color-surface: #F8F9FA;
  --color-surface-container-low: #F3F4F5;
  --color-surface-container: #EDEEEF;
  --color-surface-container-high: #E7E8E9;
  --color-surface-container-highest: #E1E3E4;
  --color-surface-container-lowest: #FFFFFF;
  --color-surface-dim: #D9DADB;
  --color-surface-bright: #F8F9FA;
  --color-surface-variant: #E1E3E4;
  --color-surface-tint: #254CE4;
  --color-primary: #0038D1;
  --color-primary-container: #2F54EB;
  --color-on-primary: #FFFFFF;
  --color-on-primary-container: #DEE1FF;
  --color-on-surface: #191C1D;
  --color-on-surface-variant: #444655;
  --color-on-background: #191C1D;
  --color-outline: #747687;
  --color-outline-variant: #C4C5D8;
  --color-error: #BA1A1A;
  --color-error-container: #FFDAD6;
  --color-on-error: #FFFFFF;
  --color-on-error-container: #93000A;
  --color-secondary: #4D5A9B;
  --color-secondary-container: #ABB7FF;
  --color-tertiary: #8B2D00;
  --color-tertiary-container: #B33D00;
  --color-inverse-surface: #2E3132;
  --color-inverse-on-surface: #F0F1F2;
  --color-inverse-primary: #B9C3FF;

  /* Shadow tokens — Alabaster */
  --shadow-brutalist: 8px 8px 0px 0px rgba(196, 197, 216, 0.4);
  --shadow-brutalist-left: -8px 0px 0px 0px rgba(196, 197, 216, 0.2);
  --shadow-ambient: none;
  --shadow-error: 8px 8px 0px 0px #FFDAD6;

  /* Glassmorphism tokens — Alabaster */
  --glass-bg-opacity: 0.8;
  --glass-blur: 20px;

  /* Font tokens */
  --font-headline: 'Space Grotesk', sans-serif;
  --font-body: 'Manrope', sans-serif;
  --font-label: 'Manrope', sans-serif;
  --font-mono: 'JetBrains Mono', monospace;

  /* Typography scale tokens */
  --text-display-lg: 3.5rem;
  --text-headline-lg: 2.5rem;
  --text-headline-md: 1.75rem;
  --text-title-md: 1.125rem;
  --text-body-lg: 1.125rem;
  --text-body-md: 1rem;
  --text-label-md: 0.75rem;
  --text-label-sm: 0.625rem;
}

.dark {
  /* Obsidian color token overrides */
  --color-surface: #131316;
  --color-surface-container-low: #1B1B1E;
  --color-surface-container: #1F1F22;
  --color-surface-container-high: #2A2A2D;
  --color-surface-container-highest: #353538;
  --color-surface-container-lowest: #0E0E11;
  --color-surface-dim: #131316;
  --color-surface-bright: #39393C;
  --color-surface-variant: #444655;
  --color-on-surface: #E4E1E6;
  --color-on-background: #E4E1E6;
  --color-primary: #C0C1FF;
  --color-primary-container: #4848FB;
  --color-outline-variant: #444655;

  /* Shadow tokens — Obsidian */
  --shadow-brutalist: 0px 0px 40px 0px rgba(228, 225, 230, 0.04);
  --shadow-brutalist-left: -4px 0px 20px 0px rgba(228, 225, 230, 0.04);
  --shadow-ambient: 0px 0px 40px 0px rgba(228, 225, 230, 0.04);
  --shadow-error: 0px 0px 20px 0px rgba(186, 26, 26, 0.3);

  /* Glassmorphism tokens — Obsidian */
  --glass-bg-opacity: 0.6;
}
```

### Component 2: Auth_Provider (Keycloak OIDC)

**Purpose**: Manages the full Keycloak OIDC lifecycle — login redirect, callback token exchange, token storage in httpOnly cookies, silent refresh, logout, and user context exposure.

```typescript
// lib/auth/types.ts
export interface UserContext {
  userId: string;
  email: string;
  name: string;
  roles: string[];          // from realm_access.roles
  permissions: string[];    // from resource_access.{clientId}.roles — e.g., ["data.sources:view", "data.*:edit"]
  workspaceId: string;
}

export interface AuthState {
  user: UserContext | null;
  isAuthenticated: boolean;
  isLoading: boolean;
}
```

The `permissions` array is extracted from the Keycloak JWT `resource_access.{clientId}.roles` claim. It contains strings in `{resource}:{action}` format. The frontend never maps roles to permissions — it only reads the permissions array directly.

```typescript
export const keycloakConfig = {
  serverUrl: process.env.NEXT_PUBLIC_KEYCLOAK_URL!,
  realm: process.env.NEXT_PUBLIC_KEYCLOAK_REALM!,
  clientId: process.env.NEXT_PUBLIC_KEYCLOAK_CLIENT_ID!,
};

// lib/auth/auth-provider.tsx
// React context provider wrapping the app.
// - On mount: checks for existing session via cookie
// - Exposes: user, isAuthenticated, isLoading, login(), logout(), hasRole()
// - Token refresh: intercepts 401s, attempts refresh_token exchange
// - Logout: calls Keycloak end_session_endpoint, clears cookies, redirects to /login

export function AuthProvider({ children }: { children: React.ReactNode }) {
  // Implementation uses server actions for token exchange (httpOnly cookies)
  // Client-side context exposes user info decoded from ID token
}

export function useAuth(): AuthState & {
  login: (returnUrl?: string) => void;
  logout: () => void;
  hasRole: (role: string) => boolean;
  hasPermission: (resource: string, action: string) => boolean;
};
```

### Component 2b: Dynamic RBAC Permission System (Keycloak-Driven)

**Purpose**: Reads permissions directly from the Keycloak JWT claims. No hardcoded permission matrix on the frontend — Keycloak is the single source of truth. The frontend provides utility functions, a hook, and a gate component that consume whatever permissions the JWT contains.

**Permission Convention in Keycloak**: Permissions are configured as client roles in Keycloak following the format `{resource}:{action}`. For example: `data.sources:view`, `pipelines.builder:edit`, `admin.users:delete`. Wildcard permissions like `data.*:view` or `*:*` (superadmin) are also supported.

```typescript
// lib/auth/types.ts
export interface UserContext {
  userId: string;
  email: string;
  name: string;
  roles: string[];          // from realm_access.roles
  permissions: string[];    // from resource_access.{clientId}.roles — e.g., ["data.sources:view", "data.*:edit"]
  workspaceId: string;
}

export type Action = "view" | "create" | "edit" | "delete" | "execute" | "export";
export type Resource = string; // "{section}.{page}" e.g., "data.sources", "admin.users"

// lib/rbac/check-permission.ts
// Pure function — no hardcoded matrix. Reads from the permissions array in UserContext.

/**
 * Check if a user's permission set grants a specific action on a resource.
 *
 * Supports:
 *   - Exact match: "data.sources:view" matches resource="data.sources", action="view"
 *   - Section wildcard: "data.*:view" matches any resource starting with "data."
 *   - Superadmin wildcard: "*:*" matches everything
 *
 * Deny-by-default: returns false if no matching permission is found.
 */
export function checkPermission(
  permissions: string[],
  resource: Resource,
  action: Action
): boolean {
  const target = `${resource}:${action}`;
  const [section] = resource.split(".");
  const sectionWildcard = `${section}.*:${action}`;
  const superadmin = "*:*";

  return permissions.some(
    (p) => p === target || p === sectionWildcard || p === superadmin
  );
}

/**
 * Check if a user has "view" permission on ANY page within a section.
 * Used by SideNav to decide whether to show/hide an entire section.
 */
export function hasSectionAccess(
  permissions: string[],
  section: string
): boolean {
  const sectionPrefix = `${section}.`;
  const sectionWildcard = `${section}.*:view`;
  return permissions.some(
    (p) =>
      p === "*:*" ||
      p === sectionWildcard ||
      (p.startsWith(sectionPrefix) && p.endsWith(":view"))
  );
}

/**
 * Resolve a URL pathname to a resource identifier.
 * /data/sources → "data.sources"
 * /admin/users → "admin.users"
 * /pipelines/builder → "pipelines.builder"
 */
export function getResourceFromPath(pathname: string): Resource | null {
  const segments = pathname.split("/").filter(Boolean);
  if (segments.length === 0) return null;
  if (segments.length === 1) return `${segments[0]}.*`;
  return `${segments[0]}.${segments[1]}`;
}

// lib/auth/auth-provider.tsx — permission extraction from JWT
// Inside the AuthProvider, after decoding the JWT:

function extractUserContext(idToken: JwtPayload, accessToken: JwtPayload): UserContext {
  const clientId = process.env.NEXT_PUBLIC_KEYCLOAK_CLIENT_ID!;
  return {
    userId: accessToken.sub ?? "",
    email: idToken.email ?? "",
    name: idToken.name ?? "",
    roles: accessToken.realm_access?.roles ?? [],
    permissions: accessToken.resource_access?.[clientId]?.roles ?? [],
    workspaceId: accessToken.workspace_id ?? "",
  };
}

// Auth context exposes:
export function useAuth(): AuthState & {
  login: (returnUrl?: string) => void;
  logout: () => void;
  hasRole: (role: string) => boolean;
  hasPermission: (resource: string, action: Action) => boolean;
} {
  const ctx = useContext(AuthContext);
  return {
    ...ctx,
    hasRole: (role) => ctx.user?.roles.includes(role) ?? false,
    hasPermission: (resource, action) =>
      ctx.user ? checkPermission(ctx.user.permissions, resource, action) : false,
  };
}

// hooks/use-permission.ts
export function usePermission(resource: string, action: Action): boolean {
  const { hasPermission } = useAuth();
  return hasPermission(resource, action);
}

// components/ui/permission-gate.tsx
interface PermissionGateProps {
  resource: string;
  action: Action;
  children: React.ReactNode;
  fallback?: React.ReactNode;  // Optional: render disabled state instead of hiding
}

export function PermissionGate({ resource, action, children, fallback }: PermissionGateProps) {
  const allowed = usePermission(resource, action);
  if (allowed) return <>{children}</>;
  return fallback ? <>{fallback}</> : null;
}

// Usage examples:
//
// Hide a nav section entirely:
//   <PermissionGate resource="admin.*" action="view">
//     <NavItem label="Admin" ... />
//   </PermissionGate>
//
// Disable a delete button with tooltip:
//   <PermissionGate
//     resource="data.sources"
//     action="delete"
//     fallback={<Button disabled title="Insufficient permissions">Delete</Button>}
//   >
//     <Button onClick={handleDelete}>Delete</Button>
//   </PermissionGate>
//
// Conditional logic in a component:
//   const canEdit = usePermission("pipelines.builder", "edit");
//   const canExecute = usePermission("pipelines.executor", "execute");
```

**Mock JWT for POC Testing**: The Mock_Data_Service generates JWT payloads with different permission sets to test RBAC behavior:

```typescript
// lib/mock/mock-jwt-profiles.ts
// These simulate what Keycloak would return for different user types.
// In production, these come from Keycloak — NOT from frontend code.

export const mockProfiles = {
  superadmin: {
    realm_access: { roles: ["admin"] },
    resource_access: {
      "dataagentx-frontend": {
        roles: ["*:*"],  // superadmin wildcard
      },
    },
  },
  editor: {
    realm_access: { roles: ["editor"] },
    resource_access: {
      "dataagentx-frontend": {
        roles: [
          "overview.*:view", "overview.*:edit",
          "data.*:view", "data.*:create", "data.*:edit", "data.*:export",
          "models.*:view", "models.*:create", "models.*:edit",
          "pipelines.*:view", "pipelines.*:create", "pipelines.*:edit", "pipelines.*:execute",
          "agents.*:view", "agents.*:create", "agents.*:edit",
          "ai-models.*:view",
          "reports.*:view", "reports.*:create", "reports.*:edit", "reports.*:export",
          "rules.*:view", "rules.*:create", "rules.*:edit",
          "operations.*:view",
        ],
      },
    },
  },
  viewer: {
    realm_access: { roles: ["viewer"] },
    resource_access: {
      "dataagentx-frontend": {
        roles: [
          "overview.*:view", "data.*:view", "models.*:view",
          "pipelines.*:view", "agents.*:view", "ai-models.*:view",
          "reports.*:view", "reports.*:export",
          "rules.*:view", "operations.*:view",
        ],
      },
    },
  },
};
```

### Component 3: Next.js Middleware (Auth + RBAC)

**Purpose**: Intercepts all route requests. Validates session cookies, decodes JWT for role extraction, enforces granular RBAC on all section routes (not just /admin), and redirects unauthenticated or unauthorized users.

```typescript
// middleware.ts
import { NextRequest, NextResponse } from "next/server";
import { getResourceFromPath, checkPermission } from "@/lib/rbac/check-permission";

const PUBLIC_PATHS = ["/login", "/callback", "/_next", "/favicon.ico"];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Allow public routes
  if (PUBLIC_PATHS.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  // Check for access token cookie
  const token = request.cookies.get("access_token")?.value;
  if (!token) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("returnUrl", pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Decode JWT — extract roles and permissions from Keycloak claims
  const payload = decodeJwtPayload(token);
  const roles: string[] = payload?.realm_access?.roles ?? [];
  const clientId = process.env.NEXT_PUBLIC_KEYCLOAK_CLIENT_ID!;
  const permissions: string[] = payload?.resource_access?.[clientId]?.roles ?? [];

  // Granular RBAC: resolve resource from path, check "view" permission from JWT
  const resource = getResourceFromPath(pathname);
  if (resource) {
    const hasViewPermission = checkPermission(permissions, resource, "view");
    if (!hasViewPermission) {
      return NextResponse.redirect(new URL("/overview/dashboard", request.url));
    }
  }

  // Inject user context into request headers for server components
  const response = NextResponse.next();
  response.headers.set("x-user-id", payload?.sub ?? "");
  response.headers.set("x-user-roles", roles.join(","));
  response.headers.set("x-user-permissions", permissions.join(","));
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
```

### Component 4: Mock_API_Client

**Purpose**: Drop-in replacement for the real API client. Returns data in the same `ApiEnvelope` format with simulated latency. Shares the same TypeScript interface so swapping requires only changing the import.

```typescript
// lib/api/types.ts
export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  message: string;
  meta?: PaginationMeta;
}

export interface PaginationMeta {
  totalCount: number;
  totalPages: number;
  currentPage: number;
  pageSize: number;
}

export interface ApiClient {
  get<T>(url: string, params?: Record<string, unknown>): Promise<ApiEnvelope<T>>;
  post<T>(url: string, body: unknown): Promise<ApiEnvelope<T>>;
  put<T>(url: string, body: unknown): Promise<ApiEnvelope<T>>;
  delete<T>(url: string): Promise<ApiEnvelope<T>>;
}

// lib/api/mock-client.ts
export class MockApiClient implements ApiClient {
  private baseUrl = "/api/v1/";
  private minDelay = 200;
  private maxDelay = 500;

  async get<T>(url: string, params?: Record<string, unknown>): Promise<ApiEnvelope<T>> {
    await this.simulateLatency();
    const data = MockDataService.resolve(url, params);
    return { success: true, data: data as T, message: "Success", meta: data.meta };
  }

  async post<T>(url: string, body: unknown): Promise<ApiEnvelope<T>> {
    await this.simulateLatency();
    // Simulate validation errors for specific payloads
    if (this.shouldSimulateError(body)) {
      return { success: false, data: null as T, message: "Validation failed" };
    }
    return { success: true, data: body as T, message: "Created" };
  }

  // put, delete follow same pattern...

  private async simulateLatency(): Promise<void> {
    const delay = Math.random() * (this.maxDelay - this.minDelay) + this.minDelay;
    await new Promise((r) => setTimeout(r, delay));
  }
}
```

### Component 5: Zustand Stores

**Purpose**: Client-side state management. One global store for auth/workspace context, one store per platform section. Each store follows the same pattern: `{ data, loading, error, selectedItem, fetch, create, update, delete, reset }`.

```typescript
// stores/types.ts
export interface BaseStoreState<T> {
  data: T[];
  loading: boolean;
  error: string | null;
  selectedItem: T | null;
  meta: PaginationMeta | null;
}

export interface BaseStoreActions<T> {
  fetch: (params?: Record<string, unknown>) => Promise<void>;
  create: (item: Partial<T>) => Promise<void>;
  update: (id: string, item: Partial<T>) => Promise<void>;
  remove: (id: string) => Promise<void>;
  setSelected: (item: T | null) => void;
  reset: () => void;
}

// stores/data-sources-store.ts
import { create } from "zustand";
import { mockClient } from "@/lib/api/mock-client";

interface DataSourcesStore extends BaseStoreState<Source>, BaseStoreActions<Source> {}

const initialState: BaseStoreState<Source> = {
  data: [],
  loading: false,
  error: null,
  selectedItem: null,
  meta: null,
};

export const useDataSourcesStore = create<DataSourcesStore>((set, get) => ({
  ...initialState,

  fetch: async (params) => {
    set({ loading: true, error: null });
    try {
      const response = await mockClient.get<Source[]>("/data/sources", params);
      set({ data: response.data, meta: response.meta ?? null, loading: false });
    } catch (e) {
      set({ error: (e as Error).message, loading: false });
    }
  },

  remove: async (id) => {
    const { data, selectedItem } = get();
    set({
      data: data.filter((item) => item.id !== id),
      selectedItem: selectedItem?.id === id ? null : selectedItem,
    });
  },

  reset: () => set(initialState),
  // create, update, setSelected follow same pattern...
}));

// Same pattern for: useDestinationsStore, useModelsStore, usePipelinesStore,
// useAgentsStore, useAiModelsStore, useReportsStore, useRulesStore,
// useOperationsStore, useAdminStore
```

### Component 6: App Shell (SideNav + TopBar + AI Copilot Drawer)

**Purpose**: The root layout component providing the three-column fixed layout. All authenticated pages render inside this shell.

**Stitch Reference**: Layout structure from `01_overview/nexloom_alabaster_data_ai_platform/code.html` and `02_data/source_explorer_desktop/code.html`.

```typescript
// components/layout/app-shell.tsx
// Three-column fixed layout:
//   <aside> SideNav — fixed left, width: var(--sidenav-width)
//   <main>  Content — fluid center, pl-sidenav pr-copilot pt-topbar
//   <aside> AI Copilot Drawer — fixed right, width: var(--copilot-width)
//   <header> TopBar — fixed top, height: var(--topbar-height)

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="overflow-hidden h-screen">
      <SideNav />
      <TopBar />
      <main className="fixed left-[var(--sidenav-width)] right-[var(--copilot-width)] top-[var(--topbar-height)] bottom-0 bg-surface overflow-y-auto">
        <SkipNav />
        {children}
      </main>
      <AICopilotDrawer />
    </div>
  );
}

// components/layout/side-nav.tsx
// Fixed left sidebar with:
//   - DataAgentX brand (font-headline, headline-md scale)
//   - 10 section nav items with Material Symbols icons
//   - Active state: bg-surface-dim text-primary border-l-[4px] border-primary
//   - "System" divider label (font-label, label-sm, uppercase)
//   - User profile card at bottom (square avatar, bg-primary text-on-primary)
//   - Collapsible: persists to localStorage

// components/layout/top-bar.tsx
// Fixed header with glassmorphism:
//   - bg-surface-container-lowest/[var(--glass-bg-opacity)] backdrop-blur-[var(--glass-blur)]
//   - Workspace name (font-headline bold)
//   - Section sub-tabs (active: text-primary border-b-2 border-primary)
//   - Search input (Stitch bottom-border pattern)
//   - Action icons: notifications, help, user avatar

// components/layout/ai-copilot-drawer.tsx
// Fixed right panel:
//   - shadow-brutalist-left
//   - "AI Copilot" header with auto_awesome icon
//   - Suggested queries section
//   - Historical context section
//   - Chat input at bottom
//   - Tab nav: Copilot | History | Settings
```

#### Navigation Configuration

```typescript
// lib/navigation.ts
import type { MaterialSymbol } from "./icons";

export interface NavItem {
  label: string;
  icon: MaterialSymbol;
  href: string;
  section: string;
  resource: string;           // RBAC resource identifier (e.g., "data.*")
  children?: NavSubItem[];
}

export interface NavSubItem {
  label: string;
  href: string;
  resource: string;           // RBAC resource identifier (e.g., "data.sources")
}

export const navigationItems: NavItem[] = [
  {
    label: "Overview", icon: "dashboard", href: "/overview/dashboard",
    section: "overview", resource: "overview.*",
    children: [
      { label: "Welcome", href: "/overview/welcome", resource: "overview.welcome" },
      { label: "Dashboard", href: "/overview/dashboard", resource: "overview.dashboard" },
      { label: "Workspace Setup", href: "/overview/workspace-setup", resource: "overview.workspace-setup" },
      { label: "Connect Source", href: "/overview/connect-source", resource: "overview.connect-source" },
    ],
  },
  {
    label: "Data", icon: "database", href: "/data/sources",
    section: "data", resource: "data.*",
    children: [
      { label: "Sources", href: "/data/sources", resource: "data.sources" },
      { label: "Destinations", href: "/data/destinations", resource: "data.destinations" },
      { label: "Marketplace", href: "/data/marketplace", resource: "data.marketplace" },
      { label: "Preview", href: "/data/preview", resource: "data.preview" },
      { label: "Sync", href: "/data/sync", resource: "data.sync" },
      { label: "Export", href: "/data/export", resource: "data.export" },
    ],
  },
  {
    label: "Models", icon: "account_tree", href: "/models/objects",
    section: "models", resource: "models.*",
    children: [
      { label: "Objects", href: "/models/objects", resource: "models.objects" },
      { label: "Relationships", href: "/models/relationships", resource: "models.relationships" },
      { label: "Schema", href: "/models/schema", resource: "models.schema" },
      { label: "Contracts", href: "/models/contracts", resource: "models.contracts" },
      { label: "Semantic", href: "/models/semantic", resource: "models.semantic" },
      { label: "Lineage", href: "/models/lineage", resource: "models.lineage" },
    ],
  },
  {
    label: "Pipelines", icon: "hub", href: "/pipelines/dashboard",
    section: "pipelines", resource: "pipelines.*",
    children: [
      { label: "Dashboard", href: "/pipelines/dashboard", resource: "pipelines.dashboard" },
      { label: "Builder", href: "/pipelines/builder", resource: "pipelines.builder" },
      { label: "Code", href: "/pipelines/code", resource: "pipelines.code" },
      { label: "Serializer", href: "/pipelines/serializer", resource: "pipelines.serializer" },
      { label: "Executor", href: "/pipelines/executor", resource: "pipelines.executor" },
      { label: "Auto-Generate", href: "/pipelines/auto-generate", resource: "pipelines.auto-generate" },
      { label: "Validation", href: "/pipelines/validation", resource: "pipelines.validation" },
      { label: "Scheduling", href: "/pipelines/scheduling", resource: "pipelines.scheduling" },
      { label: "Console", href: "/pipelines/console", resource: "pipelines.console" },
      { label: "Runs", href: "/pipelines/runs", resource: "pipelines.runs" },
    ],
  },
  {
    label: "Agents", icon: "smart_toy", href: "/agents/library",
    section: "agents", resource: "agents.*",
    children: [
      { label: "Library", href: "/agents/library", resource: "agents.library" },
      { label: "Builder", href: "/agents/builder", resource: "agents.builder" },
      { label: "Prompts", href: "/agents/prompts", resource: "agents.prompts" },
      { label: "Prompt Designer", href: "/agents/prompt-designer", resource: "agents.prompt-designer" },
      { label: "RAG", href: "/agents/rag", resource: "agents.rag" },
      { label: "Tools", href: "/agents/tools", resource: "agents.tools" },
      { label: "Monitoring", href: "/agents/monitoring", resource: "agents.monitoring" },
    ],
  },
  {
    label: "AI Models", icon: "psychology", href: "/ai-models/registry",
    section: "ai-models", resource: "ai-models.*",
    children: [
      { label: "Registry", href: "/ai-models/registry", resource: "ai-models.registry" },
      { label: "Evaluation", href: "/ai-models/evaluation", resource: "ai-models.evaluation" },
      { label: "Runtime", href: "/ai-models/runtime", resource: "ai-models.runtime" },
    ],
  },
  {
    label: "Reports", icon: "assessment", href: "/reports/explorer",
    section: "reports", resource: "reports.*",
    children: [
      { label: "Explorer", href: "/reports/explorer", resource: "reports.explorer" },
      { label: "Builder", href: "/reports/builder", resource: "reports.builder" },
      { label: "Dashboards", href: "/reports/dashboards", resource: "reports.dashboards" },
      { label: "Scheduled", href: "/reports/scheduled", resource: "reports.scheduled" },
      { label: "Insights", href: "/reports/insights", resource: "reports.insights" },
    ],
  },
  {
    label: "Rules", icon: "rule", href: "/rules/library",
    section: "rules", resource: "rules.*",
    children: [
      { label: "Library", href: "/rules/library", resource: "rules.library" },
      { label: "Builder", href: "/rules/builder", resource: "rules.builder" },
      { label: "Attachments", href: "/rules/attachments", resource: "rules.attachments" },
      { label: "Monitoring", href: "/rules/monitoring", resource: "rules.monitoring" },
      { label: "Policies", href: "/rules/policies", resource: "rules.policies" },
      { label: "Governance", href: "/rules/governance", resource: "rules.governance" },
      { label: "Simulation", href: "/rules/simulation", resource: "rules.simulation" },
    ],
  },
  // System section divider
  {
    label: "Operations", icon: "settings_applications", href: "/operations/dashboard",
    section: "operations", resource: "operations.*",
    children: [
      { label: "Dashboard", href: "/operations/dashboard", resource: "operations.dashboard" },
      { label: "Agent Runs", href: "/operations/agent-runs", resource: "operations.agent-runs" },
      { label: "Alerts", href: "/operations/alerts", resource: "operations.alerts" },
      { label: "Performance", href: "/operations/performance", resource: "operations.performance" },
      { label: "Usage", href: "/operations/usage", resource: "operations.usage" },
    ],
  },
  {
    label: "Admin", icon: "admin_panel_settings", href: "/admin/users",
    section: "admin", resource: "admin.*",
    children: [
      { label: "Users", href: "/admin/users", resource: "admin.users" },
      { label: "Workspaces", href: "/admin/workspaces", resource: "admin.workspaces" },
      { label: "Audit", href: "/admin/audit", resource: "admin.audit" },
      { label: "Security", href: "/admin/security", resource: "admin.security" },
      { label: "Billing", href: "/admin/billing", resource: "admin.billing" },
    ],
  },
];
```

### Component 7: Shared UI Components

**Purpose**: Reusable components styled to the Brutalist design system. All use token references, never hardcoded values.

```typescript
// components/ui/data-table.tsx
// Wraps TanStack Table with Stitch styling:
//   - Section header: font-headline, headline-md, uppercase, border-l primary
//   - Row bg: surface-container-lowest
//   - Semantic markup: <thead>, <th scope="col">
//   - Pagination controls: current page, total pages, total count,
//     page size selector (10/20/50/100), first/prev/next/last buttons
//   - Pagination state synced with URL_State_Hook (page, pageSize in URL)
//   - Passes page/pageSize to store fetch → Mock_API_Client → returns correct slice + meta
//   - Sorting, filtering, row selection, row actions
//   - Loading: skeleton pulse blocks in surface-container-low
//   - Empty state: centered icon + uppercase label
//   - Filter change resets to page 1

// components/ui/pagination.tsx
// Reusable pagination controls shared by Data_Table and card grid pages:
//   - Shows: "Page X of Y" | "Total: N records"
//   - Page size selector: dropdown with 10, 20, 50, 100 options
//   - Navigation: |< < > >| buttons (first, prev, next, last)
//   - Disabled states for first/last page boundaries
//   - Syncs with URL_State_Hook for deep linking
//   - Persists selected page size to localStorage via Storage_Utility

// components/ui/metric-card.tsx
// Stitch MetricCard pattern:
//   - bg-surface-container-lowest, shadow-brutalist
//   - Value: font-headline, title-md scale
//   - Label: font-label, label-sm, uppercase, text-on-surface-variant
//   - Trend: up/down/neutral icon + color
//   - Optional sparkline

// components/ui/status-badge.tsx
// Stitch StatusBadge pattern:
//   - bg-surface-container-high, font-label, label-sm, uppercase
//   - Healthy: check_circle (filled) + tertiary color
//   - Syncing: sync (spinning) + primary color
//   - Failed: error (filled) + error color
//   - Running: animated pulse dot

// components/ui/code-editor.tsx
// Monaco editor wrapper:
//   - Font: var(--font-mono)
//   - Background: surface-container-lowest
//   - Gutter: surface-container
//   - Languages: Python, SQL, JSON, YAML, JavaScript
//   - Options: read-only, minimap, line numbers

// components/ui/search-filter.tsx
// Stitch input pattern:
//   - Bottom-border-only (2px) using outline token
//   - bg-surface-container-low
//   - Focus: border transitions to primary
//   - Debounced text input (300ms)
//   - Select, multi-select, date-range filters

// components/ui/confirm-dialog.tsx
// Accessible confirmation dialog:
//   - Glassmorphism overlay (--glass-bg-opacity, --glass-blur)
//   - role="alertdialog", aria-describedby
//   - Focus trap, Escape to close
//   - Primary + Secondary button pattern

// components/ui/icon.tsx
// Material Symbols Outlined wrapper:
//   - <span className="material-symbols-outlined" aria-hidden={decorative}>
//   - Supports filled variant via font-variation-settings

// components/ui/skip-nav.tsx
// Accessibility skip link:
//   - First focusable element on every page
//   - Visually hidden until focused
//   - Jumps to #main-content
```

### Component 8: URL_State_Hook

**Purpose**: Synchronizes component state with URL query parameters for deep linking, bookmarking, and browser navigation.

```typescript
// hooks/use-url-state.ts
import { useSearchParams, useRouter } from "next/navigation";
import { z } from "zod";

export function useUrlState<T extends z.ZodObject<any>>(schema: T) {
  // Reads current URL params
  // Validates against Zod schema
  // Falls back to schema defaults for missing/invalid params
  // Returns [state, setState] where setState:
  //   - Updates URL via router.replace (no history entry)
  //   - Debounced at 150ms to prevent URL thrashing
  // Responds to popstate (back/forward) events
}

// Usage example:
const filterSchema = z.object({
  page: z.coerce.number().default(1),
  pageSize: z.coerce.number().default(20),
  search: z.string().default(""),
  status: z.string().default("all"),
  sort: z.string().default("name"),
  order: z.enum(["asc", "desc"]).default("asc"),
});

const [filters, setFilters] = useUrlState(filterSchema);
```

### Component 9: Theme_Provider

**Purpose**: Wraps next-themes to provide Alabaster/Obsidian theme switching with localStorage persistence.

```typescript
// components/providers/theme-provider.tsx
import { ThemeProvider as NextThemesProvider } from "next-themes";

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      storageKey="dataagentx-theme"
      themes={["light", "dark"]}
      // light = Alabaster, dark = Obsidian
      // CSS custom properties switch via .dark class
    >
      {children}
    </NextThemesProvider>
  );
}
```

### Component 10: Form Validation Schemas

**Purpose**: Zod schemas for all form inputs. Used with React Hook Form for client-side validation and server error mapping.

```typescript
// lib/schemas/source.ts
import { z } from "zod";

export const createSourceSchema = z.object({
  name: z.string().min(1, "Name is required").max(100, "Max 100 characters"),
  connectorType: z.string().min(1, "Connector type is required"),
  config: z.record(z.unknown()).refine((v) => Object.keys(v).length > 0, "Config is required"),
});

// lib/schemas/pipeline.ts
export const pipelineSchema = z.object({
  name: z.string().min(1, "Name is required").max(200, "Max 200 characters"),
  description: z.string().max(1000, "Max 1000 characters").optional(),
});

// lib/schemas/agent.ts
export const agentSchema = z.object({
  name: z.string().min(1, "Name is required"),
  modelId: z.string().uuid("Must be a valid UUID"),
  temperature: z.number().min(0).max(2),
  maxTokens: z.number().int().min(1).max(128000),
  topP: z.number().min(0).max(1),
});

// lib/schemas/rule.ts
export const ruleSchema = z.object({
  name: z.string().min(1, "Name is required"),
  type: z.enum(["validation", "transformation", "routing", "alerting"]),
  priority: z.number().int().min(0).max(1000),
  conditions: z.array(z.object({
    field: z.string(),
    operator: z.string(),
    value: z.unknown(),
  })).min(1, "At least one condition required"),
  actions: z.array(z.object({
    type: z.string(),
    config: z.record(z.unknown()),
  })).min(1, "At least one action required"),
});
```

### Component 11: Storage_Utility

**Purpose**: SSR-safe localStorage/sessionStorage wrapper with Zod validation on read.

```typescript
// lib/storage.ts
import { z } from "zod";

export function getStorageItem<T>(
  key: string,
  schema: z.ZodType<T>,
  defaultValue: T,
  storage: "local" | "session" = "local"
): T {
  if (typeof window === "undefined") return defaultValue; // SSR-safe
  try {
    const raw = (storage === "local" ? localStorage : sessionStorage).getItem(key);
    if (raw === null) return defaultValue;
    const parsed = JSON.parse(raw);
    const result = schema.safeParse(parsed);
    return result.success ? result.data : defaultValue;
  } catch {
    return defaultValue;
  }
}

export function setStorageItem(
  key: string,
  value: unknown,
  storage: "local" | "session" = "local"
): void {
  if (typeof window === "undefined") return; // SSR-safe
  try {
    const target = storage === "local" ? localStorage : sessionStorage;
    target.setItem(key, JSON.stringify(value));
  } catch {
    // Silently fail (quota exceeded, etc.)
  }
}
```

### Component 12: Mock_Data_Service

**Purpose**: Generates realistic mock data for all 24 domain types. Returns data wrapped in ApiEnvelope format with pagination support.

```typescript
// lib/mock/data-service.ts
// Generates 20+ records per domain type with:
//   - UUIDs for IDs
//   - ISO 8601 timestamps
//   - Valid enum values for status fields
//   - Human-readable names (Warehouse_Main, Prod_Replica, etc.)
//   - Metric values for dashboard cards
//   - Chart data arrays for sparklines/charts
//   - Pipeline graph data (nodes + edges)
//   - AI copilot suggested queries

export class MockDataService {
  static resolve(url: string, params?: Record<string, unknown>): unknown {
    // Route-based resolution matching /api/v1/* patterns
    // Returns paginated data with correct meta when page/pageSize provided
  }

  static sources(): Source[] { /* 20+ mock sources */ }
  static destinations(): Destination[] { /* 20+ mock destinations */ }
  static connectors(): Connector[] { /* 20+ mock connectors */ }
  static dataObjects(): DataObject[] { /* 20+ mock objects */ }
  static relationships(): Relationship[] { /* 20+ mock relationships */ }
  static pipelines(): Pipeline[] { /* 20+ mock pipelines */ }
  static pipelineRuns(): PipelineRun[] { /* 20+ mock runs */ }
  static pipelineGraph(): { nodes: PipelineNode[]; edges: PipelineEdge[] } { /* graph data */ }
  static agents(): Agent[] { /* 20+ mock agents */ }
  static prompts(): Prompt[] { /* 20+ mock prompts */ }
  static tools(): Tool[] { /* 20+ mock tools */ }
  static aiModels(): AiModel[] { /* 20+ mock models */ }
  static reports(): Report[] { /* 20+ mock reports */ }
  static dashboards(): Dashboard[] { /* 20+ mock dashboards */ }
  static rules(): Rule[] { /* 20+ mock rules */ }
  static policies(): Policy[] { /* 20+ mock policies */ }
  static alerts(): Alert[] { /* 20+ mock alerts */ }
  static users(): User[] { /* 20+ mock users */ }
  static workspaces(): Workspace[] { /* 20+ mock workspaces */ }
  static auditLogs(): AuditLog[] { /* 20+ mock audit entries */ }
  static billingRecords(): BillingRecord[] { /* mock billing data */ }
  static metrics(): Record<string, MetricValue> { /* dashboard metrics */ }
  static chartData(): Record<string, number[]> { /* sparkline/chart arrays */ }
  static copilotSuggestions(): CopilotSuggestion[] { /* AI copilot queries */ }
}
```

## Project Structure

```
frontend/
├── app/
│   ├── layout.tsx                    # Root layout: provider composition
│   ├── (auth)/
│   │   ├── login/page.tsx            # Keycloak login redirect
│   │   └── callback/page.tsx         # OIDC callback handler
│   ├── (authenticated)/
│   │   ├── layout.tsx                # App Shell wrapper
│   │   ├── overview/
│   │   │   ├── welcome/page.tsx
│   │   │   ├── dashboard/page.tsx
│   │   │   ├── workspace-setup/page.tsx
│   │   │   └── connect-source/page.tsx
│   │   ├── data/
│   │   │   ├── sources/
│   │   │   │   ├── page.tsx
│   │   │   │   └── [id]/page.tsx
│   │   │   ├── destinations/page.tsx
│   │   │   ├── marketplace/page.tsx
│   │   │   ├── preview/page.tsx
│   │   │   ├── sync/page.tsx
│   │   │   └── export/page.tsx
│   │   ├── models/
│   │   │   ├── objects/
│   │   │   │   ├── page.tsx
│   │   │   │   └── builder/page.tsx
│   │   │   ├── relationships/page.tsx
│   │   │   ├── schema/page.tsx
│   │   │   ├── contracts/page.tsx
│   │   │   ├── semantic/page.tsx
│   │   │   └── lineage/page.tsx
│   │   ├── pipelines/
│   │   │   ├── dashboard/page.tsx
│   │   │   ├── builder/page.tsx
│   │   │   ├── code/page.tsx
│   │   │   ├── serializer/page.tsx
│   │   │   ├── executor/page.tsx
│   │   │   ├── auto-generate/page.tsx
│   │   │   ├── validation/page.tsx
│   │   │   ├── scheduling/page.tsx
│   │   │   ├── console/page.tsx
│   │   │   └── runs/page.tsx
│   │   ├── agents/
│   │   │   ├── library/page.tsx
│   │   │   ├── builder/page.tsx
│   │   │   ├── prompts/page.tsx
│   │   │   ├── prompt-designer/page.tsx
│   │   │   ├── rag/page.tsx
│   │   │   ├── tools/page.tsx
│   │   │   └── monitoring/page.tsx
│   │   ├── ai-models/
│   │   │   ├── registry/page.tsx
│   │   │   ├── evaluation/page.tsx
│   │   │   └── runtime/
│   │   │       ├── page.tsx
│   │   │       └── register/page.tsx
│   │   ├── reports/
│   │   │   ├── explorer/page.tsx
│   │   │   ├── builder/page.tsx
│   │   │   ├── dashboards/page.tsx
│   │   │   ├── scheduled/page.tsx
│   │   │   └── insights/page.tsx
│   │   ├── rules/
│   │   │   ├── library/page.tsx
│   │   │   ├── builder/page.tsx
│   │   │   ├── attachments/page.tsx
│   │   │   ├── monitoring/page.tsx
│   │   │   ├── policies/page.tsx
│   │   │   ├── governance/page.tsx
│   │   │   └── simulation/page.tsx
│   │   ├── operations/
│   │   │   ├── dashboard/page.tsx
│   │   │   ├── agent-runs/page.tsx
│   │   │   ├── alerts/page.tsx
│   │   │   ├── performance/page.tsx
│   │   │   └── usage/page.tsx
│   │   └── admin/
│   │       ├── users/page.tsx
│   │       ├── workspaces/page.tsx
│   │       ├── audit/page.tsx
│   │       ├── security/page.tsx
│   │       └── billing/page.tsx
│   └── globals.css                   # CSS custom properties (tokens)
├── components/
│   ├── layout/
│   │   ├── app-shell.tsx
│   │   ├── side-nav.tsx
│   │   ├── top-bar.tsx
│   │   ├── ai-copilot-drawer.tsx
│   │   └── breadcrumb-nav.tsx
│   ├── providers/
│   │   ├── theme-provider.tsx
│   │   ├── auth-provider.tsx
│   │   └── toast-provider.tsx
│   └── ui/
│       ├── data-table.tsx
│       ├── pagination.tsx
│       ├── metric-card.tsx
│       ├── status-badge.tsx
│       ├── code-editor.tsx
│       ├── search-filter.tsx
│       ├── confirm-dialog.tsx
│       ├── icon.tsx
│       ├── skip-nav.tsx
│       ├── loading-skeleton.tsx
│       ├── permission-gate.tsx
│       └── fab.tsx
├── hooks/
│   ├── use-url-state.ts
│   └── use-permission.ts
├── lib/
│   ├── api/
│   │   ├── types.ts                  # ApiEnvelope, ApiClient interface
│   │   └── mock-client.ts            # MockApiClient implementation
│   ├── auth/
│   │   ├── types.ts                  # UserContext, AuthState
│   │   └── keycloak-config.ts        # Keycloak env config
│   ├── mock/
│   │   ├── data-service.ts           # MockDataService
│   │   └── generators/               # Per-domain mock generators
│   │       ├── sources.ts
│   │       ├── pipelines.ts
│   │       ├── agents.ts
│   │       └── ...                   # One per domain type
│   ├── navigation.ts                 # Nav items config with resource IDs
│   ├── rbac/
│   │   └── check-permission.ts       # checkPermission + hasSectionAccess + getResourceFromPath (no matrix)
│   ├── schemas/                      # Zod validation schemas
│   │   ├── source.ts
│   │   ├── pipeline.ts
│   │   ├── agent.ts
│   │   └── rule.ts
│   └── storage.ts                    # SSR-safe storage utility
├── stores/
│   ├── types.ts                      # BaseStoreState, BaseStoreActions
│   ├── auth-store.ts                 # Global auth/workspace store
│   ├── data-sources-store.ts
│   ├── models-store.ts
│   ├── pipelines-store.ts
│   ├── agents-store.ts
│   ├── ai-models-store.ts
│   ├── reports-store.ts
│   ├── rules-store.ts
│   ├── operations-store.ts
│   └── admin-store.ts
├── middleware.ts                      # Auth + RBAC middleware
├── tailwind.config.ts                # Token-based Tailwind config
├── next.config.ts
├── tsconfig.json
├── package.json
├── Dockerfile
├── .env.local                        # Local dev env vars
└── .env.example                      # Template for env vars
```

## Docker Configuration

### Frontend Dockerfile

```dockerfile
# frontend/Dockerfile
FROM node:20-slim AS base

WORKDIR /app

# Install dependencies
COPY package.json package-lock.json* ./
RUN npm ci

# Copy source
COPY . .

EXPOSE 3000

# Development mode — source mounted as volume
CMD ["npm", "run", "dev", "--", "--hostname", "0.0.0.0"]
```

### Docker Compose Service (extends root docker-compose)

```yaml
# Updated frontend service in root docker-compose.yml
frontend:
  build:
    context: ./frontend
  ports:
    - "3000:3000"
  environment:
    NEXT_PUBLIC_KEYCLOAK_URL: http://keycloak:8080
    NEXT_PUBLIC_KEYCLOAK_REALM: dataagentx
    NEXT_PUBLIC_KEYCLOAK_CLIENT_ID: dataagentx-frontend
    NEXT_PUBLIC_APP_URL: http://localhost:3000
  volumes:
    - ./frontend:/app
    - /app/node_modules
    - /app/.next
  depends_on:
    django:
      condition: service_healthy
  networks:
    - dataagentx-network
```

### Environment Variables

```bash
# frontend/.env.local
NEXT_PUBLIC_KEYCLOAK_URL=http://localhost:8080
NEXT_PUBLIC_KEYCLOAK_REALM=dataagentx
NEXT_PUBLIC_KEYCLOAK_CLIENT_ID=dataagentx-frontend
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

## Key Functions with Formal Specifications

### Function 1: MockApiClient.get()

```typescript
async get<T>(url: string, params?: Record<string, unknown>): Promise<ApiEnvelope<T>>
```

**Preconditions:**
- `url` is a non-empty string matching a known mock route pattern
- `params` is an optional object; if present, may contain `page` (number) and `pageSize` (number)

**Postconditions:**
- Returns after a random delay between 200ms and 500ms
- Returns `ApiEnvelope` with `success: true` and `data` containing the mock data for the matched route
- If `params` contains `page` and `pageSize`, `meta` contains correct `totalCount`, `totalPages`, `currentPage`, `pageSize`
- If `url` does not match any known route, returns `ApiEnvelope` with `success: false` and `message: "Not found"`

### Function 2: useUrlState()

```typescript
function useUrlState<T>(schema: z.ZodObject<T>): [z.infer<T>, (updates: Partial<z.infer<T>>) => void]
```

**Preconditions:**
- `schema` is a valid Zod object schema where every field has a `.default()` value

**Postconditions:**
- On initial render: reads URL search params, validates each against schema, falls back to defaults for missing/invalid values
- `setState(updates)`: merges updates into current state, updates URL via `router.replace` (no history entry), debounced at 150ms
- On `popstate` event (back/forward): re-reads URL params and updates state accordingly
- Never throws — invalid URL params silently fall back to defaults

### Function 3: Zustand Store fetch()

```typescript
fetch: (params?: Record<string, unknown>) => Promise<void>
```

**Preconditions:**
- Store is initialized (created via `create()`)

**Postconditions:**
- Immediately sets `loading: true`, `error: null`
- On success: sets `loading: false`, `data` to response data array, `meta` to response pagination meta
- On failure: sets `loading: false`, `error` to error message string, `data` remains unchanged
- Never throws — errors are captured in `error` state field

### Function 4: middleware()

```typescript
function middleware(request: NextRequest): NextResponse
```

**Preconditions:**
- `request` is a valid Next.js request object

**Postconditions:**
- If path matches PUBLIC_PATHS: returns `NextResponse.next()` without auth check
- If no `access_token` cookie: redirects to `/login?returnUrl={originalPath}`
- If `access_token` present: resolves resource from path via `getResourceFromPath()`, reads permissions from JWT `resource_access.{clientId}.roles`, checks for `{resource}:view` (or wildcard) — if denied, redirects to `/overview/dashboard`
- If `access_token` present and authorized: sets `x-user-id`, `x-user-roles`, and `x-user-permissions` headers, returns `NextResponse.next()`

## Correctness Properties

### Property 1: Token-only styling

*For any* component file in `components/` or `app/`, no hardcoded hex color values, pixel dimensions, or raw font-size values shall appear. All visual values shall reference CSS custom properties or Tailwind theme tokens defined in `globals.css` and `tailwind.config.ts`.

**Validates: Requirements 1.14**

### Property 2: Theme token switching

*For any* CSS custom property defined in `:root`, toggling the `.dark` class on `<html>` shall cause the property to resolve to its Obsidian override value. Removing `.dark` shall restore the Alabaster value.

**Validates: Requirements 7.4, 7.5**

### Property 3: ApiEnvelope format consistency

*For any* call to `MockApiClient.get()`, `post()`, `put()`, or `delete()`, the returned object shall contain exactly the keys `success` (boolean), `data` (typed payload or null), `message` (string), and optionally `meta` (PaginationMeta). This matches the real backend's `ResponseEnvelope` format.

**Validates: Requirements 4.1**

### Property 4: Zustand loading state lifecycle

*For any* Zustand store fetch action, `loading` shall be `true` from the moment `fetch()` is called until either success (data populated) or failure (error set). At no point shall `loading` be `true` while `data` has been updated from the current fetch.

**Validates: Requirements 5.1, 5.2, 5.3**

### Property 5: URL state round-trip

*For any* state object produced by `useUrlState`, serializing it to URL params and then reading those params back through the same Zod schema shall produce an identical state object (round-trip equality).

**Validates: Requirements 8.1, 8.2**

### Property 6: Middleware public path exemption

*For any* request whose pathname starts with `/login`, `/callback`, `/_next`, or `/favicon.ico`, the middleware shall return `NextResponse.next()` without checking cookies or redirecting.

**Validates: Requirements 2.7**

### Property 7: RBAC route protection (dynamic, Keycloak-driven)

*For any* authenticated request to a path that resolves to a resource via `getResourceFromPath()`, if the user's JWT `resource_access.{clientId}.roles` array does not contain `{resource}:view`, `{section}.*:view`, or `*:*`, the middleware shall redirect to `/overview/dashboard`. No hardcoded role-to-permission mapping exists on the frontend.

**Validates: Requirements 3.1, 3.6**

### Property 8: Provider composition order

*For any* page render, the provider tree shall be composed in exactly this order: ThemeProvider → AuthProvider → ToastProvider → children. No provider shall be omitted or reordered.

**Validates: Requirements 9.16**

### Property 9: Navigation RBAC filtering (dynamic, Keycloak-driven)

*For any* navigation section item, the SideNav shall render it if and only if `hasSectionAccess(user.permissions, section)` returns `true` — meaning the JWT contains at least one `{section}.{page}:view` or `{section}.*:view` or `*:*` permission. For any sub-page, the SideNav shall render it if and only if `checkPermission(user.permissions, resource, "view")` returns `true`.

**Validates: Requirements 3.7, 3.13, 9.15**

### Property 9b: Action button RBAC gating (dynamic, Keycloak-driven)

*For any* action button (create, edit, delete, sync, execute, export) rendered on a page, the button shall be visible and enabled if and only if `checkPermission(user.permissions, resource, action)` returns `true`, where `user.permissions` comes from the JWT `resource_access.{clientId}.roles` claim. No frontend-side role-to-permission mapping is consulted.

**Validates: Requirements 3.8, 3.11**

### Property 9c: No hardcoded permissions on frontend

*For any* permission check in the frontend codebase, the check shall read from `UserContext.permissions` (extracted from the Keycloak JWT) and never from a static mapping, config file, or hardcoded role name. The only permission logic on the frontend is the `checkPermission()` function that matches `{resource}:{action}` strings with wildcard support.

**Validates: Requirements 3.1, 3.16**

### Property 10: Mock data pagination correctness

*For any* paginated mock API call with `page=P` and `pageSize=S` against a dataset of `N` total records, the response `meta` shall satisfy: `totalCount === N`, `totalPages === Math.ceil(N / S)`, `currentPage === P`, and `data.length === min(S, N - (P-1)*S)`.

**Validates: Requirements 4.5, 22.6**

### Property 10b: Pagination URL state round-trip

*For any* page displaying a paginated Data_Table or card grid, the current `page` and `pageSize` values shall be reflected in the URL query parameters. Refreshing the page shall restore the exact same pagination state. Changing a filter shall reset `page` to 1 while preserving `pageSize`.

**Validates: Requirements 10.3, 10.4, 10.6, 8.1, 8.2**

### Property 10c: All list views are paginated

*For any* page that renders a Data_Table or a card grid with more than one item, pagination controls shall be present. No list view shall render all records without pagination. The complete list of paginated pages is: /data/sources, /data/sources/[id] (sync history), /data/destinations, /data/marketplace, /data/preview, /data/sync, /data/export, /models/objects, /models/contracts, /pipelines/runs, /pipelines/scheduling (history), /agents/library, /agents/prompts, /agents/tools, /ai-models/registry, /reports/explorer, /reports/dashboards, /reports/scheduled, /rules/library, /rules/attachments, /rules/policies, /rules/simulation, /operations/agent-runs, /operations/alerts, /admin/users, /admin/workspaces, /admin/audit.

**Validates: Requirements 10.1, 10.2, 10.15**

### Property 11: Form validation error display

*For any* form field that fails Zod validation, the error message shall be rendered adjacent to the field with `aria-describedby` linking the error to the input, and the form shall not submit.

**Validates: Requirements 6.1, 6.2, 21.4**

### Property 12: Storage utility SSR safety

*For any* call to `getStorageItem()` or `setStorageItem()` during server-side rendering (where `typeof window === "undefined"`), the function shall return the default value (get) or no-op (set) without throwing.

**Validates: Requirements 23.1**

### Property 13: Sidebar collapse persistence

*For any* sidebar collapse/expand action, the collapsed state shall be persisted to localStorage. On next page load, the sidebar shall restore to the persisted state.

**Validates: Requirements 9.7, 23.3**

### Property 14: Skip navigation accessibility

*For any* page render, the first focusable element in the DOM shall be the Skip_Nav link. When activated, focus shall move to the `#main-content` element.

**Validates: Requirements 21.1**

### Property 15: Focus trap in dialogs

*For any* open Confirm_Dialog, Tab key navigation shall cycle only through focusable elements within the dialog. Pressing Escape shall close the dialog without performing the destructive action.

**Validates: Requirements 21.3**

## Error Handling

### Authentication Errors

| Error Condition | Behavior |
|----------------|----------|
| No access_token cookie | Middleware redirects to `/login?returnUrl={path}` |
| Expired access token | Auth_Provider attempts refresh via refresh_token |
| Expired refresh token | Auth_Provider clears cookies, redirects to `/login` |
| Keycloak unreachable | Renders "Authentication service unavailable" page with retry button |
| User lacks view permission for route | Middleware redirects to `/overview/dashboard` |
| User lacks action permission | Action button hidden or disabled with "Insufficient permissions" tooltip |

### Mock API Errors

| Simulated Status | Behavior |
|-----------------|----------|
| 400 (validation) | Field-level errors mapped to form fields via `form.setError()` |
| 403 (forbidden) | Toast: "Access Denied" |
| 404 (not found) | Empty state: centered icon + "Resource not found" label |
| 500 (server error) | Toast: generic error with Retry action button |

### Component Error States

| Component | Error State |
|-----------|------------|
| Data_Table | Empty state with icon + message when `data.length === 0` |
| MetricCard | Skeleton pulse when `loading`, error icon when `error` |
| StatusBadge | `error` icon + `error` color token for Failed status |
| Source Card (Failed) | `border-error-container hover:border-error` + `--shadow-error` |
| Code_Editor | Error banner above editor when execution fails |
| Form inputs | Error text in `text-error` below the bottom-border input |

## Page Layout Patterns

The 65 pages follow a small set of reusable layout patterns derived from the Stitch prototypes:

### Pattern A: Dashboard (Bento Grid)
Used by: Overview Dashboard, Pipelines Dashboard, Agent Monitoring, Rule Monitoring, Operations Dashboard
- MetricCards in responsive grid
- AI insight banner card (bg-primary, shadow-brutalist)
- Quick-action sections

### Pattern B: Explorer (Card Grid)
Used by: Source Explorer, Destination Explorer, Connector Marketplace, Agent Library, Dashboard Gallery
- Page title (font-headline, display-lg)
- Section header with border-l primary
- Cards in 3-column responsive grid
- Pagination controls below the grid (page, total, page size selector)
- Pagination state synced with URL query params
- FAB for "add new"
- Dashed placeholder card for empty slot

### Pattern C: Data Table
Used by: Pipeline Runs, Prompt Library, Tool Library, Rule Library, Policy Management, Scheduled Reports, Admin Users/Workspaces/Audit/Alerts, Sync Jobs, Export Jobs, Data Preview, Contracts, Attachments, Simulation, Agent Runs, Operations Alerts
- Page title + description
- Search_Filter bar
- Paginated Data_Table with page/pageSize in URL, page size selector (10/20/50/100), total count display
- Filter changes reset to page 1
- Sorting, row actions
- FAB for "add new"

### Pattern D: Builder/Canvas
Used by: Pipeline Builder, Relationship Builder, Lineage Explorer
- canvas-dot-grid background
- Floating toolbar (zoom, center, controls)
- Draggable nodes with brutalist shadow
- SVG connection edges
- Footer details bar with Save/Discard

### Pattern E: Form/Wizard
Used by: Workspace Setup, Connect Source, Object Builder, Agent Builder, Rule Builder, Model Registration
- Multi-step or single-page form
- Bottom-border inputs (Stitch pattern)
- Zod validation with field-level errors
- Primary submit + Secondary cancel buttons

### Pattern F: Split Pane
Used by: Code Editor, Serializer, Executor/Console, Prompt Designer, Schema Diff
- Left pane: editor/config
- Right pane: preview/output
- Resizable divider
- Language/mode selector tabs

### Pattern G: Detail View
Used by: Source Detail, Data Preview, RAG Context, Security Settings, Billing
- Header with entity name + status
- Tabbed content sections
- Related data tables
- Action buttons (edit, delete, sync)
