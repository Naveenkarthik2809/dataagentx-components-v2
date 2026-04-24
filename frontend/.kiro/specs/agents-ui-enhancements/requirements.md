# Requirements Document

## Introduction

This feature delivers four targeted UI/UX enhancements to the Agents section of the DataAgentX application. The changes relocate creation actions from floating buttons and separate routes into inline header buttons with consistent overlay panels, and add pagination to the monitoring page. All changes are frontend-only, use existing design tokens and components, and must remain dark-mode compatible.

## Glossary

- **Agent_Library_Page**: The page at `/agents/library` that displays agent cards in a paginated grid.
- **Builder_Overlay**: A full-page overlay panel that renders the Agent Builder form on top of the Agent Library page without navigating to a separate route.
- **Prompt_Library_Page**: The page at `/agents/prompts` that displays prompt templates in a data table.
- **Prompt_Designer_Overlay**: A full-page overlay panel that renders the Prompt Designer form on top of the Prompt Library page without navigating to a separate route.
- **Tools_Page**: The page at `/agents/tools` that displays tool and MCP binding records in a data table.
- **New_Tool_Overlay**: A full-page overlay panel that renders the New Tool creation form on top of the Tools page without navigating to a separate route.
- **Monitoring_Page**: The page at `/agents/monitoring` that displays agent run metrics and a list of recent agent runs.
- **Overlay_Panel**: A reusable full-page overlay component that renders content on top of the current page using the existing glassmorphism pattern from ConfirmDialog, with a back button in the top-left corner.
- **Back_Button**: A navigation element within an Overlay Panel consisting of a left-arrow icon and a text label that closes the overlay and returns to the underlying page.
- **Sidebar_Navigation**: The persistent left-side navigation defined in `frontend/lib/navigation.ts` and rendered by the SideNav component.
- **Fab_Component**: The existing floating action button component at `frontend/components/ui/fab.tsx` that renders a fixed-position button in the bottom-right corner.
- **Pagination_Component**: The existing pagination component at `frontend/components/ui/pagination.tsx` that provides page navigation and page-size selection.
- **Agents_Pages**: All pages under the `/agents/*` route segment: Library, Builder, Prompts, Prompt Designer, Tools, RAG, and Monitoring.
- **Mock_Data_Store**: A Zustand store that holds mock agent run data in a dedicated file, separate from page components.

## Requirements

### Requirement 1: Relocate Agent Creation Action to Page Header

**User Story:** As a user on the Agent Library page, I want a "New Agent" button aligned with the page title, so that the creation action is discoverable and consistent with other page headers.

#### Acceptance Criteria

1. WHEN the Agent_Library_Page renders, THE Agent_Library_Page SHALL display a "New Agent" button in the same row as the "Agent Library" heading, aligned to the right side of that row.
2. WHEN the Agent_Library_Page renders, THE Agent_Library_Page SHALL NOT render the Fab_Component for agent creation.
3. WHEN the "New Agent" button is clicked, THE Agent_Library_Page SHALL display the Builder_Overlay on top of the library content without performing a route navigation.
4. THE "New Agent" button SHALL use the same primary action styling as existing primary buttons in the application (bg-primary, text-on-primary, shadow-brutalist, uppercase tracking).

### Requirement 2: Builder Overlay Panel

**User Story:** As a user creating a new agent, I want the Builder form to appear as an overlay on the Library page, so that I stay in context and can return easily.

#### Acceptance Criteria

1. WHEN the Builder_Overlay is open, THE Builder_Overlay SHALL render the same form layout and styling as the existing Agent Builder page at `/agents/builder`.
2. WHEN the Builder_Overlay is open, THE Builder_Overlay SHALL display a Back_Button in the top-left corner with a left-arrow icon and the label "Back to Library".
3. WHEN the Back_Button in the Builder_Overlay is clicked, THE Builder_Overlay SHALL close and return the user to the Agent_Library_Page content.
4. THE Builder_Overlay SHALL use the same glassmorphism background and z-index layering pattern as the existing ConfirmDialog component.
5. WHILE the Builder_Overlay is open, THE Builder_Overlay SHALL be dismissible by pressing the Escape key.

