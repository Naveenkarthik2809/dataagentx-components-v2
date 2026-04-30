# Design Document: UI/UX Enhancements

## Overview

This design covers eight UI/UX enhancements for the DataAgentX Next.js frontend. The changes span the header (`TopBar`), sidebar (`SideNav`), grid card components, workspace management, AI copilot drawer, and navigation configuration. The goal is to improve navigation efficiency, visual consistency, and feature discoverability.

The application uses Next.js 16 with the App Router, Zustand for state management (with persist middleware), Tailwind CSS v4 for styling, and a custom "Stitch Brutalist" design system with Alabaster (light) and Obsidian (dark) themes.

### Key Design Decisions

1. **Shared shadow token approach**: Rather than modifying each card component individually, we introduce a new `--shadow-brutalist-soft` CSS custom property. All grid cards reference this token, making future shadow adjustments a single-line change.
2. **Profile page over dropdown**: Moving header actions to a dedicated `/profile` page (instead of a sidebar panel) keeps the SideNav simple and provides room for future profile-related features.
3. **AI Models Sidebar as standalone component**: Following the established `DomainModelerSidebar` pattern ensures consistency and avoids coupling AI Models navigation with the Agents sidebar.
4. **Workspace switcher in store**: The `activeWorkspaceId` is added to the existing `WorkspaceSetupStore` with persist middleware, avoiding a new store and keeping workspace state centralized.

## Architecture

The enhancements touch three architectural layers:

```mermaid
graph TD
    subgraph Layout Layer
        AS[AppShell] --> TB[TopBar]
        AS --> SN[SideNav]
        AS --> ACD[AICopilotDrawer]
        AS --> AMS[AIModelsSidebar - NEW]
    end

    subgraph Component Layer
        TB --> SB[SearchBar - NEW]
        TB --> WS[WorkspaceSwitcher - NEW]
        SN --> PA[ProfileArea - MODIFIED]
        ACD --> MS[ModelSelector - NEW]
        GC[GridCard components - MODIFIED]
    end

    subgraph State Layer
        WSS[WorkspaceStore - MODIFIED]
        AIMS[AiModelsStore - EXISTING]
        NC[NavigationConfig - MODIFIED]
    end

    WS --> WSS
    MS --> AIMS
    SN --> NC
    AS --> NC
```

### Routing Changes

| Route | Current Sidebar | New Sidebar |
|-------|----------------|-------------|
| `/agents/*` | `AgentSidebar` | `AgentSidebar` (AI items removed) |
| `/ai-models/*` | `AgentSidebar` | `AIModelsSidebar` (new) |
| `/profile` | `SideNav` (default) | `SideNav` (default) |

### File Impact Summary

| File | Change Type | Requirements |
|------|------------|--------------|
| `components/layout/top-bar.tsx` | Modified | R1, R4, R5 |
| `components/layout/side-nav.tsx` | Modified | R5 |
| `components/layout/app-shell.tsx` | Modified | R5, R8 |
| `components/layout/ai-copilot-drawer.tsx` | Modified | R7 |
| `components/layout/search-bar.tsx` | New | R1 |
| `components/layout/workspace-switcher.tsx` | New | R4 |
| `components/layout/model-selector.tsx` | New | R7 |
| `components/ai-models/ai-models-sidebar.tsx` | New | R8 |
| `components/workspaces/workspace-card.tsx` | Modified | R2, R3, R6 |
| `components/agents/agent-card.tsx` | Modified | R2, R3 |
| `components/ai-models/ai-model-card.tsx` | Modified | R2, R3 |
| `components/pipelines/pipeline-card.tsx` | Modified | R2, R3 |
| `components/agents/agent-sidebar.tsx` | Modified | R8 |
| `stores/workspace-store.ts` | Modified | R4, R6 |
| `lib/navigation.ts` | Modified | R8 |
| `app/globals.css` | Modified | R2 |
| `app/(authenticated)/ai-models/layout.tsx` | Modified | R8 |
| `app/(authenticated)/profile/page.tsx` | New | R5 |

## Components and Interfaces

### 1. SearchBar Component (New)

**File**: `components/layout/search-bar.tsx`

```typescript
interface SearchBarProps {
  className?: string;
}
```

