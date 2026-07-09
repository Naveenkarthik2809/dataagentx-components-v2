# Requirements Document

## Introduction

This document defines the requirements for the DataAgentX Frontend POC — a proof-of-concept implementation of the full DataAgentX frontend platform. The POC implements real Keycloak OIDC authentication while using mock data services for all backend API calls. All 65 pages across 10 sections render with mock data, providing a fully navigable application shell with sidebar, topbar, AI copilot drawer, theme support, and shared UI components. The POC is containerized with Docker and connects to Keycloak running in the root docker-compose.

The tech stack is: Next.js 16 (App Router, Turbopack), React 19, TypeScript 5.9, Tailwind CSS 4, shadcn/ui (restyled to the Stitch Brutalist design tokens), Keycloak for OIDC auth, Zustand for state management, React Hook Form + Zod for validation, TanStack Table for data tables, next-themes for theming, and Sonner for toasts.

The visual design follows the "Brutalist Curator" design system defined in the Stitch HTML prototypes at `frontend/designs/stitch/`. Two theme variants exist: Alabaster (light) and Obsidian (dark). The design language is characterized by 0px border-radii, hard-edged brutalist shadows, Space Grotesk + Manrope typography, a Material Design 3 tonal color system, Material Symbols Outlined icons, and a three-column layout (SideNav, main content, AI Copilot Drawer). All dimensions, colors, font sizes, spacing, and shadows MUST be expressed as design tokens (CSS custom properties or Tailwind theme values) — no hardcoded pixel values, hex colors, or magic numbers in component code.

This POC is scoped from the full platform spec at `frontend/.kiro/specs/dataagentx-frontend-platform/requirements.md`.

## Glossary

- **App_Shell**: The root layout component that wraps all authenticated pages, providing the three-column layout (SideNav, main content, AI Copilot Drawer), topbar, breadcrumbs, theme toggle, and provider composition per the Stitch HTML prototypes
- **Auth_Provider**: The Keycloak OIDC authentication context provider managing tokens, user identity, and session lifecycle
- **Mock_API_Client**: The mock API client layer that returns static/generated data wrapped in the ApiEnvelope format, replacing real backend calls for the POC
- **Middleware**: The Next.js middleware that intercepts route requests for authentication and role-based access control
- **Zustand_Store**: A client-side state management store (one global for auth/workspace, one per platform section) using the Zustand library, populated with mock data
- **Theme_Provider**: The next-themes wrapper providing Alabaster (light) and Obsidian (dark) theme support via CSS custom properties mapped from the Stitch design tokens
- **URL_State_Hook**: The useUrlState hook that synchronizes component state with URL query parameters for deep linking
- **Data_Table**: The reusable table component wrapping TanStack Table with brutalist styling (all radii, colors, spacing from tokens), pagination, sorting, filtering, row selection, and empty state rendering per the Stitch Source Explorer pattern
- **Search_Filter**: The reusable search and filter bar component with bottom-border-only inputs per the Stitch input pattern, supporting text search, select, multi-select, and date-range filters
- **Toast_Provider**: The Sonner-based notification system for success, error, warning, info, and loading toasts
- **Confirm_Dialog**: The accessible confirmation dialog using glassmorphism overlay per the Stitch design, with all radii and colors from theme tokens
- **Code_Editor**: The Monaco-based code editor component with JetBrains Mono font, supporting Python, SQL, JSON, YAML, and JavaScript per the Stitch Pipeline Code Editor pattern
- **Skip_Nav**: The skip-to-content accessibility link rendered as the first focusable element on every page
- **Storage_Utility**: The SSR-safe localStorage/sessionStorage wrapper with Zod validation on read
- **Mock_Data_Service**: The service layer that generates and returns realistic mock data for all domain types, matching the API envelope format
- **StatusBadge**: A shared component that displays status with both color and icon text (e.g., check_circle for Healthy, sync spinning for Syncing, error for Failed) per the Stitch source card pattern, using token-based chip styling
- **MetricCard**: A shared component with brutalist shadow, displaying a metric value in `font-headline` display size, label in uppercase tracking-widest `font-label`, trend indicator, and optional sparkline — all sizes and colors from theme tokens
- **Breadcrumb_Nav**: The breadcrumb navigation component using uppercase tracking-widest `font-label` style per the Stitch topbar pattern
- **AI_Copilot_Drawer**: The fixed right-side panel with glassmorphism background, context-aware AI assistant, suggested queries, and chat input per the Stitch AI Copilot pattern — width defined as a layout token
- **SideNav**: The fixed left sidebar with DataAgentX branding, section navigation using Material Symbols Outlined icons, active state with left border in `primary` color and `surface-dim` background, and user profile card at bottom — width defined as a layout token
- **Brutalist_Shadow**: The signature box-shadow pattern defined as a CSS utility token: hard-edged offset shadow for Alabaster, ambient glow for Obsidian
- **Canvas_Dot_Grid**: The dot-grid background pattern defined as a CSS utility, used for builder/canvas pages (pipeline builder, relationship builder, lineage explorer)

## Design System Reference

The implementation SHALL faithfully reproduce the visual design from the Stitch HTML prototypes located at `frontend/designs/stitch/stitch/`. Each section folder contains `code.html` files that serve as the pixel-reference for the corresponding Next.js page. The two DESIGN.md files define the creative direction:

- **Alabaster (Light):** `frontend/designs/stitch/stitch/nexloom_alabaster/DESIGN.md` — "The Brutalist Gallery" with off-white surfaces, hard-edged shadows, 0px radii
- **Obsidian (Dark):** `frontend/designs/stitch/stitch/nexloom_obsidian/DESIGN.md` — "The Brutalist Curator" with deep dark surfaces, ambient glows, tonal layering

### Stitch-to-Page Mapping

