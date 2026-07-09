# Design Document: Agents UI Enhancements

## Overview

This design covers four categories of UI/UX improvements to the Agents section of DataAgentX:

1. Relocating creation actions (Agent, Prompt, Tool) from FABs/separate routes into inline page-header buttons that open overlay panels.
2. Building a reusable `OverlayPanel` component based on the existing `ConfirmDialog` glassmorphism pattern.
3. Removing "Builder" and "Prompt Designer" from sidebar navigation.
4. Adding pagination to the Monitoring page's Recent Agent Runs list, backed by a dedicated Zustand store and expanded mock data.

All changes are frontend-only, use existing design tokens, and introduce no new npm dependencies.

## Architecture

The changes follow the existing architecture patterns:

- **Next.js App Router** pages under `app/(authenticated)/agents/*`
- **Zustand stores** in `stores/` following `BaseStoreState`/`BaseStoreActions`
- **Mock generators** in `lib/mock/generators/` with re-exports from `index.ts`
- **Reusable UI components** in `components/ui/`

```mermaid
graph TD
    subgraph Pages
        A[Agent Library Page]
        B[Prompts Page]
        C[Tools Page]
        D[Monitoring Page]
    end

    subgraph Overlays
        E[OverlayPanel - Reusable]
        F[Builder Overlay Content]
        G[Prompt Designer Overlay Content]
        H[New Tool Overlay Content]
    end

    subgraph State
        I[agent-runs-store.ts]
        J[tools-store.ts]
        K[Mock Generators - agent-runs]
    end

    subgraph Navigation
        L[navigation.ts - Remove Builder & Prompt Designer]
    end

    A -->|"New Agent" button| E
    E --> F
    B -->|"New Prompt" button| E
    E --> G
    C -->|"New Tool" button| E
    E --> H
    D --> I
    I --> K
    C --> J
```

## Components and Interfaces

### 1. OverlayPanel (New Reusable Component)

**File:** `frontend/components/ui/overlay-panel.tsx`

A full-page overlay component that renders children on top of the current page. Derived from the `ConfirmDialog` glassmorphism pattern.

```typescript
interface OverlayPanelProps {
  open: boolean;
  onClose: () => void;
  backLabel: string;       // e.g. "Back to Library"
  children: React.ReactNode;
}
```