### Requirement 3: Relocate Prompt Creation Action to Page Header

**User Story:** As a user on the Prompt Library page, I want a "New Prompt" button aligned with the page title, so that prompt creation is accessible without a separate navigation item.

#### Acceptance Criteria

1. WHEN the Prompt_Library_Page renders, THE Prompt_Library_Page SHALL display a "New Prompt" button in the same row as the "Prompt Library" heading, aligned to the right side of that row.
2. WHEN the "New Prompt" button is clicked, THE Prompt_Library_Page SHALL display the Prompt_Designer_Overlay on top of the prompts content without performing a route navigation.
3. THE "New Prompt" button SHALL use the same primary action styling as the "New Agent" button defined in Requirement 1.

### Requirement 4: Prompt Designer Overlay Panel

**User Story:** As a user designing a new prompt, I want the Prompt Designer to appear as an overlay on the Prompts page, so that I stay in context and can return easily.

#### Acceptance Criteria

1. WHEN the Prompt_Designer_Overlay is open, THE Prompt_Designer_Overlay SHALL render the same template editor layout and styling as the existing Prompt Designer page at `/agents/prompt-designer`.
2. WHEN the Prompt_Designer_Overlay is open, THE Prompt_Designer_Overlay SHALL display a Back_Button in the top-left corner with a left-arrow icon and the label "Back to Prompts".
3. WHEN the Back_Button in the Prompt_Designer_Overlay is clicked, THE Prompt_Designer_Overlay SHALL close and return the user to the Prompt_Library_Page content.
4. THE Prompt_Designer_Overlay SHALL use the same overlay pattern (glassmorphism background, z-index layering, Escape key dismissal) as the Builder_Overlay defined in Requirement 2.

### Requirement 5: Remove Prompt Designer from Sidebar Navigation

**User Story:** As a user, I want the Prompt Designer accessible only through the overlay, so that the sidebar navigation is not cluttered with a redundant entry.

#### Acceptance Criteria

1. THE Sidebar_Navigation SHALL NOT include a "Prompt Designer" child item under the Agents section.
2. THE Sidebar_Navigation SHALL NOT include a "Builder" child item under the Agents section (since the Builder is now accessed via overlay from the Library page).
3. WHEN a user navigates to `/agents/prompt-designer` directly, THE application SHALL still render the Prompt Designer page (existing route remains functional for bookmarks and direct links).
4. WHEN a user navigates to `/agents/builder` directly, THE application SHALL still render the Agent Builder page (existing route remains functional for bookmarks and direct links).

### Requirement 6: Add Tool Creation Action to Page Header

**User Story:** As a user on the Tools page, I want a "New Tool" button aligned with the page title, so that I can create new tool bindings without leaving the page.

#### Acceptance Criteria

1. WHEN the Tools_Page renders, THE Tools_Page SHALL display a "New Tool" button in the same row as the "Tool & MCP Bindings" heading, aligned to the right side of that row.
2. WHEN the "New Tool" button is clicked, THE Tools_Page SHALL display the New_Tool_Overlay on top of the tools content without performing a route navigation.
3. THE "New Tool" button SHALL use the same primary action styling as the "New Agent" button defined in Requirement 1.

### Requirement 7: New Tool Overlay Form

**User Story:** As a user creating a new tool binding, I want a structured creation form in an overlay, so that I can define tool properties without navigating away from the Tools page.

#### Acceptance Criteria

1. WHEN the New_Tool_Overlay is open, THE New_Tool_Overlay SHALL display a form with the following fields: Tool Name (text input), Type (select with options MCP, FUNCTION, API, WEBHOOK), Description (textarea), Endpoint URL (text input), Authentication (select with options None, API Key, Bearer Token, OAuth2), Timeout ms (number input with default value 5000), and Tags (multi-value text input).
2. WHEN the Type field value is selected, THE New_Tool_Overlay SHALL display the selected type with a colored badge matching the existing type badge styling: MCP uses primary color, FUNCTION uses tertiary color, API uses secondary color, and WEBHOOK uses surface-container-high with on-surface-variant text.
3. WHEN the "Create Tool" primary action button is clicked with valid field values, THE New_Tool_Overlay SHALL prepend the new tool entry to the beginning of the tools mock data array and close the overlay.
4. WHEN the "Cancel" secondary action button is clicked, THE New_Tool_Overlay SHALL close without modifying the tools data.
5. THE New_Tool_Overlay SHALL display a Back_Button in the top-left corner with a left-arrow icon and the label "Back to Tools".
6. THE New_Tool_Overlay SHALL use the same overlay pattern (glassmorphism background, z-index layering, Escape key dismissal) as the Builder_Overlay defined in Requirement 2.