| Route | Stitch Reference |
|---|---|
| /overview/welcome | `01_overview/welcome_intent_desktop/code.html` |
| /overview/dashboard | `01_overview/nexloom_alabaster_data_ai_platform/code.html` |
| /overview/workspace-setup | `01_overview/workspace_setup_desktop/code.html` |
| /overview/connect-source | `01_overview/connect_source_desktop/code.html` |
| /data/sources | `02_data/source_explorer_desktop/code.html` |
| /data/sources/[id] | `02_data/source_detail_view_desktop/code.html` |
| /data/destinations | `02_data/destination_explorer_desktop/code.html` |
| /data/marketplace | `02_data/connector_marketplace_desktop/code.html` |
| /data/preview | `02_data/data_preview_profiling_desktop/code.html` |
| /data/sync | `02_data/sync_configuration_desktop/code.html` |
| /data/export | `02_data/export_delivery_setup_desktop/code.html` |
| /models/objects | `03_models/object_library_desktop/code.html` |
| /models/objects/builder | `03_models/object_builder_desktop/code.html` |
| /models/relationships | `03_models/relationship_builder_desktop_1/code.html` (light), `_2/code.html` (dark) |
| /models/schema | `03_models/schema_versioning_diff_desktop_1/code.html` (light), `_2/code.html` (dark) |
| /models/contracts | `03_models/data_contracts_validation_desktop_1/code.html` (light), `_2/code.html` (dark) |
| /models/semantic | `03_models/semantic_explorer_desktop_1/code.html` (light), `_2/code.html` (dark) |
| /models/lineage | `03_models/lineage_explorer/code.html` |
| /pipelines/dashboard | `04_pipelines/pipeline_dashboard_desktop/code.html` |
| /pipelines/builder | `04_pipelines/visual_pipeline_builder_desktop/code.html` |
| /pipelines/code | `04_pipelines/code_editor_desktop/code.html` |
| /pipelines/serializer | _(no Stitch prototype — follow code editor styling conventions)_ |
| /pipelines/executor | `04_pipelines/run_debug_console_desktop/code.html` |
| /pipelines/validation | `04_pipelines/validation_testing_desktop/code.html` |
| /pipelines/scheduling | `04_pipelines/scheduling_triggers_desktop/code.html` |
| /pipelines/auto-generate | `04_pipelines/auto_generated_pipeline_desktop/code.html` |
| /pipelines/runs | `04_pipelines/pipeline_runs_log/code.html` |
| /pipelines/console | _(no Stitch prototype — follow run/debug console styling conventions)_ |
| /agents/library | `05_agents/agent_library_desktop/code.html` |
| /agents/builder | `05_agents/agent_builder_desktop/code.html` |
| /agents/prompts | `05_agents/prompt_library_desktop/code.html` |
| /agents/prompt-designer | `05_agents/prompt_logic_designer_desktop/code.html` |
| /agents/rag | `05_agents/rag_context_manager_desktop/code.html` |
| /agents/tools | `05_agents/tool_mcp_binding_desktop/code.html` |
| /agents/monitoring | `05_agents/agent_run_monitoring_desktop/code.html` |
| /ai-models/registry | `06_ai_models/model_registry_desktop/code.html` |
| /ai-models/evaluation | `06_ai_models/evaluation_dashboard_desktop/code.html` |
| /ai-models/runtime | `06_ai_models/runtime_manager_desktop/code.html` |
| /ai-models/runtime/register | `06_ai_models/runtime_registration/code.html` |
| /reports/explorer | `07_reports/report_explorer_desktop/code.html` |
| /reports/builder | `07_reports/report_builder_desktop/code.html` |
| /reports/dashboards | `07_reports/dashboard_builder_desktop/code.html` |
| /reports/scheduled | `07_reports/scheduled_reports_desktop/code.html` |
| /reports/insights | `07_reports/ai_insights_panel_desktop/code.html` |
| /rules/library | `08_rules/rule_library_desktop/code.html` |
| /rules/builder | `08_rules/rule_builder_desktop/code.html` |
| /rules/attachments | `08_rules/rule_attachments_desktop/code.html` |
| /rules/monitoring | `08_rules/rule_monitoring_desktop/code.html` |
| /rules/policies | `08_rules/policy_management_desktop/code.html` |
| /rules/governance | `08_rules/policy_governance_desktop/code.html` |
| /rules/simulation | `08_rules/simulation_testing_desktop/code.html` |
| /operations/dashboard | `09_operations/system_overview_dashboard/code.html` |
| /operations/agent-runs | `09_operations/agent_runs_monitor/code.html` |
| /operations/alerts | `09_operations/alerts_incidents/code.html` |
| /operations/performance | `09_operations/cost_performance_analytics/code.html` |
| /operations/usage | `09_operations/usage_cost_monitoring_desktop/code.html` |
| /admin/users | `10_admin/user_role_management/code.html` |
| /admin/workspaces | `10_admin/workspace_management/code.html` |
| /admin/audit | `10_admin/audit_logs/code.html` |
| /admin/security | `10_admin/security_secrets/code.html` |
| /admin/billing | `10_admin/billing_usage/code.html` |


## Requirements

### Requirement 1: Design System Tokens and Tailwind Configuration

**User Story:** As a frontend developer, I want the Tailwind CSS configuration to exactly match the Stitch design tokens, so that all components render identically to the HTML prototypes without any hardcoded values in component code.

#### Acceptance Criteria

1. THE App_Shell SHALL configure Tailwind CSS 4 with the complete Alabaster (light) color token set as CSS custom properties on `:root`, mapping every color from the Stitch Tailwind config including all `surface-*`, `on-surface-*`, `primary-*`, `secondary-*`, `tertiary-*`, `error-*`, `outline-*`, `inverse-*`, and `surface-tint` tokens. The exact hex values SHALL be taken from the Stitch HTML `tailwind.config` objects (e.g., `frontend/designs/stitch/stitch/01_overview/nexloom_alabaster_data_ai_platform/code.html`)
2. THE App_Shell SHALL configure the Obsidian (dark) theme token set as `.dark` class overrides on the same CSS custom properties, with values taken from the Stitch Obsidian DESIGN.md and dark-variant HTML files
3. THE App_Shell SHALL set all border-radius tokens to `0px` by default (`DEFAULT`, `sm`, `md`, `lg`, `xl`) with only `full: "9999px"` preserved for status indicator dots, matching the Stitch `borderRadius` config
4. THE App_Shell SHALL configure font family tokens: `--font-headline` (Space Grotesk), `--font-body` (Manrope), `--font-label` (Manrope), and `--font-mono` (JetBrains Mono), loaded via `next/font` or Google Fonts
5. THE App_Shell SHALL define a typography scale as Tailwind theme tokens matching the Stitch DESIGN.md: `display-lg` (3.5rem), `headline-lg`, `headline-md` (1.75rem), `title-md` (1.125rem), `body-lg`, `body-md`, `label-md` (0.75rem), `label-sm` — with associated font-family, font-weight, letter-spacing, and line-height values
6. THE App_Shell SHALL define layout dimension tokens as CSS custom properties: `--sidenav-width`, `--sidenav-collapsed-width`, `--topbar-height`, `--copilot-width`, `--content-padding` — so that no hardcoded pixel widths appear in component code
7. THE App_Shell SHALL define spacing scale tokens matching the Stitch DESIGN.md spacing scale (base unit 8px / 2.75rem increments) as Tailwind `spacing` extensions
8. THE App_Shell SHALL define shadow tokens as CSS custom properties: `--shadow-brutalist` (hard-edged offset for Alabaster), `--shadow-brutalist-left`, `--shadow-ambient` (soft glow for Obsidian), `--shadow-error` (error-tinted brutalist) — switching automatically between Alabaster and Obsidian via the `.dark` class
9. THE App_Shell SHALL define glassmorphism tokens: `--glass-bg-opacity` (80% Alabaster, 60% Obsidian), `--glass-blur` (20px) as CSS custom properties
10. THE App_Shell SHALL define the canvas dot-grid background pattern as a reusable CSS utility class `.canvas-dot-grid` using `outline-variant` token color for dots
11. THE App_Shell SHALL load Material Symbols Outlined as the icon font with variable font settings (`FILL 0, wght 400, GRAD 0, opsz 24`) and provide a reusable Icon component
12. THE App_Shell SHALL set the default body font to `var(--font-body)` and text selection colors to `primary-container` background with `on-primary` text
13. THE App_Shell SHALL override all shadcn/ui component styles to use the design system tokens (0px radii, Stitch color tokens, `font-headline` for headings) — no shadcn defaults shall leak through
14. ALL component code SHALL reference only Tailwind theme classes and CSS custom property tokens. Hardcoded hex colors (e.g., `#F8F9FA`), pixel values (e.g., `w-64`, `w-80`, `h-16`), and raw font-size values are PROHIBITED in component files — they must be expressed as named tokens

