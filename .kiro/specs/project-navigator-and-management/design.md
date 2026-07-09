# Design Document: Project Navigator and Management

## Overview

This design covers two interconnected features for the DataAgentX application:

1. **Project Navigator** — A right-side sliding drawer accessible exclusively from the Pipeline Builder canvas, providing a collapsible tree view of project resources (Pipelines, Agents, AI Models, Semantic Models, Data Sources) with search, navigation, and node highlighting.

2. **Project Management** — A full sidebar-navigable section with a projects list page (search, filters, sort, pagination), a project detail page (tabbed resource views), a create project modal, and inline resource drawers.

Both features are additive — no existing routes, layouts, design tokens, or component styles are modified. All state is managed via Zustand stores following existing patterns, all mock data lives in dedicated generator files, and all UI uses existing design token CSS variables for automatic dark mode support.

## Architecture

### High-Level Component Diagram

```mermaid
graph TD
    subgraph AppShell
        SideNav["SideNav (+ Projects item)"]
        TopBar
        MainContent["Main Content Area"]
        CopilotDrawer["AI Copilot Drawer"]
        ProjectNavigator["Project Navigator Drawer"]
    end

    subgraph "Pipeline Builder Route"
        PipelineBuilderPage --> WorkspaceTopBar
        PipelineBuilderPage --> PipelineCanvas
        PipelineBuilderPage --> InspectorPanel
    end

    subgraph "Projects Routes"
        ProjectsPage["Projects List Page"]
        ProjectDetailPage["Project Detail Page"]
        CreateProjectModal
    end

    SideNav -->|"click Projects"| ProjectsPage
    ProjectsPage -->|"click project"| ProjectDetailPage
    ProjectsPage -->|"click New Project"| CreateProjectModal
    ProjectNavigator -->|"click pipeline node"| PipelineCanvas
    ProjectNavigator -->|"click agent"| AgentsLibrary["/agents/library"]
    ProjectNavigator -->|"click AI model"| AIModelsRegistry["/ai-models/registry"]
    ProjectNavigator -->|"click semantic model"| SemanticArchitect["/models/semantic"]
    ProjectNavigator -->|"click data source"| DataSources["/data/sources"]
```

### Mutual Exclusivity: Project Navigator ↔ Copilot Drawer

The AppShell currently manages the Copilot drawer via `CopilotContext`. The Project Navigator drawer will be integrated into the same coordination layer so that only one right-side panel is open at a time. A new `ProjectNavigatorContext` will be added to the AppShell, and both contexts will cross-reference each other: opening one closes the other.

The Project Navigator icon is conditionally rendered based on the current route. The AppShell will check if the pathname matches `/pipelines/builder` and if a pipeline is selected (via `usePipelineBuilderStore`) to decide whether to render the icon in the right sidebar icon area above the Copilot toggle.

### Routing

| Route | Component | Description |
|---|---|---|
| `/projects` | `ProjectsPage` | Projects list with search, filters, sort, pagination |
| `/projects/[id]` | `ProjectDetailPage` | Project detail with tabbed resource views |
| `/pipelines/builder` | `PipelineBuilderPage` (existing) | Pipeline canvas — Project Navigator icon appears here |

The `/projects` route group is added under `frontend/app/(authenticated)/projects/`. The Project Navigator is not a route — it's a drawer rendered conditionally within the AppShell.

### State Management

```mermaid
graph LR
    subgraph Stores
        PNS["projectNavigatorStore (Zustand)"]
        PS["projectsStore (Zustand)"]
        WS["workspaceStore (existing)"]
        PBS["pipelineBuilderStore (existing)"]
    end

    PNS -->|"highlight node"| WS
    PNS -->|"open pipeline"| PBS
    PS -->|"open in builder"| PBS
```

## Components and Interfaces

### 1. Project Navigator Components

#### `ProjectNavigatorIcon`
- Rendered conditionally in the AppShell right sidebar icon area (above Copilot icon)
- Visible only when `pathname === '/pipelines/builder'` AND `currentPipelineId !== null`
- Uses Material Symbols icon `account_tree` (folder-tree style)
- Clicking toggles the Project Navigator drawer open/closed