### Requirement 8: Paginate Recent Agent Runs on Monitoring Page

**User Story:** As a user monitoring agent activity, I want the Recent Agent Runs list to be paginated, so that I can browse through a large number of runs without excessive scrolling.

#### Acceptance Criteria

1. THE Mock_Data_Store SHALL contain at least 25 agent run entries stored in a dedicated Zustand store file separate from the Monitoring_Page component.
2. WHEN the Monitoring_Page renders, THE Monitoring_Page SHALL display the first page of agent runs with a default page size of 10.
3. WHEN the user changes the page using the Pagination_Component, THE Monitoring_Page SHALL display the corresponding slice of agent run entries.
4. WHEN the user changes the page size using the Pagination_Component, THE Monitoring_Page SHALL reset to page 1 and display the corresponding number of entries.
5. THE Monitoring_Page SHALL use the existing Pagination_Component for page navigation and page-size selection.

### Requirement 9: Mock Data and State Management for Agents Flows

**User Story:** As a developer, I want all Agents section mock data and state to follow the same separation pattern used by other sections, so that the codebase remains consistent and maintainable.

#### Acceptance Criteria

1. THE agent run mock data SHALL be defined in the existing mock generators directory (`frontend/lib/mock/generators/`) following the same pattern as other generator files (e.g., `operations.ts`, `pipelines.ts`).
2. THE agent tools mock data (including the new WEBHOOK type) SHALL be managed through a Zustand store in `frontend/stores/` following the same `BaseStoreState`/`BaseStoreActions` pattern as the existing `agents-store.ts`.
3. THE agent run entries SHALL be managed through a Zustand store in `frontend/stores/` following the same `BaseStoreState`/`BaseStoreActions` pattern as other existing stores.
4. THE mock data generators index file (`frontend/lib/mock/generators/index.ts`) SHALL re-export any new agent-related mock data so it is accessible via the standard `@/lib/mock/generators` import path.
5. ALL new mock data arrays and Zustand stores SHALL be frontend-only with no backend dependencies.

### Requirement 10: Consistent Overlay Pattern

**User Story:** As a developer, I want all three overlay panels (Builder, Prompt Designer, New Tool) to share a consistent visual and interaction pattern, so that the UI is predictable and maintainable.

#### Acceptance Criteria

1. THE Builder_Overlay, Prompt_Designer_Overlay, and New_Tool_Overlay SHALL use the same glassmorphism background overlay styling derived from the ConfirmDialog component pattern.
2. THE Builder_Overlay, Prompt_Designer_Overlay, and New_Tool_Overlay SHALL each render a Back_Button in the same position (top-left corner) with the same icon (left-arrow) and consistent label format ("Back to [Page Name]").
3. THE Builder_Overlay, Prompt_Designer_Overlay, and New_Tool_Overlay SHALL each be dismissible by pressing the Escape key.
4. THE Builder_Overlay, Prompt_Designer_Overlay, and New_Tool_Overlay SHALL use the same z-index layering to appear above page content but below any subsequently opened ConfirmDialog.

### Requirement 11: No New External Dependencies

**User Story:** As a developer, I want the implementation to use only existing packages and design tokens, so that the bundle size and design system remain stable.

#### Acceptance Criteria

1. THE implementation SHALL NOT introduce new npm packages to the project.
2. THE implementation SHALL NOT introduce new CSS custom properties or design token values beyond those already defined in `globals.css`.
3. THE implementation SHALL NOT introduce new color values beyond those already defined in the existing design token set.
4. THE implementation SHALL NOT modify existing route definitions or the global AppShell layout structure (except for removing sidebar navigation items as specified in Requirement 5).