Behavior:
- Renders a glassmorphism backdrop (`bg-surface/[var(--glass-bg-opacity)] backdrop-blur-[var(--glass-blur)]`)
- Uses `z-40` (below ConfirmDialog's `z-50`) so dialogs can layer on top
- Traps focus within the overlay when open
- Dismissible via Escape key
- Back button in top-left with `arrow_back` icon and the provided label
- Content area is scrollable with `overflow-y-auto`
- Restores focus to previously focused element on close

### 2. Page Header with Action Button Pattern

Each page (Library, Prompts, Tools) will replace its current heading with a flex row containing the heading on the left and a primary action button on the right.

```tsx
// Shared pattern across all three pages
<div className="flex items-center justify-between mb-6">
  <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface">
    {title}
  </h1>
  <button
    type="button"
    onClick={() => setOverlayOpen(true)}
    className="flex items-center gap-2 bg-primary text-on-primary px-4 py-2.5 font-headline text-[length:var(--text-label-md)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
  >
    <Icon name="add" size={20} />
    {buttonLabel}
  </button>
</div>
```

### 3. Builder Overlay Content

The Agent Library page (`library/page.tsx`) will:
- Remove the `Fab` import and usage
- Add a `useState<boolean>` for overlay visibility
- Render the "New Agent" button in the page header
- Render `<OverlayPanel>` wrapping the existing builder form content (extracted from `builder/page.tsx` into a shared component or inlined)

The builder form content will be extracted into a standalone component `AgentBuilderForm` so it can be rendered both in the overlay and on the standalone `/agents/builder` route page.

**File:** `frontend/components/agents/agent-builder-form.tsx`

```typescript
interface AgentBuilderFormProps {
  onSuccess?: () => void;  // Called after successful creation (closes overlay)
}
```

### 4. Prompt Designer Overlay Content

The Prompts page (`prompts/page.tsx`) will:
- Add a "New Prompt" button in the page header
- Render `<OverlayPanel>` wrapping the prompt designer content

The prompt designer content will be extracted into a standalone component `PromptDesignerForm`.

**File:** `frontend/components/agents/prompt-designer-form.tsx`

```typescript
interface PromptDesignerFormProps {
  onSuccess?: () => void;
}
```

### 5. New Tool Overlay Form

The Tools page (`tools/page.tsx`) will:
- Add a "New Tool" button in the page header
- Render `<OverlayPanel>` wrapping a new `NewToolForm` component

**File:** `frontend/components/agents/new-tool-form.tsx`

```typescript
interface NewToolFormProps {
  onSuccess?: () => void;
  onCancel?: () => void;
}
```

Form fields:
| Field | Type | Details |
|-------|------|---------|
| Tool Name | text input | Required |
| Type | select | Options: MCP, FUNCTION, API, WEBHOOK |
| Description | textarea | Required |
| Endpoint URL | text input | Required |
| Authentication | select | Options: None, API Key, Bearer Token, OAuth2 |
| Timeout (ms) | number input | Default: 5000 |
| Tags | multi-value text input | Comma-separated, rendered as chips |

Type badge colors follow existing pattern from `tools/page.tsx`:
- MCP → `bg-primary text-on-primary`
- FUNCTION → `bg-tertiary text-on-primary`
- API → `bg-secondary text-on-primary`
- WEBHOOK → `bg-surface-container-high text-on-surface-variant`

### 6. Navigation Changes

**File:** `frontend/lib/navigation.ts`

Remove two children from the Agents nav item:
- `{ label: "Builder", href: "/agents/builder", resource: "agents.builder" }`
- `{ label: "Prompt Designer", href: "/agents/prompt-designer", resource: "agents.prompt-designer" }`

The route pages themselves remain intact for direct URL access / bookmarks.

### 7. Monitoring Page Pagination

**File:** `frontend/app/(authenticated)/agents/monitoring/page.tsx`

- Replace the inline `recentRuns` array with data from a Zustand store
- Add URL-based pagination state using `useUrlState`
- Render the existing `Pagination` component below the runs list

### 8. Agent Runs Store

**File:** `frontend/stores/agent-runs-store.ts`

Follows the `BaseStoreState`/`BaseStoreActions` pattern from `agents-store.ts`.

```typescript
interface AgentRun {
  id: string;
  agentName: string;
  status: "success" | "failed" | "running";
  duration: string;
  tokensUsed: number;
  timestamp: string;
}
```

### 9. Tools Store

**File:** `frontend/stores/tools-store.ts`

Follows the `BaseStoreState`/`BaseStoreActions` pattern. Manages `AgentTool` data (extended with `"webhook"` type).

### 10. Mock Data Expansion

**File:** `frontend/lib/mock/generators/agents.ts`

- Add `"webhook"` to the `AgentTool.type` union
- Add an `AgentRun` interface and export an `agentRuns` array with at least 25 entries
- Re-export `AgentRun` and `agentRuns` from `index.ts`

## Data Models

### AgentRun (New)

```typescript
interface AgentRun {
  id: string;
  agentName: string;
  status: "success" | "failed" | "running";
  duration: string;
  tokensUsed: number;
  timestamp: string;
}
```

### AgentTool (Extended)

```typescript
interface AgentTool {
  id: string;
  name: string;
  type: "mcp" | "function" | "api" | "webhook";  // "webhook" added
  description: string;
  endpoint: string;
  agentId: string;
  createdAt: string;
  auth?: "none" | "api_key" | "bearer_token" | "oauth2";
  timeoutMs?: number;
  tags?: string[];
}
```

## Error Handling

- **Overlay focus trap**: If no focusable elements exist inside the overlay, focus remains on the back button (always present).
- **Form validation**: The New Tool form uses inline validation. Required fields show error messages below the input on submit attempt.
- **Store errors**: Zustand stores follow the existing `error` state pattern — set on failure, cleared on next action.
- **Empty states**: If agent runs data is empty, the monitoring page shows the existing empty state pattern with an icon and message.

## Testing Strategy

Property-based testing is NOT applicable for this feature. The work is entirely UI component composition, overlay rendering, navigation config changes, and simple CRUD state management. There are no pure functions with meaningful input variation, no serialization/parsing, and no algorithmic logic.

**Recommended testing approach:**

- **Unit tests (example-based):** Verify overlay open/close behavior, Escape key dismissal, back button click handling, form field rendering, navigation item removal, pagination slice calculations.
- **Integration tests:** Verify that clicking "New Agent" on the Library page opens the builder overlay, that submitting the New Tool form prepends to the data array, that pagination controls update the displayed runs.
- **Snapshot tests:** Verify overlay panel rendering matches expected structure, form layout consistency across the three overlay types.
- **Manual testing:** Dark mode compatibility, focus management, z-index layering (overlay below ConfirmDialog).

No new testing libraries are needed — the existing test setup (if any) covers these patterns.