#### `ProjectNavigatorDrawer`
- Right-side sliding drawer matching Copilot drawer dimensions and animation
- Fixed position: `top: var(--topbar-height)`, `right: 0`, `bottom: 0`, `width: var(--copilot-width)`
- Contains: header (title + close button), search input, collapsible resource groups
- Closes on click-outside, close button, or Escape key

#### `ProjectNavigatorGroup`
- Collapsible section with header (group name + count badge)
- Click header to toggle expand/collapse
- Items filtered by search query from parent

#### `ProjectNavigatorItem`
- Individual resource item with name, status badge, and optional metadata
- Click handler dispatches navigation action based on resource type
- Pipeline items expand to show child nodes (source, transform, target)

### 2. Project Management Components

#### `ProjectsPage` (`/projects`)
- Page title "Projects" + "New Project" primary button
- `SearchFilterBar` with search input, status/owner/environment `SelectFilter` dropdowns, sort dropdown
- Project list rendered as card rows (matching existing resource list patterns)
- Each row: name, description (truncated), owner, environment badge, status badge, resource counts (icon + count), last updated, "Open" button, "..." overflow menu
- `Pagination` component at bottom

#### `CreateProjectModal`
- Modal using existing modal/dialog pattern
- Fields: Project Name (text), Description (textarea), Owner (select), Environment (select), Tags (tag input)
- Actions: Cancel, Create Project

#### `ProjectDetailPage` (`/projects/[id]`)
- Header: project name (H1), status badge, environment badge, owner, last updated
- Tab bar: Overview, Pipelines, Agents, Semantic Models, Data Sources, Settings
- Default tab: Overview

#### Tab Components
- `ProjectOverviewTab` — MetricCard summary cards + recent activity feed
- `ProjectPipelinesTab` — Pipeline list with "Open in Builder" button per row
- `ProjectAgentsTab` — Agent cards matching Agents Library style
- `ProjectSemanticModelsTab` — Semantic model cards matching Semantic Architect style
- `ProjectDataSourcesTab` — Data source list with name, type, connection status
- `ProjectSettingsTab` — Editable form (name, description, owner, environment, tags) + Save + danger actions (Archive, Delete)

#### `ResourceDrawer`
- Right-side drawer opened when clicking a resource item in detail tabs (agents, semantic models, data sources)
- Shows item details without navigating away from the Project Detail page
- Does NOT apply to pipelines (those use "Open in Builder" navigation)

### 3. Store Interfaces

#### `useProjectNavigatorStore`

```typescript
interface ProjectNavigatorState {
  isOpen: boolean;
  searchQuery: string;
  expandedGroups: Set<string>;
  highlightedItemId: string | null;
  expandedPipelineId: string | null;
}

interface ProjectNavigatorActions {
  open: () => void;
  close: () => void;
  toggle: () => void;
  setSearchQuery: (query: string) => void;
  toggleGroup: (groupId: string) => void;
  setHighlightedItem: (itemId: string | null) => void;
  setExpandedPipeline: (pipelineId: string | null) => void;
  reset: () => void;
}
```

Location: `frontend/stores/project-navigator-store.ts`

#### `useProjectsStore`

```typescript
interface ProjectsState extends BaseStoreState<Project> {
  filters: {
    status: string;
    owner: string;
    environment: string;
  };
  searchQuery: string;
  sortBy: 'lastUpdated' | 'nameAsc' | 'nameDesc' | 'mostResources';
  page: number;
  pageSize: number;
  activeTab: ProjectDetailTab;
  drawerItem: ResourceDrawerItem | null;
}

interface ProjectsActions extends BaseStoreActions<Project> {
  setFilter: (key: keyof ProjectsState['filters'], value: string) => void;
  setSearchQuery: (query: string) => void;
  setSortBy: (sort: ProjectsState['sortBy']) => void;
  setPage: (page: number) => void;
  setPageSize: (size: number) => void;
  setActiveTab: (tab: ProjectDetailTab) => void;
  openDrawer: (item: ResourceDrawerItem) => void;
  closeDrawer: () => void;
  archiveProject: (id: string) => Promise<void>;
}
```

Location: `frontend/stores/projects-store.ts`

### 4. AppShell Modifications

