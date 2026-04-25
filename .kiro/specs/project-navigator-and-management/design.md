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


## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Drawer Mutual Exclusivity

*For any* sequence of open/close actions on the Project Navigator and Copilot drawers, at most one drawer SHALL be open at any given time. If the Project Navigator is opened while the Copilot is open, the Copilot must be closed first, and vice versa.

**Validates: Requirements 3.1, 3.2**

### Property 2: Navigator Search Filtering Correctness

*For any* set of navigator resource items and any search query string, the filtered results SHALL contain exactly those items whose names include the query (case-insensitive), and groups with zero matching items SHALL be hidden.

**Validates: Requirements 4.2, 4.3**

### Property 3: Group Count Badge Accuracy

*For any* set of navigator resource items grouped by type, the count badge displayed on each group header SHALL equal the number of items in that group.

**Validates: Requirements 5.2**

### Property 4: Status Badge Style Mapping

*For any* resource item with a status value (ACTIVE, DRAFT, DEPRECATED, INACTIVE, ERROR), the rendered status badge SHALL use the correct style: ACTIVE → green, DRAFT → amber, DEPRECATED/INACTIVE → grey, ERROR → red.

**Validates: Requirements 5.4**

### Property 5: Pipeline Child Node Label Format

*For any* pipeline child node with a name and type, the rendered label SHALL follow the format "[name] — [TYPE_LABEL]" where TYPE_LABEL is "SOURCE TABLE" for source-table nodes, the transform subtype (uppercased) for transform nodes, and "TARGET TABLE" for model/target nodes.

**Validates: Requirements 6.6**

### Property 6: Navigator State Persistence Round-Trip

*For any* sequence of group expand/collapse and item highlight actions in the Project Navigator, closing and reopening the panel within the same session SHALL restore the identical expanded groups and highlighted item state.

**Validates: Requirements 11.2**

### Property 7: Projects Page Search Filtering

*For any* set of projects and any search query string, the filtered project list SHALL contain exactly those projects whose name or description includes the query (case-insensitive).

**Validates: Requirements 15.2**

### Property 8: Project List Row Completeness

*For any* project in the list, the rendered row SHALL contain the project name, description (truncated), owner, environment badge, status badge, resource counts (pipelines, agents, semantic models as icon + count), last updated timestamp, an "Open" button, and an overflow menu.

**Validates: Requirements 15.5**

### Property 9: Project Detail Metadata Rendering

*For any* project, the Project Detail page SHALL render the project name as an H1 heading, the correct status badge, environment badge, owner, last updated timestamp, and the Overview tab SHALL display MetricCard components with resource counts matching the project's actual resource counts.

**Validates: Requirements 17.2, 18.1**

### Property 10: Tab Resource Row Completeness

*For any* pipeline in the Pipelines tab, the row SHALL contain name, type, version, status, and last updated. *For any* data source in the Data Sources tab, the row SHALL contain source name, type, and connection status.

**Validates: Requirements 19.1, 22.1**

### Property 11: Create Project Adds to List

*For any* valid project form data (non-empty name, valid owner, valid environment), submitting the Create Project form SHALL increase the project list length by one and the new project SHALL appear in the list with the submitted name, owner, and environment.

**Validates: Requirements 16.5**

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

## Testing Strategy

### Unit Tests (Example-Based)

Unit tests cover specific scenarios, edge cases, and integration points:

- **Conditional rendering**: Verify Project Navigator icon appears/disappears based on route and pipeline selection state (Requirements 1.1–1.4)
- **Toggle behavior**: Verify open/close/toggle interactions for both drawers (Requirements 2.1–2.5)
- **Navigation actions**: Verify clicking navigator items triggers correct router navigation (Requirements 6.3, 7.2, 8.2, 9.2, 10.2)
- **Mock data content**: Verify specific mock data items are rendered (Requirements 6.1, 7.1, 8.1, 9.1, 10.1, 25.2)
- **Modal interactions**: Verify create project modal open/close/submit flow (Requirements 16.1, 16.4)
- **Tab defaults**: Verify Project Detail page defaults to Overview tab (Requirement 17.4)
- **Resource drawer**: Verify clicking resource items opens drawer without navigation (Requirements 24.1, 24.2)

### Property-Based Tests

Property-based tests verify universal properties across generated inputs. Each test runs a minimum of 100 iterations.

| Property | Test Description | Tag |
|---|---|---|
| Property 1 | Generate random sequences of drawer open/close actions, assert at most one drawer open | Feature: project-navigator-and-management, Property 1: Drawer Mutual Exclusivity |
| Property 2 | Generate random item lists + search queries, assert filter correctness | Feature: project-navigator-and-management, Property 2: Navigator Search Filtering Correctness |
| Property 3 | Generate random item counts per group, assert badge matches count | Feature: project-navigator-and-management, Property 3: Group Count Badge Accuracy |
| Property 4 | Generate items with random statuses, assert correct badge style class | Feature: project-navigator-and-management, Property 4: Status Badge Style Mapping |
| Property 5 | Generate child nodes with random names/types, assert label format | Feature: project-navigator-and-management, Property 5: Pipeline Child Node Label Format |
| Property 6 | Generate random expand/highlight actions, close/reopen, assert state preserved | Feature: project-navigator-and-management, Property 6: Navigator State Persistence Round-Trip |
| Property 7 | Generate random projects + queries, assert search filter correctness | Feature: project-navigator-and-management, Property 7: Projects Page Search Filtering |
| Property 8 | Generate random projects, assert all required fields in rendered row | Feature: project-navigator-and-management, Property 8: Project List Row Completeness |
| Property 9 | Generate random projects, assert detail page renders all metadata + correct metric values | Feature: project-navigator-and-management, Property 9: Project Detail Metadata Rendering |
| Property 10 | Generate random pipelines/data sources, assert tab rows contain all required fields | Feature: project-navigator-and-management, Property 10: Tab Resource Row Completeness |
| Property 11 | Generate random valid form data, submit, assert list grows by one with correct data | Feature: project-navigator-and-management, Property 11: Create Project Adds to List |

### PBT Library

Use `fast-check` (already available in the project's test ecosystem via Vitest) for property-based testing. Each property test is configured with `{ numRuns: 100 }` minimum.

### Integration Tests

- End-to-end flow: Create project → navigate to detail → switch tabs → open resource drawer → close drawer
- Pipeline Builder integration: Open navigator → click pipeline → verify canvas loads → click child node → verify node highlighted
- Mutual exclusivity: Open Copilot → open Navigator → verify Copilot closed → open Copilot → verify Navigator closed
