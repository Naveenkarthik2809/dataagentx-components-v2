# Design Document: Pipeline Canvas UI Enhancements

## Overview

This design covers five UI enhancements to the pipeline workspace: a collapsible pipeline sidebar, an agent chat sidebar, improved canvas dot grid visibility, a schema browser panel, and repositioning all sidebars to the right side. These changes improve workspace usability by maximizing canvas area, providing AI assistance in-context, improving visual orientation, enabling schema exploration, and creating a consistent right-side panel layout.

The implementation builds on the existing Zustand-based state management (`useWorkspaceStore`), the Material Design 3 token system, and the brutalist shadow design language already established in the codebase.

## Architecture

### High-Level Layout (After Enhancement)

```mermaid
graph LR
    subgraph Viewport
        direction TB
        TopBar[WorkspaceTopBar - full width]
        subgraph MainArea[Main Content Area]
            direction LR
            Canvas[Pipeline Canvas - flex-1]
            subgraph RightPanels[Right Side Panels]
                direction TB
                PipelineSidebar[Pipeline Sidebar - collapsible]
                AgentChat[Agent Chat Sidebar]
                NodeSidebar[Node Sidebar - 480px]
                Inspector[Inspector Panel - 320px]
                SchemaBrowser[Schema Browser]
            end
        end
    end
```

### Component Hierarchy

```
WorkspaceLayout
├── WorkspaceTopBar (full width, fixed top)
│   ├── Row 1: Main topbar (pipeline name, controls, actions)
│   └── Row 2: Node-type toolbar + "Schemas" button + Agent Chat button
└── MainContent (flex row)
    ├── PipelineCanvas (flex-1, grows to fill)
    └── RightPanelStack (flex row, right side)
        ├── PipelineSidebar (collapsible: 56px | 240px)
        ├── AgentChatSidebar (360px, conditional)
        ├── NodeSidebar (480px, conditional)
        ├── InspectorPanel (320px, conditional)
        └── SchemaBrowserPanel (360px, conditional)
```

### State Management Strategy

All new UI state is managed in the existing `useWorkspaceStore` Zustand store, following the established pattern. A separate `useAgentChatStore` is introduced for chat-specific state (messages, model selection) to keep concerns separated.

## Components and Interfaces

### 1. Collapsible Pipeline Sidebar

**File:** `frontend/components/pipelines/pipeline-sidebar.tsx` (modified)

The existing `PipelineSidebar` component is enhanced with collapse/expand functionality.

```typescript
// New state in useWorkspaceStore
interface PipelineSidebarState {
  pipelineSidebarCollapsed: boolean;
  togglePipelineSidebar: () => void;
  setPipelineSidebarCollapsed: (collapsed: boolean) => void;
}
```

**Behavior:**
- Collapsed width: `56px` (icon + padding)
- Expanded width: `240px` (current `var(--sidenav-width)`)
- Toggle button: chevron icon at the bottom of the sidebar
- Transition: `transition-all duration-200 ease-in-out` on width
- Persistence: state stored in `localStorage` under key `pipeline-sidebar-collapsed`
- Tooltips: native `title` attribute on collapsed nav items (lightweight, no extra dependency)

**Layout change:** The sidebar moves from `fixed left-0` to a flex child on the right side of the main content area, using `border-l` instead of `border-r`.

### 2. Agent Chat Sidebar

**File:** `frontend/components/pipeline-workspace/agent-chat-sidebar.tsx` (new)

**Store:** `frontend/stores/agent-chat-store.ts` (new)

```typescript
// agent-chat-store.ts
interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
}

interface AgentChatState {
  isOpen: boolean;
  messages: ChatMessage[];
  activeModelId: string | null;
  inputValue: string;
}

interface AgentChatActions {
  openChat: () => void;
  closeChat: () => void;
  toggleChat: () => void;
  sendMessage: (content: string) => void;
  setActiveModel: (modelId: string) => void;
  setInputValue: (value: string) => void;
  clearMessages: () => void;
}
```

**Component structure:**
```
AgentChatSidebar (360px, border-l)
├── Header (title + close button)
├── ModelSelector (dropdown at top)
│   └── Populated from aiModels filtered by type === "llm"
├── MessageHistory (flex-1, overflow-y-auto)
│   └── ChatMessage[] (user messages right-aligned, assistant left-aligned)
└── InputArea (sticky bottom)
    ├── TextInput (multiline)
    └── SendButton
```