### Requirement 2: Keycloak OIDC Authentication

**User Story:** As a platform user, I want to authenticate via Keycloak OIDC, so that my identity is verified and my session is securely managed against a real Keycloak instance.

#### Acceptance Criteria

1. WHEN a user navigates to a protected route without a valid token, THE Middleware SHALL redirect the user to the /login page with the original URL preserved as a return URL
2. WHEN a user completes Keycloak OIDC login, THE Auth_Provider SHALL exchange the authorization code for access, refresh, and ID tokens and store them in httpOnly cookies
3. WHEN a user has a valid access token, THE Middleware SHALL decode the JWT, extract user roles, and inject user context into request headers for server components
4. WHEN an access token expires, THE Auth_Provider SHALL attempt to refresh the session using the refresh token before making the next request
5. IF the refresh token is invalid or expired, THEN THE Auth_Provider SHALL terminate the session, clear all stored tokens, and redirect the user to the /login page
6. WHEN a user initiates logout, THE Auth_Provider SHALL terminate the Keycloak session, reset all auth state to defaults, and redirect to the /login page
7. THE Middleware SHALL allow public routes (/login, /callback, /_next, /favicon.ico) to pass through without authentication checks

### Requirement 3: Dynamic Role-Based Access Control (Keycloak-Driven)

**User Story:** As a platform administrator, I want granular role-based access control on every section, page, and action across the platform — with all roles and permissions managed dynamically in Keycloak — so that each user only sees and does what their assigned permissions allow, and permission changes take effect without frontend redeployment.

#### Acceptance Criteria

1. ALL roles and permissions SHALL be defined and managed in Keycloak. The frontend SHALL NOT contain any hardcoded permission matrix, role-to-permission mapping, or static role definitions. The frontend is a pure consumer of whatever permissions the Keycloak JWT provides
2. THE Auth_Provider SHALL extract the user's roles from the Keycloak JWT `realm_access.roles` claim and resource-level permissions from the `resource_access.{clientId}.roles` claim (where `{clientId}` is the `NEXT_PUBLIC_KEYCLOAK_CLIENT_ID`)
3. Keycloak resource-level permissions SHALL follow the convention `{resource}:{action}` (e.g., `data.sources:view`, `pipelines.builder:edit`, `admin.users:delete`, `agents.library:create`). Resources are `{section}.{page}` identifiers and actions are `view`, `create`, `edit`, `delete`, `execute`, and `export`
4. THE Auth_Provider SHALL expose a `hasRole(role: string): boolean` function that checks the user's `realm_access.roles` array
5. THE Auth_Provider SHALL expose a `hasPermission(resource: string, action: string): boolean` function that checks whether `{resource}:{action}` exists in the user's `resource_access.{clientId}.roles` array, OR whether the user has a wildcard permission like `{section}.*:{action}` or `*:*` (superadmin)
6. WHEN the Middleware intercepts a route request, THE Middleware SHALL resolve the route to a resource identifier (e.g., `/data/sources` → `data.sources`), check the JWT's resource permissions for the `view` action on that resource, and redirect to `/overview/dashboard` if the user lacks the `{resource}:view` permission
7. WHEN rendering navigation items, THE SideNav SHALL hide any section where the user lacks `view` permission on any page within that section, and hide any sub-page where the user lacks `{resource}:view` for that specific page
8. WHEN rendering action buttons (create, edit, delete, sync, execute, export, deploy), THE App_Shell SHALL check `hasPermission(resource, action)` and either hide the button or render it as disabled with a tooltip "Insufficient permissions" when the user lacks the required permission
9. WHEN a user without the required permission attempts a mock API action (create, update, delete), THE Mock_API_Client SHALL return a simulated HTTP 403 response and THE Toast_Provider SHALL display an "Access Denied" toast
10. THE Mock_API_Client SHALL include the Bearer access token in the Authorization header of every mock API request to validate token presence
11. THE App_Shell SHALL provide a reusable `<PermissionGate resource={string} action={string}>` component that conditionally renders its children only if the current user has the specified permission, with an optional `fallback` prop for disabled/hidden states
12. THE App_Shell SHALL provide a reusable `usePermission(resource: string, action: string): boolean` hook that returns the permission check result for use in imperative logic
13. WHEN a user has no `view` permission on any page within a section, THE SideNav SHALL hide the entire section navigation item
14. FOR the POC, THE Mock_Data_Service SHALL generate a mock Keycloak JWT payload that includes realistic `realm_access.roles` and `resource_access.{clientId}.roles` arrays, so that the RBAC system can be tested with different permission sets by switching the mock user profile
15. THE Auth_Provider SHALL re-evaluate permissions whenever the access token is refreshed, so that permission changes made in Keycloak take effect on the next token refresh without requiring a full logout/login cycle
16. THE App_Shell SHALL treat the absence of a specific permission as "denied" (deny-by-default). Only explicitly granted `{resource}:{action}` permissions in the JWT allow access

### Requirement 4: Mock API Client and Response Envelope

**User Story:** As a frontend developer, I want a mock API client that returns data in the same envelope format as the real backend, so that switching to real APIs later requires minimal changes.

#### Acceptance Criteria

1. THE Mock_API_Client SHALL return all responses wrapped in an ApiEnvelope with fields: success (boolean), data (typed payload), message (string), and optional meta (pagination metadata)
2. WHEN a mock endpoint is called with valid parameters, THE Mock_API_Client SHALL return a response with success=true and the corresponding mock data in the data field
3. WHEN a mock endpoint is called with parameters that simulate an error, THE Mock_API_Client SHALL return a response with success=false and a descriptive error message
4. THE Mock_API_Client SHALL simulate network latency with a configurable delay (default 200ms-500ms) to provide realistic loading state behavior
5. THE Mock_API_Client SHALL support pagination parameters (page, pageSize) and return correct meta fields (totalCount, totalPages, currentPage)
6. THE Mock_API_Client SHALL share the same TypeScript interface as the real API_Client so that swapping implementations requires only changing the import path
7. THE Mock_API_Client SHALL set the Content-Type header to application/json for all POST and PUT requests
8. THE Mock_API_Client SHALL include the /api/v1/ version prefix in the base URL for all requests to match the real API contract

### Requirement 5: Zustand State Management with Mock Data

**User Story:** As a frontend developer, I want Zustand stores that manage loading, error, and data states populated from mock services, so that the UI behaves identically to a real backend integration.

#### Acceptance Criteria

