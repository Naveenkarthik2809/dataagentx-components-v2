# Tasks

## Task 1: Create Reusable OverlayPanel Component
- [x] 1.1 Create `frontend/components/ui/overlay-panel.tsx` with glassmorphism backdrop, back button, Escape key dismissal, focus trap, and scrollable content area
- [x] 1.2 Use z-40 layering (below ConfirmDialog z-50), same glassmorphism pattern as ConfirmDialog (`bg-surface/[var(--glass-bg-opacity)] backdrop-blur-[var(--glass-blur)]`)
- [x] 1.3 Implement focus restore on close (save `document.activeElement` on open, restore on unmount)

## Task 2: Extend Mock Data and Create Stores
- [x] 2.1 Add `"webhook"` to `AgentTool.type` union in `frontend/lib/mock/generators/agents.ts`, add optional `auth`, `timeoutMs`, `tags` fields to `AgentTool` interface
- [x] 2.2 Add `AgentRun` interface and export `agentRuns` array (25+ entries) in `frontend/lib/mock/generators/agents.ts`
- [x] 2.3 Re-export `AgentRun` and `agentRuns` from `frontend/lib/mock/generators/index.ts`
- [x] 2.4 Create `frontend/stores/agent-runs-store.ts` following `BaseStoreState`/`BaseStoreActions` pattern
- [x] 2.5 Create `frontend/stores/tools-store.ts` following `BaseStoreState`/`BaseStoreActions` pattern for `AgentTool`

## Task 3: Extract Builder and Prompt Designer into Shared Form Components
- [x] 3.1 Create `frontend/components/agents/agent-builder-form.tsx` extracting the form content from `frontend/app/(authenticated)/agents/builder/page.tsx` into a reusable component with `onSuccess` callback prop
- [x] 3.2 Update `frontend/app/(authenticated)/agents/builder/page.tsx` to use the extracted `AgentBuilderForm` component (keeps route functional for direct links)
- [x] 3.3 Create `frontend/components/agents/prompt-designer-form.tsx` extracting the form content from `frontend/app/(authenticated)/agents/prompt-designer/page.tsx` into a reusable component with `onSuccess` callback prop
- [x] 3.4 Update `frontend/app/(authenticated)/agents/prompt-designer/page.tsx` to use the extracted `PromptDesignerForm` component (keeps route functional for direct links)

## Task 4: Relocate Agent Creation to Page Header with Builder Overlay
- [x] 4.1 Update `frontend/app/(authenticated)/agents/library/page.tsx`: replace heading with flex row containing "Agent Library" title and "New Agent" primary action button
- [x] 4.2 Remove `Fab` import and usage from the library page
- [x] 4.3 Add `useState<boolean>` for overlay visibility and render `OverlayPanel` with `AgentBuilderForm` as content, back label "Back to Library"

## Task 5: Relocate Prompt Creation to Page Header with Prompt Designer Overlay
- [x] 5.1 Update `frontend/app/(authenticated)/agents/prompts/page.tsx`: replace heading with flex row containing "Prompt Library" title and "New Prompt" primary action button
- [x] 5.2 Add overlay state and render `OverlayPanel` with `PromptDesignerForm` as content, back label "Back to Prompts"

## Task 6: Add Tool Creation to Page Header with New Tool Overlay
- [x] 6.1 Create `frontend/components/agents/new-tool-form.tsx` with fields: Tool Name, Type (MCP/FUNCTION/API/WEBHOOK), Description, Endpoint URL, Authentication (None/API Key/Bearer Token/OAuth2), Timeout ms (default 5000), Tags (multi-value)
- [x] 6.2 Implement type badge color matching (MCP=primary, FUNCTION=tertiary, API=secondary, WEBHOOK=surface-container-high)
- [x] 6.3 Wire form submission to prepend new tool to tools store data and call `onSuccess` callback
- [x] 6.4 Update `frontend/app/(authenticated)/agents/tools/page.tsx`: replace heading with flex row containing title and "New Tool" button, add overlay state and render `OverlayPanel` with `NewToolForm`

## Task 7: Remove Builder and Prompt Designer from Sidebar Navigation
- [x] 7.1 Remove `{ label: "Builder", href: "/agents/builder", resource: "agents.builder" }` from the Agents children array in `frontend/lib/navigation.ts`
- [x] 7.2 Remove `{ label: "Prompt Designer", href: "/agents/prompt-designer", resource: "agents.prompt-designer" }` from the Agents children array in `frontend/lib/navigation.ts`

## Task 8: Paginate Recent Agent Runs on Monitoring Page
- [x] 8.1 Update `frontend/app/(authenticated)/agents/monitoring/page.tsx`: replace inline `recentRuns` array with data from `agent-runs-store` or imported `agentRuns` mock data
- [x] 8.2 Add URL-based pagination state using `useUrlState` with default page size of 10
- [x] 8.3 Compute paginated slice of agent runs based on current page and page size
- [x] 8.4 Render the existing `Pagination` component below the runs list with page change and page size change handlers

## Task 9: End-to-End Mock Data Validation and Functional Flow
- [x] 9.1 Ensure all mock data (agents, agent runs, tools) is stored exclusively in `frontend/lib/mock/generators/` and re-exported from `frontend/lib/mock/generators/index.ts` — no inline mock arrays in page components or store files
- [x] 9.2 Verify the full Agent Library → "New Agent" → Builder Overlay → form submit flow works end-to-end with mock data (new agent appears in the library grid)
- [x] 9.3 Verify the full Prompt Library → "New Prompt" → Prompt Designer Overlay → form submit flow works end-to-end with mock data
- [x] 9.4 Verify the full Tools page → "New Tool" → New Tool Overlay → form submit flow works end-to-end with mock data (new tool prepended to the tools list)
- [x] 9.5 Verify the Monitoring page loads agent runs from the store (seeded from `frontend/lib/mock/generators/`), pagination renders correctly, and page/page-size changes display the correct data slices
- [x] 9.6 Confirm all Zustand stores (`agents-store`, `agent-runs-store`, `tools-store`) initialize their data from the mock generators directory and contain no hardcoded inline data