**Model selector:** Filters `aiModels` from `@/lib/mock/generators` to show only `type === "llm"` models. Defaults to the first LLM model in the list (GPT-4o). Displays `name` and `provider` in the dropdown.

**TopBar integration:** A new "Agent" button is added to the right section of Row 1 in `WorkspaceTopBar`, using the `smart_toy` Material icon.

### 3. Canvas Dot Grid Visibility Enhancement

**File:** `frontend/app/globals.css` (modified)

Current implementation:
```css
.canvas-dot-grid {
  background-image: radial-gradient(circle, var(--color-outline-variant) 1px, transparent 1px);
  background-size: 24px 24px;
}
```

Enhanced implementation:
```css
.canvas-dot-grid {
  background-image: radial-gradient(circle, var(--color-on-surface-variant) 1.5px, transparent 1.5px);
  background-size: 24px 24px;
}
```

**Changes:**
- Dot radius: `1px` → `1.5px` (50% larger, still subtle)
- Color token: `--color-outline-variant` → `--color-on-surface-variant` (higher contrast in both themes)
- Grid spacing: preserved at `24px 24px`

The `--color-on-surface-variant` token provides better contrast against both the Alabaster (light) and Obsidian (dark) surface backgrounds while remaining non-distracting.

### 4. Schema Browser Panel

**File:** `frontend/components/pipeline-workspace/schema-browser-panel.tsx` (new)

**Integration:** Opens via a new `"schemas"` value added to the `SidebarTab` type, triggered from a "Schemas" button in the node-type toolbar row.

```typescript
// Extended SidebarTab type
export type SidebarTab =
  | "source" | "transform" | "prepare" | "join" | "parse"
  | "rules" | "report" | "target" | "source-target"
  | "semantic-models" | "domain-models" | "test" | "snapshot"
  | "custom" | "ai-transform" | "browse"
  | "schemas"; // NEW

// Schema tree data types
interface SchemaTreeNode {
  id: string;
  name: string;
  type: "schema" | "tables-folder" | "views-folder" | "table" | "view";
  children?: SchemaTreeNode[];
  expanded?: boolean;
}

interface SchemaBrowserState {
  schemaTree: SchemaTreeNode[];
  expandedNodes: Set<string>;
  searchQuery: string;
  contextMenuTarget: string | null;
  creatingSchema: boolean;
  newSchemaName: string;
}
```

**Component structure:**
```
SchemaBrowserPanel (rendered inside NodeSidebar when sidebarTab === "schemas")
├── Header ("Schema Browser" + close button)
├── SearchInput (filter by name)
├── TreeView
│   ├── SchemaNode (expandable, e.g., "PUBLIC")
│   │   ├── TablesFolder (expandable)
│   │   │   ├── TableItem ("ENGINEERING_METRICS")
│   │   │   └── TableItem ("TEAM")
│   │   └── ViewsFolder (expandable)
│   │       └── ViewItem ("ACTIVE_USERS")
│   └── SchemaNode ("INFORMATION_SCHEMA")
│       └── ...
├── ContextMenu (positioned absolutely)
│   └── "Create Schema" action
└── InlineInput (for new schema name, shown conditionally)
```

**Mock data:** Uses existing `DatabaseSchema` / `SchemaInfo` / `TableInfo` types from `frontend/lib/pipeline-workspace/types.ts`. A new mock data file provides sample schema tree data.

**Search/filter:** Case-insensitive substring match against node names. When filtering, parent nodes remain visible if any descendant matches.

### 5. Reposition Sidebars to Right Side

**Layout changes:**

| Component | Before | After |
|-----------|--------|-------|
| PipelineSidebar | Fixed left, `border-r` | Flex child right, `border-l` |
| AgentChatSidebar | N/A (new) | Flex child right, `border-l` |
| NodeSidebar | Right side, `border-l` | Right side, `border-l` (unchanged) |
| InspectorPanel | Right side, `border-l` | Right side, `border-l` (unchanged) |
| SchemaBrowser | N/A (new) | Right side via NodeSidebar |
| WorkspaceTopBar | Full width | Full width (unchanged) |
| Canvas controls | `bottom-3 left-3` | `bottom-3 left-3` (relative to canvas, unchanged) |