1. WHEN a Zustand_Store fetch action begins, THE Zustand_Store SHALL set the corresponding loading flag to true
2. WHEN a Zustand_Store fetch action completes successfully, THE Zustand_Store SHALL set the loading flag to false and populate the data array from the mock API response
3. IF a Zustand_Store fetch action fails, THEN THE Zustand_Store SHALL set the loading flag to false, set the error field with the error message, and leave the data array unchanged
4. WHEN a Zustand_Store delete action is called, THE Zustand_Store SHALL remove the item from the local array and clear the selectedItem if it matches the deleted ID
5. WHEN a Zustand_Store reset action is called, THE Zustand_Store SHALL restore all state fields to their initial default values
6. THE Zustand_Store SHALL provide one global store for auth and workspace context and one store per platform section (data, models, pipelines, agents, ai-models, reports, rules, operations, admin)

### Requirement 6: Form Validation with Zod

**User Story:** As a platform user, I want immediate feedback on form input errors, so that I can correct mistakes before submission.

#### Acceptance Criteria

1. THE App_Shell SHALL validate all form inputs against Zod schemas before allowing submission via React Hook Form
2. WHEN a form field fails Zod validation, THE App_Shell SHALL display the field-level error message adjacent to the invalid field using the Stitch input error pattern (error text in `text-error` below the bottom-border input)
3. WHEN the Mock_API_Client returns a simulated HTTP 400 with field-level error details, THE App_Shell SHALL map each server error to the corresponding form field using form.setError
4. WHEN a form submission fails due to a non-field error, THE Toast_Provider SHALL display an error toast with the error message
5. WHEN a form submission fails, THE App_Shell SHALL retain all user-entered data in the form fields
6. THE App_Shell SHALL validate source creation inputs against createSourceSchema requiring a non-empty name (max 100 chars), a valid connector type, and a non-empty config object
7. THE App_Shell SHALL validate pipeline inputs against pipelineSchema requiring a non-empty name (max 200 chars) and optional description (max 1000 chars)
8. THE App_Shell SHALL validate agent inputs against agentSchema requiring a non-empty name, a valid UUID for modelId, temperature between 0 and 2, maxTokens between 1 and 128000, and topP between 0 and 1
9. THE App_Shell SHALL validate rule inputs against ruleSchema requiring a non-empty name, a valid rule type, priority between 0 and 1000, at least one condition, and at least one action
10. ALL form inputs SHALL use the Stitch input pattern: bottom-border-only (2px) using `outline` color, `surface-container-low` background, transitioning to `primary` border on focus, with `font-body` text

### Requirement 7: Theme Support (Alabaster & Obsidian)

**User Story:** As a platform user, I want to switch between Alabaster (light), Obsidian (dark), and system-preferred themes, so that I can use the platform comfortably in any lighting condition.

#### Acceptance Criteria

1. THE Theme_Provider SHALL support three theme modes: Alabaster (light), Obsidian (dark), and system (follows OS preference)
2. WHEN the user selects a theme, THE Theme_Provider SHALL persist the preference to localStorage under the key "dataagentx-theme"
3. WHEN the application loads, THE Theme_Provider SHALL restore the previously selected theme from localStorage
4. THE Theme_Provider SHALL apply the theme using the `class` strategy on the HTML element (`<html class="light">` or `<html class="dark">`) so that Tailwind dark: variants work natively, matching the Stitch HTML pattern
5. THE App_Shell SHALL define all Alabaster colors as CSS custom properties on `:root` and all Obsidian colors as overrides on `.dark`, following the exact token values from the Stitch Tailwind configs
6. THE App_Shell SHALL reference only CSS custom property tokens via Tailwind classes and never use hardcoded color values
7. IN Alabaster mode, THE App_Shell SHALL use the `--shadow-brutalist` token (hard-edged offset shadow) per the Stitch Alabaster DESIGN.md
8. IN Obsidian mode, THE App_Shell SHALL use the `--shadow-ambient` token (soft glow shadow) per the Stitch Obsidian DESIGN.md
9. THE App_Shell SHALL apply the "Glass & Gradient" pattern for floating elements using the `--glass-bg-opacity` and `--glass-blur` tokens, which automatically switch between Alabaster and Obsidian values via the `.dark` class

### Requirement 8: URL State Synchronization and Deep Linking

**User Story:** As a platform user, I want filters, pagination, sorting, and tab selections to be reflected in the URL, so that I can share links, bookmark views, and use browser back/forward navigation.

#### Acceptance Criteria

1. WHEN a user changes a filter, page, sort, or tab on a page that uses URL_State_Hook, THE URL_State_Hook SHALL update the URL query parameters via router.replace without creating a new history entry
2. WHEN a user refreshes the page, THE URL_State_Hook SHALL restore the exact same view state from the URL query parameters
3. WHEN a URL query parameter is missing, THE URL_State_Hook SHALL fall back to the default value defined in the Zod schema
4. WHEN a URL query parameter contains an invalid value, THE URL_State_Hook SHALL fall back to the default value defined in the Zod schema
5. WHEN rapid state updates occur, THE URL_State_Hook SHALL debounce URL updates at 150ms to prevent URL thrashing
6. WHEN the user navigates using browser back/forward buttons, THE URL_State_Hook SHALL restore the previous URL state correctly

### Requirement 9: App Shell, SideNav, TopBar, and AI Copilot Drawer

**User Story:** As a platform user, I want a consistent three-column application shell with sidebar navigation, topbar, and AI copilot drawer matching the Stitch prototypes, so that I can navigate the platform efficiently.

#### Acceptance Criteria

1. THE App_Shell SHALL render a three-column fixed layout: SideNav (width from `--sidenav-width` token), main content area (fluid center, padded using layout tokens), and AI_Copilot_Drawer (width from `--copilot-width` token), exactly matching the Stitch HTML prototype structure
2. THE SideNav SHALL render the "DataAgentX" brand using `font-headline` at the `headline-md` type scale at the top with an edition subtitle using `font-label` at the `label-sm` type scale
3. THE SideNav SHALL render navigation items for all 10 platform sections using Material Symbols Outlined icons: Overview (dashboard), Data (database), Models (account_tree/model_training), Pipelines (hub/account_tree), Agents (smart_toy), AI Models (psychology), Reports (assessment), Rules (rule), Operations (settings_applications), Admin (admin_panel_settings)
4. THE SideNav SHALL style the active navigation item with `bg-surface-dim text-primary` and a left border in `primary` color, and inactive items with `text-on-surface` at reduced opacity with `hover:bg-surface-container-low`, matching the Stitch active state pattern
5. THE SideNav SHALL render a "System" section divider label using `font-label` at `label-sm` scale in uppercase with wide tracking and reduced opacity, separating the main sections from Operations and Admin
6. THE SideNav SHALL render a user profile card at the bottom with initials avatar (square, `bg-primary text-on-primary`), user name, and workspace name, matching the Stitch user card pattern
7. THE SideNav SHALL support collapsing to `--sidenav-collapsed-width` and expanding to `--sidenav-width`, persisting the collapsed state to localStorage
8. THE SideNav SHALL render in a collapsed state on mobile viewports (below the `md` breakpoint)
9. THE TopBar SHALL render as a fixed header (height from `--topbar-height` token) with glassmorphism background using `--glass-bg-opacity` and `--glass-blur` tokens, containing: workspace name in `font-headline` bold, section sub-tabs with active tab styled in `primary` color with bottom border, and action icons (notifications, help, user avatar)
10. THE TopBar SHALL include a search input using the Stitch input pattern: `bg-surface-container-low` with bottom border using `outline-variant` transitioning to `primary` on focus, with a search icon
11. THE AI_Copilot_Drawer SHALL render as a fixed right panel (width from `--copilot-width` token) with `--shadow-brutalist-left`, containing: "AI Copilot" header with `auto_awesome` icon in `primary` color, suggested queries section, historical context section, and a chat input at the bottom
12. THE AI_Copilot_Drawer SHALL use glassmorphism in Obsidian mode using the `--glass-bg-opacity` and `--glass-blur` tokens
13. THE AI_Copilot_Drawer SHALL render tab navigation at the bottom (Copilot, History, Settings) with the active tab styled in `primary` color with underline
14. THE App_Shell SHALL render a Breadcrumb_Nav component in the topbar area using `font-label` at `label-sm` scale in uppercase with wide tracking
15. THE App_Shell SHALL hide navigation items and action buttons for which the user does not have the required permission per the Keycloak JWT claims, using the `PermissionGate` component and `usePermission` hook
16. THE App_Shell SHALL compose all providers in the root layout in order: ThemeProvider, AuthProvider, ToastProvider, and children