A controlled text input with a leading search icon and "Search…" placeholder. Renders only on viewports wider than 1024px (using Tailwind's `hidden lg:block`). Applies `min-w-[320px] max-w-[480px] w-full` for responsive sizing. Focus state changes the bottom border to `border-primary`.

The component is extracted from the current inline search in `TopBar` and promoted to a standalone component for reuse and testability.

### 2. WorkspaceSwitcher Component (New)

**File**: `components/layout/workspace-switcher.tsx`

```typescript
interface WorkspaceSwitcherProps {
  className?: string;
}
```

A dropdown button that:
- Reads `workspaces` and `activeWorkspaceId` from `useWorkspaceSetupStore`
- Displays the active workspace name (or first workspace if none set)
- On click, shows a dropdown listing all workspaces by name
- On selection, calls `setActiveWorkspace(id)` on the store

The dropdown uses a `useState` toggle with a backdrop overlay for closing (same pattern as the existing user menu in `TopBar`).

### 3. TopBar Modifications

**File**: `components/layout/top-bar.tsx`

Changes:
- **Remove**: Theme toggle button, notifications button, help button, user avatar dropdown (entire right-side actions except search)
- **Add**: `WorkspaceSwitcher` to the left of center, `SearchBar` centered
- **Layout**: Three-section flex layout: `[WorkspaceSwitcher] [SearchBar (centered)] [empty/minimal right]`

The TopBar becomes significantly simpler, containing only the section label, workspace switcher, and search bar.

### 4. SideNav Profile Area Modifications

**File**: `components/layout/side-nav.tsx`

Changes to the bottom profile card:
- Make the avatar initials block a clickable `Link` to `/profile`
- When collapsed, show only the avatar as a clickable icon linking to `/profile`
- Remove any inline action buttons from the profile area

### 5. Profile Page (New)

**File**: `app/(authenticated)/profile/page.tsx`

A new page at `/profile` that displays:
- **Theme Switch**: A toggle between light/dark using `useTheme()` from `next-themes`
- **Notifications**: Placeholder link/section
- **Help**: Placeholder link/section
- **Profile Settings**: Link to `/admin/users` (existing profile management)
- **Logout**: Button calling `logout()` from `useAuth()`

Each item is rendered as a list row with an icon, label, and action element (toggle for theme, links for others, button for logout).

### 6. ModelSelector Component (New)

**File**: `components/layout/model-selector.tsx`

```typescript
interface ModelSelectorProps {
  selectedModelId: string | null;
  onSelect: (modelId: string) => void;
}
```

A dropdown that:
- Reads `data` from `useAiModelsStore`
- Displays each model's `name` and `provider` in the dropdown list
- Shows the selected model name when closed, **truncated with ellipsis** via `truncate` and `max-w-[120px]` on the button label
- Shows "No models available" in a disabled state when the store has no models
- The button has a **fixed maximum width** (`max-w-[150px]`) so it never overlaps the textarea or send button

Positioned adjacent to the chat input in the `AICopilotDrawer`.

### 7. AICopilotDrawer Modifications

**File**: `components/layout/ai-copilot-drawer.tsx`

Changes:
- Header title: `"AI Copilot"` → `"DataAgentX AI"`
- Collapsed button aria-label: `"Open AI Copilot"` → `"Open DataAgentX AI"`
- Chat input placeholder: `"Ask AI Copilot…"` → `"Ask DataAgentX AI…"`
- **Replace the `<input>` element with a `<textarea>`** for multi-line chat input:
  - Start at single-line height (`rows={1}`)
  - Auto-expand vertically as the user types, up to a maximum of 5 lines (`max-h-[120px]`)
  - Use `overflow-y-auto` to scroll when content exceeds max height
  - Use `resize-none` to prevent manual resizing
  - Auto-resize via a `useEffect` or `onInput` handler that sets `scrollHeight` on the element
- Add `ModelSelector` component to the left of the chat textarea in the footer area
- The footer layout uses `flex items-end gap-2` so the send button stays bottom-aligned as the textarea grows
- Track `selectedModelId` in local component state (initialized to first model or null)

### 8. AIModelsSidebar Component (New)

**File**: `components/ai-models/ai-models-sidebar.tsx`

Follows the `DomainModelerSidebar` pattern:

```typescript
// No props — reads route from usePathname()
```

Structure:
- **Brand header**: DataAgentX logo + name (same as DomainModelerSidebar)
- **Back button**: Navigates to `/overview/dashboard`
- **Branding block**: "AI" icon block, "AI Models" title, version label
- **Contextual action button**:
  - On `/ai-models/registry`: "New Model" button
  - On `/ai-models/evaluation`: "New Benchmark" button
- **Nav items**:
  - "Registry" → `/ai-models/registry`
  - "Evaluation" → `/ai-models/evaluation`

### 9. Grid Card Modifications (R2, R3)

**Affected files**:
- `components/workspaces/workspace-card.tsx`
- `components/agents/agent-card.tsx`
- `components/ai-models/ai-model-card.tsx`
- `components/pipelines/pipeline-card.tsx`

Changes applied consistently across all card components:

**Shadow reduction**:
- Replace `shadow-brutalist` class with `shadow-[var(--shadow-brutalist-soft)]`
- A new CSS custom property `--shadow-brutalist-soft` is added to `globals.css`:
  - Alabaster: `4px 4px 0px 0px rgba(196, 197, 216, 0.25)`
  - Obsidian: `0px 0px 20px 0px rgba(228, 225, 230, 0.02)`

**Text overflow handling**:
- Title: Add `line-clamp-2` alongside existing `break-words`
- Description: Ensure `line-clamp-2` is present (already on workspace-card, add to others)
- Badges/metadata: Add `truncate` class to prevent horizontal overflow
- Card container: Ensure `overflow-hidden` is present (already is on all cards)

### 10. Workspace Card Active Highlight (R6)

**File**: `components/workspaces/workspace-card.tsx`

New prop:

```typescript
interface WorkspaceCardProps {
  workspace: Workspace;
  isActive?: boolean;  // NEW
  onEdit: () => void;
  onDelete: () => void;
}
```

When `isActive` is true:
- Add `border-2 border-primary` to the card's outer container (replacing the default `border border-outline-variant/30`)
- Render an "Active" label badge in the top-right area: `<span className="absolute top-3 right-3 z-20 px-2 py-0.5 bg-primary text-on-primary font-label text-[10px] font-bold uppercase tracking-wider">Active</span>`

The parent listing page reads `activeWorkspaceId` from the store and passes `isActive={workspace.id === activeWorkspaceId}` to each card.

### 11. WorkspaceStore Modifications (R4, R6)

**File**: `stores/workspace-store.ts`

New state field and actions:

```typescript
interface WorkspaceState {
  // ... existing fields
  activeWorkspaceId: string | null;  // NEW
}

interface WorkspaceActions {
  // ... existing actions
  setActiveWorkspace: (id: string) => void;  // NEW
}
```

- `activeWorkspaceId` defaults to `null`
- `setActiveWorkspace` sets the ID in state
- The `partialize` config is updated to include `activeWorkspaceId` so it persists via Zustand's persist middleware
- A computed getter or selector `getActiveWorkspace` derives the full `Workspace` object from `workspaces` and `activeWorkspaceId`
- When `activeWorkspaceId` is null and workspaces exist, consumers default to `workspaces[0]`

### 12. Navigation Config Modifications (R8)

**File**: `lib/navigation.ts`

Changes:
- Add a new `NavItem` for "AI Models" in the system section (after "Operations", before "Admin"):
  ```typescript
  {
    label: "AI Models",
    icon: "model_training",
    href: "/ai-models/registry",
    section: "ai-models",
    resource: "ai-models.*",
    children: [
      { label: "Registry", href: "/ai-models/registry", resource: "ai-models.registry" },
      { label: "Evaluation", href: "/ai-models/evaluation", resource: "ai-models.evaluation" },
    ],
  }
  ```
- Update `SYSTEM_DIVIDER_INDEX` from `8` to `8` (stays the same since AI Models is added in the system section)
- The Agents `NavItem` children remain unchanged in `navigation.ts` (the AI Registry/Evaluation links were only in the `AgentSidebar` component, not in the main nav config)

### 13. AgentSidebar Modifications (R8)

**File**: `components/agents/agent-sidebar.tsx`

- Remove `"AI Registry"` and `"AI Evaluation"` from the `navItems` array
- Remove their corresponding entries from the `createActions` map
- The sidebar now only contains: Library, Prompts, RAG, Tools, Monitoring

### 14. AI Models Layout Modification (R8)

**File**: `app/(authenticated)/ai-models/layout.tsx`

- Replace `AgentSidebar` import with `AIModelsSidebar`
- The layout continues to hide the default SideNav and show the dedicated sidebar

## Data Models

### WorkspaceStore Extended State

```typescript
// Addition to existing WorkspaceState
interface WorkspaceState {
  workspaces: Workspace[];
  setupComplete: boolean;
  editingWorkspace: Workspace | null;
  showSetupForm: boolean;
  viewingWorkspace: Workspace | null;
  activeWorkspaceId: string | null;  // NEW — persisted
}
```

### ModelSelector Local State

```typescript
// Local state within AICopilotDrawer
interface CopilotLocalState {
  chatInput: string;
  activeTab: "copilot" | "history" | "settings";
  selectedModelId: string | null;  // NEW
}
```

### Navigation Config Addition

```typescript
// New NavItem added to navigationItems array
const aiModelsNavItem: NavItem = {
  label: "AI Models",
  icon: "model_training",
  href: "/ai-models/registry",
  section: "ai-models",
  resource: "ai-models.*",
  children: [
    { label: "Registry", href: "/ai-models/registry", resource: "ai-models.registry" },
    { label: "Evaluation", href: "/ai-models/evaluation", resource: "ai-models.evaluation" },
  ],
};
```

### CSS Token Addition

```css
:root {
  --shadow-brutalist-soft: 4px 4px 0px 0px rgba(196, 197, 216, 0.25);
}

.dark {
  --shadow-brutalist-soft: 0px 0px 20px 0px rgba(228, 225, 230, 0.02);
}
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Workspace selection updates active workspace

*For any* workspace in the store's workspace list, calling `setActiveWorkspace` with that workspace's ID should result in `activeWorkspaceId` being equal to that workspace's ID.

**Validates: Requirements 4.4**

### Property 2: Active workspace persistence round-trip

*For any* valid workspace ID set as `activeWorkspaceId`, serializing the store state via the persist middleware's `partialize` function and then merging it back should preserve the same `activeWorkspaceId` value.

**Validates: Requirements 4.7**

### Property 3: Active workspace card highlighting

*For any* list of workspaces and any `activeWorkspaceId` that matches a workspace in the list, exactly one workspace card should receive `isActive=true` (the one matching the active ID), and all other cards should receive `isActive=false`. When `activeWorkspaceId` is null, all cards should receive `isActive=false`.

**Validates: Requirements 6.1, 6.2, 6.3**

### Property 4: Model selector displays all available models

*For any* non-empty list of AI models in the store, opening the `ModelSelector` should display exactly as many options as there are models, and each option should contain the model's `name` and `provider` text.

**Validates: Requirements 7.5**

## Error Handling

| Scenario | Handling |
|----------|----------|
| Workspace store has no workspaces | WorkspaceSwitcher shows "No workspaces" disabled state; no default selection |
| `activeWorkspaceId` references a deleted workspace | Consumers fall back to `workspaces[0]` or null if list is empty |
| AI Models store is empty | ModelSelector shows "No models available" in disabled state |
| AI Models store is loading | ModelSelector shows a loading indicator |
| Search bar receives empty input | No action; placeholder text remains visible |
| Navigation to `/profile` when unauthenticated | Handled by existing auth guard in `AuthenticatedLayout` |
| `localStorage` unavailable (SSR/incognito) | Zustand persist middleware handles this gracefully with fallback to in-memory state |

## Testing Strategy

### Unit Tests (Example-Based)

Unit tests cover specific UI rendering, interactions, and edge cases:

**TopBar (R1, R4, R5)**:
- Verify SearchBar renders centered with correct placeholder and icon
- Verify SearchBar is hidden at ≤1024px viewport
- Verify WorkspaceSwitcher renders to the left of SearchBar
- Verify theme toggle, notifications, help, and avatar are removed
- Verify focus indicator on SearchBar changes border color

**SideNav (R5)**:
- Verify profile avatar is a clickable link to `/profile`
- Verify collapsed state shows only avatar icon

**Profile Page (R5)**:
- Verify all items render: Theme Switch, Notifications, Help, Profile Settings, Logout
- Verify theme toggle changes theme
- Verify logout button calls `logout()`

**Grid Cards (R2, R3)**:
- Verify `shadow-brutalist-soft` class replaces `shadow-brutalist`
- Verify title has `line-clamp-2` and `break-words`
- Verify description has `line-clamp-2`
- Verify badges have `truncate` class

**Workspace Card (R6)**:
- Verify `isActive=true` renders highlight border and "Active" label
- Verify `isActive=false` renders default border without label
- Verify no highlight when `activeWorkspaceId` is null

**AICopilotDrawer (R7)**:
- Verify header shows "DataAgentX AI"
- Verify collapsed aria-label is "Open DataAgentX AI"
- Verify ModelSelector renders in chat input area
- Verify empty models state shows "No models available"

**AIModelsSidebar (R8)**:
- Verify back button, branding block, and nav items render
- Verify "New Model" button on registry route
- Verify "New Benchmark" button on evaluation route

**Navigation Config (R8)**:
- Verify "AI Models" item exists in system section with correct children
- Verify AgentSidebar no longer contains AI Registry/Evaluation items

### Property-Based Tests

Property-based tests use `fast-check` (already in devDependencies) with minimum 100 iterations per property.

**Test file**: `stores/__tests__/workspace-store.property.test.ts`

- **Feature: ui-ux-enhancements, Property 1: Workspace selection updates active workspace** — Generate random workspace IDs from the store list, call `setActiveWorkspace`, assert `activeWorkspaceId` matches.
- **Feature: ui-ux-enhancements, Property 2: Active workspace persistence round-trip** — Generate random workspace IDs, set as active, run `partialize`, merge back, assert ID preserved.
- **Feature: ui-ux-enhancements, Property 3: Active workspace card highlighting** — Generate random workspace lists and random active IDs, compute `isActive` for each card, assert exactly one is true (or zero when null).

**Test file**: `components/layout/__tests__/model-selector.property.test.ts`

- **Feature: ui-ux-enhancements, Property 4: Model selector displays all available models** — Generate random lists of AI model objects, render ModelSelector, assert option count equals model count and each contains name + provider.