**Implementation approach:**

The workspace layout changes from:
```
[PipelineSidebar (fixed left)] [TopBar + Canvas + RightPanels]
```
To:
```
[TopBar (full width)]
[Canvas (flex-1)] [RightPanelStack]
```

The `PipelineSidebar` is no longer `fixed` positioned. Instead, it becomes a flex child in the right panel stack. The page layout that previously used `pl-[var(--sidenav-width)]` to offset for the fixed sidebar will remove that padding.

**Panel stacking order (right to left from viewport edge):**
1. PipelineSidebar (always visible, collapsible)
2. AgentChatSidebar (conditional)
3. NodeSidebar OR InspectorPanel OR SchemaBrowser (mutually exclusive, conditional)

Canvas controls remain at `bottom-3 left-3` which is relative to the canvas container (not the viewport), so they naturally avoid overlapping sidebars.

## Data Models

### Agent Chat Store

```typescript
// frontend/stores/agent-chat-store.ts
import { create } from "zustand";
import { aiModels } from "@/lib/mock/generators";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
}

interface AgentChatStore {
  // State
  isOpen: boolean;
  messages: ChatMessage[];
  activeModelId: string | null;
  inputValue: string;

  // Actions
  openChat: () => void;
  closeChat: () => void;
  toggleChat: () => void;
  sendMessage: (content: string) => void;
  setActiveModel: (modelId: string) => void;
  setInputValue: (value: string) => void;
  clearMessages: () => void;
}
```

### Schema Browser Mock Data

```typescript
// frontend/lib/pipeline-workspace/mock/mock-schema-browser.ts
import type { SchemaTreeNode } from "./types";

export const mockSchemaTree: SchemaTreeNode[] = [
  {
    id: "schema-public",
    name: "PUBLIC",
    type: "schema",
    children: [
      {
        id: "public-tables",
        name: "Tables",
        type: "tables-folder",
        children: [
          { id: "tbl-engineering-metrics", name: "ENGINEERING_METRICS", type: "table" },
          { id: "tbl-issue-type", name: "ISSUE_TYPE", type: "table" },
          { id: "tbl-team", name: "TEAM", type: "table" },
          { id: "tbl-sprint", name: "SPRINT", type: "table" },
        ],
      },
      {
        id: "public-views",
        name: "Views",
        type: "views-folder",
        children: [
          { id: "view-active-users", name: "ACTIVE_USERS", type: "view" },
          { id: "view-monthly-summary", name: "MONTHLY_SUMMARY", type: "view" },
        ],
      },
    ],
  },
  {
    id: "schema-information",
    name: "INFORMATION_SCHEMA",
    type: "schema",
    children: [
      {
        id: "info-tables",
        name: "Tables",
        type: "tables-folder",
        children: [
          { id: "tbl-columns", name: "COLUMNS", type: "table" },
          { id: "tbl-schemata", name: "SCHEMATA", type: "table" },
          { id: "tbl-tables", name: "TABLES", type: "table" },
        ],
      },
      {
        id: "info-views",
        name: "Views",
        type: "views-folder",
        children: [],
      },
    ],
  },
];
```

### Extended Workspace Store State

```typescript
// Additions to useWorkspaceStore
interface WorkspaceStateAdditions {
  pipelineSidebarCollapsed: boolean;
}

interface WorkspaceActionsAdditions {
  togglePipelineSidebar: () => void;
  setPipelineSidebarCollapsed: (collapsed: boolean) => void;
}
```

### Schema Browser Types