### Requirement 10: Shared UI Components (Brutalist Design System Style)

**User Story:** As a frontend developer, I want a consistent set of reusable UI components styled to the Brutalist design system, so that all platform sections have a uniform look matching the Stitch prototypes.

#### Acceptance Criteria

1. THE Data_Table SHALL use token-based border-radius, `surface-container-lowest` background for rows, section headers styled with `font-headline` at `headline-md` scale in uppercase with `border-l` in `primary` color, and support server-style pagination, sorting, column filtering, row selection, row actions, loading skeletons, and empty state rendering using TanStack Table
2. THE Data_Table pagination controls SHALL render below the table showing: current page, total pages, total record count, configurable page size selector (10, 20, 50, 100), previous/next page buttons, and first/last page buttons — all styled with the Stitch button pattern
3. THE Data_Table SHALL synchronize pagination state (page, pageSize) with the URL_State_Hook so that the current page and page size are reflected in URL query parameters and survive page refresh
4. THE Data_Table SHALL pass pagination parameters (page, pageSize) to the Zustand store fetch action, which forwards them to the Mock_API_Client, which returns the correct data slice and `meta` (totalCount, totalPages, currentPage, pageSize)
5. THE Search_Filter SHALL use the Stitch input pattern (bottom-border-only using `outline` token, `surface-container-low` background, `primary` border on focus) with debounced input (300ms), select filters, multi-select filters, and date-range filters
6. WHEN a Search_Filter value changes, THE Data_Table SHALL reset to page 1 and re-fetch data with the new filter parameters
3. THE Toast_Provider SHALL support success, error, warning, info, and loading toast types with optional action buttons using Sonner, styled with token-based border-radius and `--shadow-brutalist`
4. THE Confirm_Dialog SHALL use glassmorphism overlay (using `--glass-bg-opacity` and `--glass-blur` tokens), token-based border-radius, `role="alertdialog"` with `aria-describedby`, trap focus while open, and close on Escape or Cancel without performing the action
5. THE Code_Editor SHALL use `var(--font-mono)` font, `surface-container-lowest` background with `surface-container` for the gutter, supporting Python, SQL, JSON, YAML, and JavaScript languages with optional read-only mode, minimap, and line numbers per the Stitch Pipeline Code Editor pattern
6. THE StatusBadge SHALL display status with both color token and Material Symbols icon: `check_circle` (filled) + `tertiary` for Healthy, `sync` (spinning) + `primary` for Syncing, `error` (filled) + `error` token for Failed, using `font-label` at `label-sm` scale in uppercase with `surface-container-high` background
7. THE MetricCard SHALL use `surface-container-lowest` background with `--shadow-brutalist`, display the metric value in `font-headline` at `title-md` scale, label in `font-label` at `label-sm` scale in uppercase with `on-surface-variant` color, and support trend indicators and optional sparkline
8. THE App_Shell SHALL render loading skeleton components using `surface-container-low` animated pulse blocks matching the layout of the content being loaded
9. ALL buttons SHALL follow the Stitch button pattern: Primary buttons use `bg-primary text-on-primary` with token-based radius and scale transitions; Secondary buttons use ghost border of `outline-variant` with no background fill; both use `font-headline` at `label-md` scale in uppercase with wide tracking
10. ALL cards SHALL follow the Stitch card pattern: `bg-surface-container-lowest` with border in `outline-variant` transitioning to `primary` on hover, using whitespace and tonal shifts instead of horizontal dividers per the "No-Line Rule"
11. ALL chips/tags SHALL use `surface-container-high` background with `font-label` at `label-md` scale in uppercase
14. THE App_Shell SHALL render a floating action button (FAB) on list pages: fixed position offset from the copilot drawer, `bg-primary text-on-primary`, with `--shadow-brutalist` and hover translate effect, per the Stitch Source Explorer pattern
15. THE App_Shell SHALL provide a reusable Pagination component for card grid pages (sources, destinations, marketplace, agents library, dashboards gallery) that renders the same pagination controls as the Data_Table (page, total, page size selector, prev/next) below the card grid, synchronized with URL_State_Hook

### Requirement 11: Overview Section Pages (4 pages)

**User Story:** As a platform user, I want to see the overview section with a welcome/intent page, platform dashboard, workspace setup, and connect source wizard matching the Stitch prototypes.

#### Acceptance Criteria

1. WHEN an authenticated user navigates to /overview/welcome, THE App_Shell SHALL render the Stitch "Welcome & Intent" page: a centered layout with a large `font-headline` heading at `display-lg` scale ("What are you trying to build today?"), a natural-language input field with `font-headline` at `headline-md` scale placeholder, Enter keyboard shortcut hint, submit arrow button, and "Popular blueprints" suggestion chips (Data Pipeline, AI Agent Swarm, ETL Workflow, RAG Knowledge Base) per `01_overview/welcome_intent_desktop/code.html`
2. WHEN an authenticated user navigates to /overview/dashboard, THE App_Shell SHALL render the Stitch "Platform Dashboard" page with mock MetricCards in a bento grid layout, AI insight banner card (`bg-primary text-on-primary` with `--shadow-brutalist` and decorative rotated rectangle), and quick-action sections per `01_overview/nexloom_alabaster_data_ai_platform/code.html`
3. WHEN an authenticated user navigates to /overview/workspace-setup, THE App_Shell SHALL render the Stitch workspace setup wizard with mock workspace configuration form validated against Zod schema per `01_overview/workspace_setup_desktop/code.html`
4. WHEN an authenticated user navigates to /overview/connect-source, THE App_Shell SHALL render the Stitch connect source wizard with mock connector type cards, a dynamic configuration form with bottom-border inputs, and a simulated connection test per `01_overview/connect_source_desktop/code.html`

### Requirement 12: Data Section Pages (7 pages)

**User Story:** As a data engineer, I want to browse and manage data sources, destinations, marketplace connectors, data preview, sync configurations, and exports matching the Stitch prototypes.