The AppShell component receives two additions:
1. A `ProjectNavigatorContext` provider wrapping the existing layout (alongside `CopilotContext` and `SideNavContext`)
2. Conditional rendering of `ProjectNavigatorIcon` in the right sidebar icon area
3. Conditional rendering of `ProjectNavigatorDrawer` as a sibling to `AICopilotDrawer`

The mutual exclusivity logic:
- `openProjectNavigator()` calls `setCopilotCollapsed(true)` then sets Project Navigator open
- `openCopilot()` calls Project Navigator store's `close()` then opens Copilot

### 5. Navigation Configuration Change

A single addition to `frontend/lib/navigation.ts`:

```typescript
// Insert before the Operations item (index 8, before SYSTEM_DIVIDER_INDEX)
{
  label: "Projects",
  icon: "folder_special",
  href: "/projects",
  section: "projects",
  resource: "projects.*",
  children: [
    { label: "All Projects", href: "/projects", resource: "projects.list" },
  ],
}
```

`SYSTEM_DIVIDER_INDEX` increments from 8 to 9 to account for the new item.

## Data Models

### Project

```typescript
interface Project {
  id: string;
  name: string;
  description: string;
  owner: string;
  environment: 'DEV' | 'STAGING' | 'PROD';
  status: 'Active' | 'Draft' | 'Archived';
  tags: string[];
  resources: {
    pipelines: number;
    agents: number;
    semanticModels: number;
    dataSources: number;
  };
  lastUpdated: string; // ISO timestamp or relative string
  createdAt: string;
}
```

### ProjectDetailTab

```typescript
type ProjectDetailTab = 'overview' | 'pipelines' | 'agents' | 'semantic-models' | 'data-sources' | 'settings';
```

### ResourceDrawerItem

```typescript
interface ResourceDrawerItem {
  type: 'agent' | 'semantic-model' | 'data-source';
  id: string;
  name: string;
  data: Record<string, unknown>;
}
```

### Project Navigator Mock Data Types

```typescript
interface NavigatorPipeline {
  id: string;
  name: string;
  status: 'ACTIVE' | 'DRAFT' | 'DEPRECATED';
  childNodes: NavigatorPipelineNode[];
}

interface NavigatorPipelineNode {
  id: string;
  name: string;
  type: 'source-table' | 'transform' | 'model';
  subtype?: string; // e.g., 'deduplication', 'null-handling'
}

interface NavigatorAgent {
  id: string;
  name: string;
  status: 'ACTIVE' | 'INACTIVE' | 'ERROR';
}

interface NavigatorAIModel {
  id: string;
  name: string;
}

interface NavigatorSemanticModel {
  id: string;
  name: string;
  version: string;
  status: 'ACTIVE' | 'DRAFT';
}

interface NavigatorDataSource {
  id: string;
  name: string;
  type: string; // 'PostgreSQL', 'Snowflake', 'MySQL'
}
```

### Mock Data Files

| File | Contents |
|---|---|
| `frontend/lib/mock/generators/project-navigator.ts` | Navigator pipelines (5), agents (6), AI models (6), semantic models (5), data sources (3) with child nodes |
| `frontend/lib/mock/generators/projects.ts` | 5 projects with metadata matching Requirement 25 |

Both files export typed arrays and are re-exported from `frontend/lib/mock/generators/index.ts`.


## Error Handling

### Project Navigator

| Scenario | Handling |
|---|---|
| Navigator opened on non-builder route | Icon not rendered; store `open()` is a no-op if not on builder route |
| Empty search results | Display "No matching resources" message within the panel body |
| Pipeline not found when clicking navigator item | Show toast notification "Pipeline not found" and do not navigate |
| Navigation to external page fails | Catch router error, show toast, keep navigator open |

### Project Management

| Scenario | Handling |
|---|---|
| Projects list fetch fails | Set `error` in store, display error banner with retry button |
| Project not found (detail page) | Redirect to `/projects` with toast "Project not found" |
| Create project with empty name | Disable "Create Project" button; show inline validation error |
| Create project with duplicate name | Mock client returns validation error; display field-level error on name input |
| Archive/Delete confirmation | Show `ConfirmDialog` before executing destructive actions |
| Settings save fails | Show error toast, keep form state for retry |

### General

- All error states use the existing toast notification pattern
- Loading states use the existing `LoadingSkeleton` component
- Network errors (mock client) surface via store `error` field and are displayed as banners


