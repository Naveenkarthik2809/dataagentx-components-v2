# Requirements Document

## Introduction

This document specifies a set of UI/UX enhancements for the DataAgentX Next.js frontend application. The enhancements span eight areas: a universal search bar, card styling refinements, text overflow fixes, a workspace switcher, header-to-sidebar item relocation, workspace highlighting, AI copilot drawer rebranding with model selection, and AI Models menu restructuring. Together these changes improve navigation efficiency, visual consistency, and feature discoverability across the application.

## Glossary

- **Top_Bar**: The fixed horizontal header component rendered at the top of all authenticated pages (`top-bar.tsx`).
- **Side_Nav**: The fixed vertical sidebar on the left side of the application that contains primary navigation items and a user profile card (`side-nav.tsx`).
- **App_Shell**: The root layout component that orchestrates the Top_Bar, Side_Nav, AI_Copilot_Drawer, and main content area (`app-shell.tsx`).
- **Search_Bar**: A text input component used for searching across application content.
- **Grid_Card**: A card component rendered in grid layouts across listing pages (e.g., `workspace-card.tsx`, `ai-model-card.tsx`, `agent-card.tsx`, `pipeline-card.tsx`).
- **Workspace_Switcher**: A dropdown component in the Top_Bar that allows users to switch between available workspaces.
- **Workspace_Store**: The Zustand store (`workspace-store.ts`) that manages workspace data including the list of all workspaces.
- **Workspace_Listing_Page**: The page at `/projects` that displays all workspaces in a grid layout.
- **Profile_Area**: The bottom section of the Side_Nav that displays the current user's avatar, name, and email.
- **Profile_Page**: A dedicated page accessible from the Profile_Area that consolidates theme switching, notifications, help, and profile management.
- **AI_Copilot_Drawer**: The right-side drawer panel (`ai-copilot-drawer.tsx`) that provides AI chat functionality.
- **Model_Selector**: A dropdown component within the AI_Copilot_Drawer chat input area that allows users to choose an AI model.
- **AI_Models_Store**: The Zustand store (`ai-models-store.ts`) that manages the list of registered AI models.
- **AI_Models_Sidebar**: A dedicated sidebar component for the AI Models section, following the same pattern as the Domain_Modeler_Sidebar.
- **Domain_Modeler_Sidebar**: The existing dedicated sidebar used by the Domain Models section (`domain-modeler-sidebar.tsx`).
- **Navigation_Config**: The navigation configuration file (`navigation.ts`) that defines all sidebar menu items and their hierarchy.
- **Active_Workspace**: The workspace currently selected in the Workspace_Switcher, persisted in the Workspace_Store.

## Requirements

### Requirement 1: Universal Search Bar

**User Story:** As a user, I want a centered search bar in the header, so that I can quickly search across the application from any page.

#### Acceptance Criteria

1. THE Top_Bar SHALL render the Search_Bar horizontally centered between the left section label and the right action icons.
2. THE Search_Bar SHALL span a minimum width of 320 pixels and a maximum width of 480 pixels on viewports wider than 1024 pixels.
3. WHEN the viewport width is 1024 pixels or narrower, THE Search_Bar SHALL be hidden from the Top_Bar.
4. WHEN a user focuses the Search_Bar, THE Search_Bar SHALL display a visible focus indicator by changing the bottom border color to the primary theme color.
5. THE Search_Bar SHALL display a search icon on the left side and placeholder text reading "Search…".

### Requirement 2: Reduced Card Description Length and Shadow Intensity

**User Story:** As a user, I want shorter card descriptions and softer shadows on grid cards, so that listing pages appear cleaner and less visually heavy.

#### Acceptance Criteria

1. THE Grid_Card description text SHALL be clamped to a maximum of two lines using CSS line-clamp.
2. THE Grid_Card SHALL use a reduced shadow intensity compared to the current `shadow-brutalist` class, applying a softer shadow variant.
3. THE Grid_Card hover effect SHALL retain the translate transform but use the same reduced shadow intensity.
4. WHEN a Grid_Card description exceeds two lines, THE Grid_Card SHALL truncate the text with an ellipsis.

### Requirement 3: Text Overflow Handling in Grid Cards

**User Story:** As a user, I want text in grid cards to be properly truncated when it overflows, so that card layouts remain consistent and readable.

#### Acceptance Criteria

1. THE Grid_Card title text SHALL use the CSS `break-words` property and be clamped to a maximum of two lines.
2. THE Grid_Card description text SHALL use the CSS `line-clamp-2` utility to limit display to two lines with ellipsis truncation.
3. THE Grid_Card badge and metadata text SHALL use the CSS `truncate` utility to prevent horizontal overflow.
4. WHEN a Grid_Card contains long text in any field, THE Grid_Card layout SHALL maintain its fixed dimensions without expanding.

### Requirement 4: Workspace Switcher in Header

**User Story:** As a user, I want a workspace switcher in the header, so that I can quickly switch between workspaces without navigating to the workspace listing page.

#### Acceptance Criteria