#### Acceptance Criteria

1. WHEN a user navigates to /data/sources, THE App_Shell SHALL render the Stitch "Source Explorer" page: a page title using `font-headline` at `display-lg` scale, an AI insight banner card (`bg-primary text-on-primary` with `auto_awesome` icon and `--shadow-brutalist`), "Active Sources" section header with left border in `primary`, source cards in a paginated 3-column grid with connector type chip, status badge (Healthy/Syncing/Failed), transfer velocity metric, and settings/refresh action buttons, plus a dashed "Deploy New Source" placeholder card, with pagination controls below the grid per `02_data/source_explorer_desktop/code.html`
2. WHEN a user navigates to /data/sources/[id], THE App_Shell SHALL render the Stitch source detail page with mock connection info, schema browser, a paginated sync history Data_Table, and status indicators per `02_data/source_detail_view_desktop/code.html`
3. WHEN a user navigates to /data/destinations, THE App_Shell SHALL render the Stitch destination explorer with destination cards in a paginated grid matching the sources card pattern per `02_data/destination_explorer_desktop/code.html`
4. WHEN a user navigates to /data/marketplace, THE App_Shell SHALL render the Stitch connector marketplace with a paginated grid of connector cards showing name, icon, category, and install/configure action per `02_data/connector_marketplace_desktop/code.html`
5. WHEN a user navigates to /data/preview, THE App_Shell SHALL render the Stitch data preview page with a mock dataset in a paginated Data_Table with column type indicators per `02_data/data_preview_profiling_desktop/code.html`
6. WHEN a user navigates to /data/sync, THE App_Shell SHALL render the Stitch sync configuration page with a paginated Data_Table of mock sync jobs, cron schedule display, and stream selection per `02_data/sync_configuration_desktop/code.html`
7. WHEN a user navigates to /data/export, THE App_Shell SHALL render the Stitch export page with a paginated Data_Table of mock export jobs, format selection (CSV, JSON, Parquet), and download actions per `02_data/export_delivery_setup_desktop/code.html`

### Requirement 13: Models Section Pages (7 pages)

**User Story:** As a data modeler, I want to manage data objects, relationships, schemas, contracts, semantic layers, and lineage matching the Stitch prototypes, including both Alabaster and Obsidian variants where provided.

#### Acceptance Criteria

1. WHEN a user navigates to /models/objects, THE App_Shell SHALL render the Stitch "Object Library" page with a paginated Data_Table of mock data objects per `03_models/object_library_desktop/code.html`
2. WHEN a user navigates to /models/objects/builder, THE App_Shell SHALL render the Stitch "Object Builder" page with mock field definitions, type selectors, and validation rules per `03_models/object_builder_desktop/code.html`
3. WHEN a user navigates to /models/relationships, THE App_Shell SHALL render the Stitch "Relationship Builder" page with a `canvas-dot-grid` background, source and target entity cards (with dark header using `bg-on-surface text-surface` for source, `bg-surface-container-highest` for target), SVG connection lines with dashed stroke in `primary` color and arrow markers, cardinality radio controls, integrity rule selector, and a footer details bar with Save Draft / Discard buttons per `03_models/relationship_builder_desktop_1/code.html` (Alabaster) and `_2/code.html` (Obsidian)
4. WHEN a user navigates to /models/schema, THE App_Shell SHALL render the Stitch schema explorer with mock schema tree, field details panel, version diff view, and version history per `03_models/schema_versioning_diff_desktop_1/code.html`
5. WHEN a user navigates to /models/contracts, THE App_Shell SHALL render the Stitch data contracts page with a paginated Data_Table of mock contracts, validation status, and SLA compliance per `03_models/data_contracts_validation_desktop_1/code.html`
6. WHEN a user navigates to /models/semantic, THE App_Shell SHALL render the Stitch semantic explorer with mock metrics, dimensions, and measure definitions per `03_models/semantic_explorer_desktop_1/code.html`
7. WHEN a user navigates to /models/lineage, THE App_Shell SHALL render the Stitch lineage explorer with a canvas-dot-grid background and mock directed graph nodes (sources, transformations, destinations) connected by edges per `03_models/lineage_explorer/code.html`

### Requirement 14: Pipelines Section Pages (10 pages)

**User Story:** As a data engineer, I want to build, validate, execute, schedule, and monitor data pipelines matching the Stitch prototypes.

#### Acceptance Criteria

1. WHEN a user navigates to /pipelines/dashboard, THE App_Shell SHALL render the Stitch pipeline dashboard with mock MetricCards for total pipelines, active runs, success rate, and average duration per `04_pipelines/pipeline_dashboard_desktop/code.html`
2. WHEN a user navigates to /pipelines/builder, THE App_Shell SHALL render the Stitch visual pipeline builder with a `canvas-dot-grid` background, mock draggable nodes (source, transform, destination) with `--shadow-brutalist`, connectable edges, and a floating toolbar per `04_pipelines/visual_pipeline_builder_desktop/code.html`
3. WHEN a user navigates to /pipelines/code, THE App_Shell SHALL render the Stitch code editor page with `var(--font-mono)` font, syntax highlighting, file tabs, and a run button per `04_pipelines/code_editor_desktop/code.html`
4. WHEN a user navigates to /pipelines/serializer, THE App_Shell SHALL render a split-pane view with mock visual config on the left and generated code on the right with language selector (SQL, Python, YAML), following the Stitch code editor styling conventions
5. WHEN a user navigates to /pipelines/executor, THE App_Shell SHALL render the Stitch run & debug console with a Code_Editor, Run button, and mock output panel showing execution results, logs, and timing per `04_pipelines/run_debug_console_desktop/code.html`
6. WHEN a user navigates to /pipelines/auto-generate, THE App_Shell SHALL render the Stitch auto-generated pipeline page with mock source/destination selection and generated pipeline preview per `04_pipelines/auto_generated_pipeline_desktop/code.html`
7. WHEN a user navigates to /pipelines/validation, THE App_Shell SHALL render the Stitch validation page with mock validation errors and warnings per pipeline node per `04_pipelines/validation_testing_desktop/code.html`
8. WHEN a user navigates to /pipelines/scheduling, THE App_Shell SHALL render the Stitch scheduling page with mock cron expressions, next run times, and a paginated schedule history Data_Table per `04_pipelines/scheduling_triggers_desktop/code.html`
9. WHEN a user navigates to /pipelines/console, THE App_Shell SHALL render a console page with mock real-time log output using `var(--font-mono)` font and a command input, following the Stitch code editor and run/debug console styling conventions
10. WHEN a user navigates to /pipelines/runs, THE App_Shell SHALL render the Stitch pipeline runs log with a paginated Data_Table of mock runs per `04_pipelines/pipeline_runs_log/code.html`

### Requirement 15: Agents Section Pages (7 pages)

**User Story:** As an AI developer, I want to browse, build, configure, and monitor AI agents with prompts, RAG contexts, and tools matching the Stitch prototypes.

#### Acceptance Criteria