```typescript
// Added to frontend/lib/pipeline-workspace/types.ts
export interface SchemaTreeNode {
  id: string;
  name: string;
  type: "schema" | "tables-folder" | "views-folder" | "table" | "view";
  children?: SchemaTreeNode[];
}
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Sidebar toggle is an involution

*For any* initial sidebar collapsed state (true or false), toggling the sidebar twice should return it to the original state.

**Validates: Requirements 1.1**

### Property 2: Sidebar state persistence round-trip

*For any* sidebar collapsed state (true or false), persisting the state to localStorage and then reading it back should produce the same value.

**Validates: Requirements 1.6**

### Property 3: Message submission appends to history

*For any* non-empty message string, submitting it to the agent chat should result in the message history length increasing by one, and the last message in the history should have `role: "user"` and `content` equal to the submitted string.

**Validates: Requirements 2.5**

### Property 4: Model selector contains all LLM models

*For any* list of AI models, the model selector options should contain exactly those models where `type === "llm"`, each displaying the model's name and provider.

**Validates: Requirements 2.9**

### Property 5: Model selection updates active model

*For any* model ID from the available LLM models list, calling `setActiveModel(id)` should result in `activeModelId` equaling that ID.

**Validates: Requirements 2.10**

### Property 6: Schema tree renders all schemas as top-level nodes

*For any* list of schema objects, the Schema Browser should render exactly one top-level expandable node per schema, with the node's label matching the schema name.

**Validates: Requirements 4.3**

### Property 7: Schema folder expansion shows all children

*For any* schema tree node of type "tables-folder" or "views-folder" with N children, expanding that folder should display exactly N child items with names matching the children's names.

**Validates: Requirements 4.5, 4.6**

### Property 8: Schema search filter returns only matching items

*For any* search query string and schema tree data, the filtered tree should only display items whose names contain the search string (case-insensitive), plus their ancestor nodes needed to maintain tree structure.

**Validates: Requirements 4.12**

### Property 9: Canvas width adjusts for open panels

*For any* combination of open right-side panels (pipeline sidebar collapsed/expanded, agent chat open/closed, node sidebar open/closed, inspector open/closed), the canvas available width should equal the container width minus the sum of all open panel widths.

**Validates: Requirements 5.5**

## Error Handling

| Scenario | Handling |
|----------|----------|
| Agent chat message submission with empty/whitespace input | Prevent submission, keep input focused |
| Model selector fails to load models | Show "No models available" in dropdown, disable send |
| Schema browser tree data unavailable | Show empty state with "No schemas found" message |
| Schema search yields no results | Show "No matching items" message |
| Create schema with empty name | Prevent creation, show inline validation |
| Create schema with duplicate name | Show inline error "Schema already exists" |
| localStorage unavailable for sidebar persistence | Fall back to default expanded state, no error shown |
| Multiple panels exceed viewport width | Allow horizontal overflow with min-width on canvas (prevents canvas from collapsing to 0) |

## Testing Strategy

### Property-Based Tests

**Library:** `fast-check` (already compatible with the project's Jest/Vitest setup)

**Configuration:** Minimum 100 iterations per property test.

Each correctness property maps to a single property-based test:

| Property | Test File | What's Generated |
|----------|-----------|-----------------|
| 1: Toggle involution | `agent-chat-store.test.ts` | Random boolean initial states |
| 2: Persistence round-trip | `workspace-store.test.ts` | Random boolean values |
| 3: Message submission | `agent-chat-store.test.ts` | Random non-empty strings |
| 4: LLM model filtering | `agent-chat-sidebar.test.ts` | Random arrays of AiModel objects with varying types |
| 5: Model selection | `agent-chat-store.test.ts` | Random model IDs from generated lists |
| 6: Schema tree rendering | `schema-browser-panel.test.ts` | Random arrays of schema names |
| 7: Folder expansion | `schema-browser-panel.test.ts` | Random tree structures with varying child counts |
| 8: Search filter | `schema-browser-panel.test.ts` | Random search strings + random tree data |
| 9: Canvas width | `workspace-layout.test.ts` | Random combinations of panel open/closed states |

**Tag format:** `Feature: pipeline-canvas-ui-enhancements, Property {N}: {title}`

### Unit Tests (Example-Based)

- PipelineSidebar renders collapsed state (icons only, no labels)
- PipelineSidebar renders expanded state (icons + labels)
- PipelineSidebar tooltip appears on hover in collapsed state
- AgentChatSidebar opens when topbar button clicked
- AgentChatSidebar closes when close button clicked
- AgentChatSidebar defaults to first LLM model
- Canvas dot grid CSS has 1.5px radius and 24px spacing
- Schema Browser opens via toolbar "Schemas" button
- Schema Browser context menu shows "Create Schema" on Tables folder
- Schema Browser inline input appears on "Create Schema" action
- All sidebars render on right side with `border-l`
- WorkspaceTopBar spans full viewport width

### Integration Tests

- Full workspace layout renders correctly with all panels closed
- Opening agent chat + pipeline sidebar simultaneously adjusts canvas
- Schema browser search filters tree in real-time
- Sidebar collapse state persists across simulated navigation