1. THE Top_Bar SHALL render the Workspace_Switcher to the left of the centered Search_Bar.
2. THE Workspace_Switcher SHALL load the list of available workspaces from the Workspace_Store.
3. WHEN the user clicks the Workspace_Switcher, THE Workspace_Switcher SHALL display a dropdown listing all workspaces by name.
4. WHEN the user selects a workspace from the dropdown, THE Workspace_Store SHALL update the Active_Workspace to the selected workspace.
5. THE Workspace_Switcher SHALL display the name of the Active_Workspace when the dropdown is closed.
6. IF no Active_Workspace is set, THEN THE Workspace_Switcher SHALL default to the first workspace in the Workspace_Store list.
7. THE Workspace_Store SHALL persist the Active_Workspace identifier across page refreshes using the existing Zustand persist middleware.

### Requirement 5: Relocate Header Actions to Sidebar Profile Area

**User Story:** As a user, I want the theme switch, notifications, help, and profile actions consolidated in the sidebar profile area, so that the header is cleaner and all personal settings are accessible from one location.

#### Acceptance Criteria

1. THE Top_Bar SHALL remove the theme toggle button, notifications button, help button, and user avatar dropdown from its right section.
2. THE Side_Nav Profile_Area SHALL display the user avatar as a clickable element.
3. WHEN the user clicks the avatar in the Profile_Area, THE App_Shell SHALL navigate to the Profile_Page.
4. THE Profile_Page SHALL display the following items as a list: Theme Switch, Notifications, Help, Profile Settings, and Logout.
5. THE Profile_Page SHALL render the theme toggle as a functional switch that toggles between light and dark modes.
6. WHEN the Side_Nav is in collapsed state, THE Profile_Area SHALL display only the user avatar as a clickable icon that navigates to the Profile_Page.

### Requirement 6: Highlight Active Workspace on Listing Page

**User Story:** As a user, I want the currently selected workspace highlighted on the workspace listing page, so that I can easily identify which workspace is active.

#### Acceptance Criteria

1. WHEN the Workspace_Listing_Page renders, THE Grid_Card for the Active_Workspace SHALL display a visible highlight border using the primary theme color.
2. THE Grid_Card for the Active_Workspace SHALL display a label reading "Active" positioned in the top-right area of the card.
3. WHEN no Active_Workspace is set in the Workspace_Store, THE Workspace_Listing_Page SHALL render all Grid_Cards without highlight styling.
4. WHEN the user changes the Active_Workspace via the Workspace_Switcher, THE Workspace_Listing_Page SHALL update the highlight to reflect the newly selected workspace.

### Requirement 7: AI Copilot Drawer Rebranding and Model Selector

**User Story:** As a user, I want the AI Copilot drawer rebranded to "DataAgentX AI" with a model selector in the chat input, so that I can choose which AI model to use for my queries.

#### Acceptance Criteria

1. THE AI_Copilot_Drawer header title SHALL display "DataAgentX AI" instead of "AI Copilot".
2. THE AI_Copilot_Drawer collapsed icon aria-label SHALL read "Open DataAgentX AI" instead of "Open AI Copilot".
3. THE AI_Copilot_Drawer chat input area SHALL render a Model_Selector dropdown adjacent to the text input.
4. THE Model_Selector SHALL load the list of available AI models from the AI_Models_Store.
5. WHEN the user opens the Model_Selector, THE Model_Selector SHALL display all models from the AI_Models_Store with their name and provider.
6. WHEN the user selects a model from the Model_Selector, THE AI_Copilot_Drawer SHALL display the selected model name near the chat input.
7. IF the AI_Models_Store contains no models, THEN THE Model_Selector SHALL display a disabled state with the text "No models available".

### Requirement 8: Model Selector Text Overflow and Multi-line Chat Input

**User Story:** As a user, I want the model selector name to be truncated when it's too long and the chat input to support multi-line text, so that the chat input area remains usable regardless of model name length and I can compose longer messages.

#### Acceptance Criteria

1. THE Model_Selector button text SHALL be constrained to a maximum width and truncated with an ellipsis when the model name exceeds the available space.
2. THE Model_Selector SHALL have a fixed maximum width so that it does not overlap with the chat text input or the send button.
3. THE AI_Copilot_Drawer chat input SHALL use a `<textarea>` element instead of an `<input>` element to support multi-line text entry.
4. THE chat textarea SHALL auto-expand vertically as the user types additional lines, up to a maximum height.
5. THE chat textarea SHALL start at a single-line height and grow to a maximum of 5 lines before scrolling.
6. THE send button SHALL remain visible and non-overlapping at all times, regardless of model name length or textarea height.

### Requirement 9: AI Models Menu Restructuring

**User Story:** As a user, I want AI Models Registry and AI Models Evaluations grouped under a single "AI Models" menu in the sidebar system category, so that AI model management is organized in a dedicated section with its own sidebar.

#### Acceptance Criteria

1. THE Navigation_Config SHALL define a new navigation item labeled "AI Models" with icon "model_training" under the system category section.
2. THE Navigation_Config "AI Models" item SHALL contain two child items: "Registry" linking to `/ai-models/registry` and "Evaluation" linking to `/ai-models/evaluation`.
3. THE Navigation_Config SHALL remove the "AI Registry" and "AI Evaluation" entries from the Agents sidebar navigation items.
4. WHEN the user navigates to any `/ai-models/*` route, THE App_Shell SHALL display the AI_Models_Sidebar instead of the default Side_Nav.
5. THE AI_Models_Sidebar SHALL follow the same layout pattern as the Domain_Modeler_Sidebar, including a back button, branding block, and navigation items for Registry and Evaluation.
6. THE AI_Models_Sidebar SHALL display a "New Model" button when on the Registry page and a "New Benchmark" button when on the Evaluation page.