1. WHEN a user navigates to /agents/library, THE App_Shell SHALL render the Stitch agent library with a paginated grid of mock agent cards per `05_agents/agent_library_desktop/code.html`
2. WHEN a user navigates to /agents/builder, THE App_Shell SHALL render the Stitch agent builder form with mock model selection, temperature/maxTokens/topP sliders, prompt assignment, and tool selection per `05_agents/agent_builder_desktop/code.html`
3. WHEN a user navigates to /agents/prompts, THE App_Shell SHALL render the Stitch prompt library with a paginated Data_Table of mock prompts per `05_agents/prompt_library_desktop/code.html`
4. WHEN a user navigates to /agents/prompt-designer, THE App_Shell SHALL render the Stitch prompt logic designer with a template editor, variable extraction, and mock test panel per `05_agents/prompt_logic_designer_desktop/code.html`
5. WHEN a user navigates to /agents/rag, THE App_Shell SHALL render the Stitch RAG context manager with mock document collections, embedding models, and retrieval parameter controls per `05_agents/rag_context_manager_desktop/code.html`
6. WHEN a user navigates to /agents/tools, THE App_Shell SHALL render the Stitch tool & MCP binding page with a paginated Data_Table of mock tools per `05_agents/tool_mcp_binding_desktop/code.html`
7. WHEN a user navigates to /agents/monitoring, THE App_Shell SHALL render the Stitch agent run monitoring dashboard with mock MetricCards per `05_agents/agent_run_monitoring_desktop/code.html`

### Requirement 16: AI Models Section Pages (4 pages)

**User Story:** As an AI developer, I want to manage AI model registrations, evaluations, and runtime configurations matching the Stitch prototypes.

#### Acceptance Criteria

1. WHEN a user navigates to /ai-models/registry, THE App_Shell SHALL render the Stitch model registry with a paginated Data_Table of mock AI models per `06_ai_models/model_registry_desktop/code.html`
2. WHEN a user navigates to /ai-models/evaluation, THE App_Shell SHALL render the Stitch evaluation dashboard with mock benchmark results and comparison charts per `06_ai_models/evaluation_dashboard_desktop/code.html`
3. WHEN a user navigates to /ai-models/runtime, THE App_Shell SHALL render the Stitch runtime manager with mock runtime instances and scaling settings per `06_ai_models/runtime_manager_desktop/code.html`
4. WHEN a user navigates to /ai-models/runtime/register, THE App_Shell SHALL render the Stitch runtime registration form with mock provider selection and credential fields validated against Zod schema per `06_ai_models/runtime_registration/code.html`

### Requirement 17: Reports Section Pages (5 pages)

**User Story:** As a data analyst, I want to explore data, build reports, manage dashboards, schedule report delivery, and view AI-generated insights matching the Stitch prototypes.

#### Acceptance Criteria

1. WHEN a user navigates to /reports/explorer, THE App_Shell SHALL render the Stitch report explorer with mock dataset selection, column picker, and a paginated results Data_Table per `07_reports/report_explorer_desktop/code.html`
2. WHEN a user navigates to /reports/builder, THE App_Shell SHALL render the Stitch report builder with mock chart type selection and live preview panel per `07_reports/report_builder_desktop/code.html`
3. WHEN a user navigates to /reports/dashboards, THE App_Shell SHALL render the Stitch dashboard builder with a paginated grid of mock dashboard cards per `07_reports/dashboard_builder_desktop/code.html`
4. WHEN a user navigates to /reports/scheduled, THE App_Shell SHALL render the Stitch scheduled reports page with a paginated Data_Table of mock scheduled reports per `07_reports/scheduled_reports_desktop/code.html`
5. WHEN a user navigates to /reports/insights, THE App_Shell SHALL render the Stitch AI insights panel with mock generated insights and anomaly detections per `07_reports/ai_insights_panel_desktop/code.html`

### Requirement 18: Rules Section Pages (7 pages)

**User Story:** As a data governance user, I want to define, test, and monitor data quality rules, policies, and governance configurations matching the Stitch prototypes.

#### Acceptance Criteria

1. WHEN a user navigates to /rules/library, THE App_Shell SHALL render the Stitch rule library with a paginated Data_Table of mock rules per `08_rules/rule_library_desktop/code.html`
2. WHEN a user navigates to /rules/builder, THE App_Shell SHALL render the Stitch rule builder form with mock condition groups (AND/OR), operator selection, and action configuration per `08_rules/rule_builder_desktop/code.html`
3. WHEN a user navigates to /rules/attachments, THE App_Shell SHALL render the Stitch rule attachments page with a paginated Data_Table of mock rule-to-source attachments per `08_rules/rule_attachments_desktop/code.html`
4. WHEN a user navigates to /rules/monitoring, THE App_Shell SHALL render the Stitch rule monitoring dashboard with mock MetricCards per `08_rules/rule_monitoring_desktop/code.html`
5. WHEN a user navigates to /rules/policies, THE App_Shell SHALL render the Stitch policy management page with a paginated Data_Table of mock policies per `08_rules/policy_management_desktop/code.html`
6. WHEN a user navigates to /rules/governance, THE App_Shell SHALL render the Stitch policy governance page with mock compliance scores and data classification tags per `08_rules/policy_governance_desktop/code.html`
7. WHEN a user navigates to /rules/simulation, THE App_Shell SHALL render the Stitch simulation & testing page with a paginated Data_Table of mock sample data rows, rule selection, and evaluation results showing pass/fail per row per `08_rules/simulation_testing_desktop/code.html`

### Requirement 19: Operations Section Pages (5 pages)

**User Story:** As a platform operator, I want to monitor system health, agent runs, alerts, performance metrics, and resource usage matching the Stitch prototypes.

#### Acceptance Criteria

1. WHEN a user navigates to /operations/dashboard, THE App_Shell SHALL render the Stitch system overview dashboard with mock health status indicators and MetricCards per `09_operations/system_overview_dashboard/code.html`
2. WHEN a user navigates to /operations/agent-runs, THE App_Shell SHALL render the Stitch agent runs monitor with a paginated Data_Table of mock agent run logs per `09_operations/agent_runs_monitor/code.html`
3. WHEN a user navigates to /operations/alerts, THE App_Shell SHALL render the Stitch alerts & incidents page with a paginated Data_Table of mock alerts per `09_operations/alerts_incidents/code.html`
4. WHEN a user navigates to /operations/performance, THE App_Shell SHALL render the Stitch cost & performance analytics page with mock latency charts and throughput graphs per `09_operations/cost_performance_analytics/code.html`
5. WHEN a user navigates to /operations/usage, THE App_Shell SHALL render the Stitch usage & cost monitoring page with mock resource consumption charts per `09_operations/usage_cost_monitoring_desktop/code.html`

### Requirement 20: Admin Section Pages (5 pages)

**User Story:** As a platform administrator, I want to manage users, workspaces, audit logs, security settings, and billing matching the Stitch prototypes.

#### Acceptance Criteria

1. WHEN a user with the "admin" role navigates to /admin/users, THE App_Shell SHALL render the Stitch user & role management page with a paginated Data_Table of mock users per `10_admin/user_role_management/code.html`
2. WHEN a user with the "admin" role navigates to /admin/workspaces, THE App_Shell SHALL render the Stitch workspace management page with a paginated Data_Table of mock workspaces per `10_admin/workspace_management/code.html`
3. WHEN a user with the "admin" role navigates to /admin/audit, THE App_Shell SHALL render the Stitch audit logs page with a paginated Data_Table of mock audit entries per `10_admin/audit_logs/code.html`
4. WHEN a user with the "admin" role navigates to /admin/security, THE App_Shell SHALL render the Stitch security & secrets page with mock OIDC configuration and session settings per `10_admin/security_secrets/code.html`
5. WHEN a user with the "admin" role navigates to /admin/billing, THE App_Shell SHALL render the Stitch billing & usage page with mock plan details and invoice history per `10_admin/billing_usage/code.html`

### Requirement 21: Accessibility

**User Story:** As a user with accessibility needs, I want the platform to be fully navigable via keyboard and compatible with screen readers, so that I can use all features without barriers.

#### Acceptance Criteria

1. THE App_Shell SHALL render a Skip_Nav link as the first focusable element on every page that jumps focus to the main content area
2. THE App_Shell SHALL ensure all interactive elements are reachable via Tab key in logical DOM order
3. WHEN a modal or dialog is open, THE App_Shell SHALL trap focus inside the dialog and close it when the user presses Escape
4. THE App_Shell SHALL associate all form inputs with labels via htmlFor/id and link error messages via aria-describedby
5. THE App_Shell SHALL use aria-live="polite" regions for dynamic content updates including toast notifications and loading states
6. THE App_Shell SHALL set decorative Material Symbols icons to aria-hidden="true" and provide descriptive alt text for informative images
7. THE App_Shell SHALL use proper semantic table markup with thead, th scope="col" for all Data_Table instances
8. THE App_Shell SHALL ensure all Alabaster and Obsidian theme tokens meet WCAG 2.1 AA contrast ratios (4.5:1 for normal text, 3:1 for large text) in both themes
9. THE App_Shell SHALL use both color and icon/text for error states (per the Stitch StatusBadge pattern with Material Symbols + color) and never rely on color alone
10. WHEN the user has prefers-reduced-motion enabled, THE App_Shell SHALL disable animations and transitions including brutalist shadow hover effects and scale transitions
11. THE App_Shell SHALL provide visible focus rings on all interactive elements using :focus-visible styling with `outline: 2px solid primary` offset

### Requirement 22: Mock Data Generation

**User Story:** As a frontend developer, I want realistic mock data for all domain types, so that all 65 pages render with representative content during the POC.

#### Acceptance Criteria

1. THE Mock_Data_Service SHALL generate mock data for all domain types: sources, destinations, connectors, data objects, relationships, schemas, contracts, pipelines, pipeline runs, pipeline nodes, agents, prompts, tools, RAG contexts, AI models, reports, dashboards, rules, policies, alerts, users, workspaces, audit logs, and billing records
2. THE Mock_Data_Service SHALL generate mock data with realistic field values including UUIDs for IDs, ISO 8601 timestamps, valid enum values for status fields, and human-readable names matching the naming conventions in the Stitch prototypes (e.g., "Warehouse_Main", "Prod_Replica", "Raw_Injest_Bucket")
3. THE Mock_Data_Service SHALL generate at least 20 records per domain type to support pagination testing
4. THE Mock_Data_Service SHALL generate mock metric values for all dashboard MetricCards including total counts, percentages, durations, transfer velocities, and trend directions matching the Stitch metric patterns
5. THE Mock_Data_Service SHALL generate mock chart data arrays for sparklines, bar charts, line charts, and pie charts used in dashboard and report pages
6. THE Mock_Data_Service SHALL return data wrapped in the ApiEnvelope format with correct pagination meta when paginated endpoints are called
7. THE Mock_Data_Service SHALL generate mock pipeline graph data with nodes (source, transform, destination) and edges for the pipeline builder visualization
8. THE Mock_Data_Service SHALL generate mock AI copilot suggested queries and historical context entries for the AI_Copilot_Drawer

### Requirement 23: State Persistence

**User Story:** As a platform user, I want my preferences and view settings to persist across sessions, so that I do not have to reconfigure the UI every time I return.

#### Acceptance Criteria

1. THE Storage_Utility SHALL be SSR-safe and perform no-ops during server-side rendering
2. WHEN reading a value from storage, THE Storage_Utility SHALL validate it against the provided Zod schema and return the default value if validation fails
3. THE App_Shell SHALL persist the following preferences to localStorage: theme (dataagentx-theme), sidebar collapsed state, AI copilot drawer collapsed state, table page size, and last visited section
4. WHEN the application loads, THE App_Shell SHALL restore persisted preferences in order: theme, auth session, sidebar state, copilot drawer state, and last visited section

### Requirement 24: Error Handling in POC Context

**User Story:** As a platform user, I want clear error feedback when mock operations fail, so that the error handling patterns are established for the real backend integration.

#### Acceptance Criteria

1. WHEN the Mock_API_Client simulates an HTTP 400 response, THE App_Shell SHALL display field-level validation errors on the corresponding form fields using the Stitch input error pattern
2. WHEN the Auth_Provider detects an expired or invalid token, THE Auth_Provider SHALL redirect to the /login page
3. WHEN the Mock_API_Client simulates an HTTP 403 response, THE Toast_Provider SHALL display an "Access Denied" toast
4. WHEN the Mock_API_Client simulates an HTTP 404 response, THE App_Shell SHALL display an empty state or "Resource not found" message styled with the Stitch empty state pattern (centered icon + uppercase label)
5. WHEN the Mock_API_Client simulates an HTTP 500 response, THE Toast_Provider SHALL display a generic error toast with a Retry action
6. IF Keycloak is unreachable during login or token refresh, THEN THE App_Shell SHALL display an "Authentication service unavailable" page with a retry button styled per the Stitch primary button pattern
7. WHEN a source card has a Failed status, THE App_Shell SHALL render it with `border-error-container hover:border-error` border and `--shadow-error` token (error-tinted brutalist shadow) per the Stitch Source Explorer error card pattern

### Requirement 25: Docker Containerization

**User Story:** As a DevOps engineer, I want the frontend POC to be containerized and connectable to Keycloak in the root docker-compose, so that the full auth flow works in the development environment.

#### Acceptance Criteria

1. THE App_Shell SHALL provide a development Dockerfile that mounts source code as a volume and runs the Next.js dev server on port 3000
2. THE App_Shell SHALL provide a docker-compose service definition that can be included in the root docker-compose via extends or profiles
3. THE App_Shell SHALL configure environment variables for Keycloak URL, Keycloak realm, Keycloak client ID, and the application base URL
4. THE App_Shell SHALL connect to the Keycloak instance running in the root docker-compose network
5. THE App_Shell SHALL use a .env.local file for local development and environment variable injection for Docker deployment
6. THE App_Shell SHALL expose port 3000 and accept NEXT_PUBLIC_KEYCLOAK_URL, NEXT_PUBLIC_KEYCLOAK_REALM, and NEXT_PUBLIC_KEYCLOAK_CLIENT_ID as environment variables
