# Requirements Document

## Introduction

This document defines the requirements for the DataAgentX Frontend POC — a proof-of-concept implementation of the full DataAgentX frontend platform. The POC implements real Keycloak OIDC authentication while using mock data services for all backend API calls. All 65 pages across 10 sections render with mock data, providing a fully navigable application shell with sidebar, topbar, breadcrumbs, theme support, and shared UI components. The POC is containerized with Docker and connects to Keycloak running in the root docker-compose.

The tech stack is: Next.js 16 (App Router, Turbopack), React 19, TypeScript 5.9, Tailwind CSS 4, shadcn/ui, Keycloak for OIDC auth, Zustand for state management, React Hook Form + Zod for validation, TanStack Table for data tables, next-themes for theming, and Sonner for toasts.

This POC is scoped from the full platform spec at `frontend/.kiro/specs/dataagentx-frontend-platform/requirements.md`.

## Glossary

- **App_Shell**: The root layout component that wraps all authenticated pages, providing sidebar, topbar, breadcrumbs, theme toggle, and provider composition
- **Auth_Provider**: The Keycloak OIDC authentication context provider managing tokens, user identity, and session lifecycle
- **Mock_API_Client**: The mock API client layer that returns static/generated data wrapped in the ApiEnvelope format, replacing real backend calls for the POC
- **Middleware**: The Next.js middleware that intercepts route requests for authentication and role-based access control
- **Zustand_Store**: A client-side state management store (one global for auth/workspace, one per platform section) using the Zustand library, populated with mock data
- **Theme_Provider**: The next-themes wrapper providing light, dark, and system-preferred theme support via CSS custom properties
- **URL_State_Hook**: The useUrlState hook that synchronizes component state with URL query parameters for deep linking
- **Data_Table**: The reusable table component wrapping TanStack Table with pagination, sorting, filtering, row selection, and empty state rendering
- **Search_Filter**: The reusable search and filter bar component supporting text search, select, multi-select, and date-range filters
- **Toast_Provider**: The Sonner-based notification system for success, error, warning, info, and loading toasts
- **Confirm_Dialog**: The accessible confirmation dialog used for destructive actions
- **Code_Editor**: The Monaco-based code editor component supporting Python, SQL, JSON, YAML, and JavaScript
- **Skip_Nav**: The skip-to-content accessibility link rendered as the first focusable element on every page
- **Storage_Utility**: The SSR-safe localStorage/sessionStorage wrapper with Zod validation on read
- **Mock_Data_Service**: The service layer that generates and returns realistic mock data for all domain types, matching the API envelope format
- **StatusBadge**: A shared component that displays status with both color and label text, supporting animated pulse for running states
- **MetricCard**: A shared component that displays a metric value with label, trend indicator, and optional sparkline
- **Breadcrumb_Nav**: The breadcrumb navigation component that reflects the current route hierarchy

## Requirements

### Requirement 1: Keycloak OIDC Authentication

**User Story:** As a platform user, I want to authenticate via Keycloak OIDC, so that my identity is verified and my session is securely managed against a real Keycloak instance.

#### Acceptance Criteria

1. WHEN a user navigates to a protected route without a valid token, THE Middleware SHALL redirect the user to the /login page with the original URL preserved as a return URL
2. WHEN a user completes Keycloak OIDC login, THE Auth_Provider SHALL exchange the authorization code for access, refresh, and ID tokens and store them in httpOnly cookies
3. WHEN a user has a valid access token, THE Middleware SHALL decode the JWT, extract user roles, and inject user context into request headers for server components
4. WHEN an access token expires, THE Auth_Provider SHALL attempt to refresh the session using the refresh token before making the next request
5. IF the refresh token is invalid or expired, THEN THE Auth_Provider SHALL terminate the session, clear all stored tokens, and redirect the user to the /login page
6. WHEN a user initiates logout, THE Auth_Provider SHALL terminate the Keycloak session, reset all auth state to defaults, and redirect to the /login page
7. THE Middleware SHALL allow public routes (/login, /callback, /_next, /favicon.ico) to pass through without authentication checks

### Requirement 2: Role-Based Access Control

**User Story:** As a platform administrator, I want to restrict access to certain pages based on user roles, so that sensitive operations are protected.

#### Acceptance Criteria

1. WHEN a user without the "admin" role navigates to any /admin route, THE Middleware SHALL redirect the user to /overview/dashboard
2. WHEN rendering navigation items, THE App_Shell SHALL hide navigation entries where the user does not have the requiredRole
3. THE Auth_Provider SHALL expose a hasRole function that returns true if the authenticated user possesses the specified role
4. THE Mock_API_Client SHALL include the Bearer access token in the Authorization header of every mock API request to validate token presence

### Requirement 3: Mock API Client and Response Envelope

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


### Requirement 4: Zustand State Management with Mock Data

**User Story:** As a frontend developer, I want Zustand stores that manage loading, error, and data states populated from mock services, so that the UI behaves identically to a real backend integration.

#### Acceptance Criteria

1. WHEN a Zustand_Store fetch action begins, THE Zustand_Store SHALL set the corresponding loading flag to true
2. WHEN a Zustand_Store fetch action completes successfully, THE Zustand_Store SHALL set the loading flag to false and populate the data array from the mock API response
3. IF a Zustand_Store fetch action fails, THEN THE Zustand_Store SHALL set the loading flag to false, set the error field with the error message, and leave the data array unchanged
4. WHEN a Zustand_Store delete action is called, THE Zustand_Store SHALL remove the item from the local array and clear the selectedItem if it matches the deleted ID
5. WHEN a Zustand_Store reset action is called, THE Zustand_Store SHALL restore all state fields to their initial default values
6. THE Zustand_Store SHALL provide one global store for auth and workspace context and one store per platform section (data, models, pipelines, agents, ai-models, reports, rules, operations, admin)

### Requirement 5: Form Validation with Zod

**User Story:** As a platform user, I want immediate feedback on form input errors, so that I can correct mistakes before submission.

#### Acceptance Criteria

1. THE App_Shell SHALL validate all form inputs against Zod schemas before allowing submission via React Hook Form
2. WHEN a form field fails Zod validation, THE App_Shell SHALL display the field-level error message adjacent to the invalid field
3. WHEN the Mock_API_Client returns a simulated HTTP 400 with field-level error details, THE App_Shell SHALL map each server error to the corresponding form field using form.setError
4. WHEN a form submission fails due to a non-field error, THE Toast_Provider SHALL display an error toast with the error message
5. WHEN a form submission fails, THE App_Shell SHALL retain all user-entered data in the form fields
6. THE App_Shell SHALL validate source creation inputs against createSourceSchema requiring a non-empty name (max 100 chars), a valid connector type, and a non-empty config object
7. THE App_Shell SHALL validate pipeline inputs against pipelineSchema requiring a non-empty name (max 200 chars) and optional description (max 1000 chars)
8. THE App_Shell SHALL validate agent inputs against agentSchema requiring a non-empty name, a valid UUID for modelId, temperature between 0 and 2, maxTokens between 1 and 128000, and topP between 0 and 1
9. THE App_Shell SHALL validate rule inputs against ruleSchema requiring a non-empty name, a valid rule type, priority between 0 and 1000, at least one condition, and at least one action

### Requirement 6: Theme Support

**User Story:** As a platform user, I want to switch between light, dark, and system-preferred themes, so that I can use the platform comfortably in any lighting condition.

#### Acceptance Criteria

1. THE Theme_Provider SHALL support three theme modes: light, dark, and system (follows OS preference)
2. WHEN the user selects a theme, THE Theme_Provider SHALL persist the preference to localStorage under the key "dataagentx-theme"
3. WHEN the application loads, THE Theme_Provider SHALL restore the previously selected theme from localStorage
4. THE Theme_Provider SHALL apply the theme using the class strategy on the HTML element so that Tailwind dark: variants work natively
5. THE App_Shell SHALL define all colors as HSL CSS custom properties on :root (light) and .dark (dark) following the shadcn/ui convention
6. THE App_Shell SHALL reference only CSS custom property tokens via Tailwind classes and never use hardcoded color values

### Requirement 7: URL State Synchronization and Deep Linking

**User Story:** As a platform user, I want filters, pagination, sorting, and tab selections to be reflected in the URL, so that I can share links, bookmark views, and use browser back/forward navigation.

#### Acceptance Criteria

1. WHEN a user changes a filter, page, sort, or tab on a page that uses URL_State_Hook, THE URL_State_Hook SHALL update the URL query parameters via router.replace without creating a new history entry
2. WHEN a user refreshes the page, THE URL_State_Hook SHALL restore the exact same view state from the URL query parameters
3. WHEN a URL query parameter is missing, THE URL_State_Hook SHALL fall back to the default value defined in the Zod schema
4. WHEN a URL query parameter contains an invalid value, THE URL_State_Hook SHALL fall back to the default value defined in the Zod schema
5. WHEN rapid state updates occur, THE URL_State_Hook SHALL debounce URL updates at 150ms to prevent URL thrashing
6. WHEN the user navigates using browser back/forward buttons, THE URL_State_Hook SHALL restore the previous URL state correctly

### Requirement 8: App Shell and Navigation

**User Story:** As a platform user, I want a consistent application shell with sidebar navigation, topbar, and breadcrumbs, so that I can navigate the platform efficiently.

#### Acceptance Criteria

1. THE App_Shell SHALL render a collapsible sidebar with navigation items grouped by the 10 platform sections: Overview, Data, Models, Pipelines, Agents, AI Models, Reports, Rules, Operations, and Admin
2. WHEN a user navigates to a route, THE App_Shell SHALL highlight the corresponding section and page in the sidebar
3. THE App_Shell SHALL support collapsing and expanding the sidebar, persisting the collapsed state to localStorage
4. THE App_Shell SHALL render the sidebar in a collapsed state on mobile viewports (below 768px)
5. THE App_Shell SHALL render a topbar containing the workspace name, theme toggle, notification bell, and user avatar with a dropdown menu (profile, settings, logout)
6. THE App_Shell SHALL render a Breadcrumb_Nav component that reflects the current route hierarchy (section > page)
7. THE App_Shell SHALL hide navigation items for which the user does not have the required role
8. THE App_Shell SHALL compose all providers in the root layout in order: ThemeProvider, AuthProvider, ToastProvider, and children


### Requirement 9: Shared UI Components

**User Story:** As a frontend developer, I want a consistent set of reusable UI components, so that all platform sections have a uniform look and behavior.

#### Acceptance Criteria

1. THE Data_Table SHALL support client-side pagination, sorting, column filtering, row selection, row actions, loading skeletons, and empty state rendering using TanStack Table
2. THE Search_Filter SHALL support text search with debounced input (300ms), select filters, multi-select filters, and date-range filters
3. THE Toast_Provider SHALL support success, error, warning, info, and loading toast types with optional action buttons using Sonner
4. THE Confirm_Dialog SHALL use role="alertdialog" with aria-describedby, trap focus while open, and close on Escape or Cancel without performing the action
5. THE Code_Editor SHALL support Python, SQL, JSON, YAML, and JavaScript languages with optional read-only mode, minimap, and line numbers
6. THE StatusBadge SHALL display status with both color and label text, and support an animated pulse for running states
7. THE MetricCard SHALL display a metric value with label, trend indicator (up/down/neutral), and optional sparkline chart
8. THE App_Shell SHALL render a loading skeleton component that matches the layout of the content being loaded

### Requirement 10: Overview Section Pages (4 pages)

**User Story:** As a platform user, I want to see the overview section with a welcome page, dashboard, workspace setup, and connect source wizard, so that I can get started with the platform.

#### Acceptance Criteria

1. WHEN an authenticated user navigates to /overview/welcome, THE App_Shell SHALL render a welcome page with mock user name, getting-started checklist, and quick-action cards
2. WHEN an authenticated user navigates to /overview/dashboard, THE App_Shell SHALL render a dashboard with mock MetricCards for total sources, active pipelines, agent runs, and data quality score
3. WHEN an authenticated user navigates to /overview/workspace-setup, THE App_Shell SHALL render a workspace setup wizard with mock workspace configuration form validated against Zod schema
4. WHEN an authenticated user navigates to /overview/connect-source, THE App_Shell SHALL render a connect source wizard with mock connector types, a dynamic configuration form, and a simulated connection test

### Requirement 11: Data Section Pages (7 pages)

**User Story:** As a data engineer, I want to browse and manage data sources, destinations, marketplace connectors, data preview, sync configurations, and exports, so that I can control data ingestion.

#### Acceptance Criteria

1. WHEN a user navigates to /data/sources, THE App_Shell SHALL render a Data_Table of mock data sources with columns for name, type, status, last sync, and row actions (edit, delete, sync)
2. WHEN a user navigates to /data/sources/[id], THE App_Shell SHALL render a source detail page with mock connection info, schema browser, sync history table, and status indicators
3. WHEN a user navigates to /data/destinations, THE App_Shell SHALL render a Data_Table of mock destinations with columns for name, type, status, and row actions
4. WHEN a user navigates to /data/marketplace, THE App_Shell SHALL render a grid of mock connector cards with name, icon, category, and an install/configure action
5. WHEN a user navigates to /data/preview, THE App_Shell SHALL render a data preview page with a mock dataset displayed in a Data_Table with column type indicators
6. WHEN a user navigates to /data/sync, THE App_Shell SHALL render a sync configuration page with mock sync jobs, cron schedule display, and stream selection
7. WHEN a user navigates to /data/export, THE App_Shell SHALL render an export page with mock export jobs, format selection (CSV, JSON, Parquet), and download actions

### Requirement 12: Models Section Pages (7 pages)

**User Story:** As a data modeler, I want to manage data objects, relationships, schemas, contracts, semantic layers, and lineage, so that I can define and govern the data model.

#### Acceptance Criteria

1. WHEN a user navigates to /models/objects, THE App_Shell SHALL render a Data_Table of mock data objects with columns for name, type, source, field count, and row actions
2. WHEN a user navigates to /models/objects/builder, THE App_Shell SHALL render an object builder form with mock field definitions, type selectors, and validation rules
3. WHEN a user navigates to /models/relationships, THE App_Shell SHALL render a Data_Table of mock relationships with columns for source object, target object, relationship type, and cardinality
4. WHEN a user navigates to /models/schema, THE App_Shell SHALL render a schema explorer with mock schema tree, field details panel, and version history
5. WHEN a user navigates to /models/contracts, THE App_Shell SHALL render a Data_Table of mock data contracts with columns for name, status, owner, and SLA compliance
6. WHEN a user navigates to /models/semantic, THE App_Shell SHALL render a semantic layer page with mock metrics, dimensions, and measure definitions
7. WHEN a user navigates to /models/lineage, THE App_Shell SHALL render a lineage graph visualization with mock nodes representing sources, transformations, and destinations connected by directed edges

### Requirement 13: Pipelines Section Pages (10 pages)

**User Story:** As a data engineer, I want to build, validate, execute, schedule, and monitor data pipelines, so that I can orchestrate data processing workflows.

#### Acceptance Criteria

1. WHEN a user navigates to /pipelines/dashboard, THE App_Shell SHALL render a pipeline dashboard with mock MetricCards for total pipelines, active runs, success rate, and average duration
2. WHEN a user navigates to /pipelines/builder, THE App_Shell SHALL render a visual pipeline builder canvas with mock draggable nodes (source, transform, destination) and connectable edges
3. WHEN a user navigates to /pipelines/code, THE App_Shell SHALL render a Code_Editor with mock pipeline code in Python or SQL with syntax highlighting
4. WHEN a user navigates to /pipelines/serializer, THE App_Shell SHALL render a split-pane view with mock visual config on the left and generated code on the right with language selector (SQL, Python, YAML)
5. WHEN a user navigates to /pipelines/executor, THE App_Shell SHALL render a Code_Editor with a Run button and a mock output panel showing execution results, logs, and timing
6. WHEN a user navigates to /pipelines/auto-generate, THE App_Shell SHALL render an auto-generate form with mock source/destination selection and a generated pipeline preview
7. WHEN a user navigates to /pipelines/validation, THE App_Shell SHALL render a validation results page with mock validation errors and warnings displayed per pipeline node
8. WHEN a user navigates to /pipelines/scheduling, THE App_Shell SHALL render a scheduling page with mock cron expressions, next run times, and schedule history
9. WHEN a user navigates to /pipelines/console, THE App_Shell SHALL render a console page with mock real-time log output and a command input
10. WHEN a user navigates to /pipelines/runs, THE App_Shell SHALL render a Data_Table of mock pipeline runs with columns for run ID, pipeline name, status, duration, started at, and row actions


### Requirement 14: Agents Section Pages (7 pages)

**User Story:** As an AI developer, I want to browse, build, configure, and monitor AI agents with prompts, RAG contexts, and tools, so that I can create intelligent automation workflows.

#### Acceptance Criteria

1. WHEN a user navigates to /agents/library, THE App_Shell SHALL render a grid of mock agent cards with name, description, status, model, and last run date
2. WHEN a user navigates to /agents/builder, THE App_Shell SHALL render an agent builder form with mock model selection, temperature/maxTokens/topP sliders, prompt assignment, and tool selection
3. WHEN a user navigates to /agents/prompts, THE App_Shell SHALL render a Data_Table of mock prompts with columns for name, template preview, variable count, and row actions
4. WHEN a user navigates to /agents/prompt-designer, THE App_Shell SHALL render a prompt designer with a template editor, variable extraction, and a mock test panel showing generated output
5. WHEN a user navigates to /agents/rag, THE App_Shell SHALL render a RAG configuration page with mock document collections, embedding models, and retrieval parameter controls (topK, scoreThreshold, strategy)
6. WHEN a user navigates to /agents/tools, THE App_Shell SHALL render a Data_Table of mock tools with columns for name, type, description, and configuration status
7. WHEN a user navigates to /agents/monitoring, THE App_Shell SHALL render an agent monitoring dashboard with mock MetricCards for total runs, success rate, average latency, and token usage

### Requirement 15: AI Models Section Pages (4 pages)

**User Story:** As an AI developer, I want to manage AI model registrations, evaluations, and runtime configurations, so that I can control which models are available to agents.

#### Acceptance Criteria

1. WHEN a user navigates to /ai-models/registry, THE App_Shell SHALL render a Data_Table of mock AI models with columns for name, provider, type, version, and status
2. WHEN a user navigates to /ai-models/evaluation, THE App_Shell SHALL render an evaluation page with mock benchmark results, accuracy metrics, and comparison charts
3. WHEN a user navigates to /ai-models/runtime, THE App_Shell SHALL render a runtime configuration page with mock runtime instances, resource allocation, and scaling settings
4. WHEN a user navigates to /ai-models/runtime/register, THE App_Shell SHALL render a model registration form with mock provider selection, endpoint configuration, and credential fields validated against Zod schema

### Requirement 16: Reports Section Pages (5 pages)

**User Story:** As a data analyst, I want to explore data, build reports, manage dashboards, schedule report delivery, and view AI-generated insights, so that I can derive value from platform data.

#### Acceptance Criteria

1. WHEN a user navigates to /reports/explorer, THE App_Shell SHALL render a data explorer with mock dataset selection, column picker, and a results Data_Table
2. WHEN a user navigates to /reports/builder, THE App_Shell SHALL render a report builder with mock chart type selection (bar, line, pie, table), data source binding, and a live preview panel
3. WHEN a user navigates to /reports/dashboards, THE App_Shell SHALL render a dashboard gallery with mock dashboard cards showing name, description, chart count, and last updated
4. WHEN a user navigates to /reports/scheduled, THE App_Shell SHALL render a Data_Table of mock scheduled reports with columns for name, schedule, recipients, format, and last sent
5. WHEN a user navigates to /reports/insights, THE App_Shell SHALL render an AI insights page with mock generated insights, anomaly detections, and trend summaries

### Requirement 17: Rules Section Pages (7 pages)

**User Story:** As a data governance user, I want to define, test, and monitor data quality rules, policies, and governance configurations, so that I can enforce data standards.

#### Acceptance Criteria

1. WHEN a user navigates to /rules/library, THE App_Shell SHALL render a Data_Table of mock rules with columns for name, type, priority, status, and last triggered
2. WHEN a user navigates to /rules/builder, THE App_Shell SHALL render a rule builder form with mock condition groups (AND/OR), operator selection, and action configuration
3. WHEN a user navigates to /rules/attachments, THE App_Shell SHALL render a page showing mock rule-to-source attachments with source name, rule count, and attachment status
4. WHEN a user navigates to /rules/monitoring, THE App_Shell SHALL render a rule monitoring dashboard with mock MetricCards for total evaluations, pass rate, violations, and trend charts
5. WHEN a user navigates to /rules/policies, THE App_Shell SHALL render a Data_Table of mock policies with columns for name, scope, enforcement level, and associated rules count
6. WHEN a user navigates to /rules/governance, THE App_Shell SHALL render a governance overview page with mock compliance scores, data classification tags, and ownership assignments
7. WHEN a user navigates to /rules/simulation, THE App_Shell SHALL render a rule simulation page with mock sample data rows, rule selection, and evaluation results showing pass/fail per row

### Requirement 18: Operations Section Pages (5 pages)

**User Story:** As a platform operator, I want to monitor system health, agent runs, alerts, performance metrics, and resource usage, so that I can ensure platform reliability.

#### Acceptance Criteria

1. WHEN a user navigates to /operations/dashboard, THE App_Shell SHALL render an operations dashboard with mock health status indicators for all backend services and MetricCards for uptime, error rate, and request throughput
2. WHEN a user navigates to /operations/agent-runs, THE App_Shell SHALL render a Data_Table of mock agent run logs with columns for agent name, run ID, status, duration, tokens used, and started at
3. WHEN a user navigates to /operations/alerts, THE App_Shell SHALL render a Data_Table of mock alerts with columns for severity, source, message, timestamp, and acknowledged status
4. WHEN a user navigates to /operations/performance, THE App_Shell SHALL render a performance page with mock latency charts, throughput graphs, and error rate trends
5. WHEN a user navigates to /operations/usage, THE App_Shell SHALL render a usage page with mock resource consumption charts for compute, storage, API calls, and token usage by workspace

### Requirement 19: Admin Section Pages (5 pages)

**User Story:** As a platform administrator, I want to manage users, workspaces, audit logs, security settings, and billing, so that I can control platform access and governance.

#### Acceptance Criteria

1. WHEN a user with the "admin" role navigates to /admin/users, THE App_Shell SHALL render a Data_Table of mock users with columns for name, email, role, status, last login, and row actions (edit, deactivate)
2. WHEN a user with the "admin" role navigates to /admin/workspaces, THE App_Shell SHALL render a Data_Table of mock workspaces with columns for name, owner, member count, plan, and created date
3. WHEN a user with the "admin" role navigates to /admin/audit, THE App_Shell SHALL render a Data_Table of mock audit log entries with columns for timestamp, user, action, resource, and IP address
4. WHEN a user with the "admin" role navigates to /admin/security, THE App_Shell SHALL render a security settings page with mock OIDC configuration, session timeout settings, and IP allowlist
5. WHEN a user with the "admin" role navigates to /admin/billing, THE App_Shell SHALL render a billing page with mock plan details, usage summary, invoice history, and payment method


### Requirement 20: Accessibility

**User Story:** As a user with accessibility needs, I want the platform to be fully navigable via keyboard and compatible with screen readers, so that I can use all features without barriers.

#### Acceptance Criteria

1. THE App_Shell SHALL render a Skip_Nav link as the first focusable element on every page that jumps focus to the main content area
2. THE App_Shell SHALL ensure all interactive elements are reachable via Tab key in logical DOM order
3. WHEN a modal or dialog is open, THE App_Shell SHALL trap focus inside the dialog and close it when the user presses Escape
4. THE App_Shell SHALL associate all form inputs with labels via htmlFor/id and link error messages via aria-describedby
5. THE App_Shell SHALL use aria-live="polite" regions for dynamic content updates including toast notifications and loading states
6. THE App_Shell SHALL set decorative icons to aria-hidden="true" and provide descriptive alt text for informative images
7. THE App_Shell SHALL use proper semantic table markup with thead, th scope="col" for all data tables
8. THE App_Shell SHALL ensure all theme tokens meet WCAG 2.1 AA contrast ratios (4.5:1 for normal text, 3:1 for large text) in both light and dark themes
9. THE App_Shell SHALL use both color and icon/text for error states and never rely on color alone
10. WHEN the user has prefers-reduced-motion enabled, THE App_Shell SHALL disable animations and transitions
11. THE App_Shell SHALL provide visible focus rings on all interactive elements using :focus-visible styling

### Requirement 21: Mock Data Generation

**User Story:** As a frontend developer, I want realistic mock data for all domain types, so that all 65 pages render with representative content during the POC.

#### Acceptance Criteria

1. THE Mock_Data_Service SHALL generate mock data for all domain types: sources, destinations, connectors, data objects, relationships, schemas, contracts, pipelines, pipeline runs, pipeline nodes, agents, prompts, tools, RAG contexts, AI models, reports, dashboards, rules, policies, alerts, users, workspaces, audit logs, and billing records
2. THE Mock_Data_Service SHALL generate mock data with realistic field values including UUIDs for IDs, ISO 8601 timestamps, valid enum values for status fields, and human-readable names
3. THE Mock_Data_Service SHALL generate at least 20 records per domain type to support pagination testing
4. THE Mock_Data_Service SHALL generate mock metric values for all dashboard MetricCards including total counts, percentages, durations, and trend directions
5. THE Mock_Data_Service SHALL generate mock chart data arrays for sparklines, bar charts, line charts, and pie charts used in dashboard and report pages
6. THE Mock_Data_Service SHALL return data wrapped in the ApiEnvelope format with correct pagination meta when paginated endpoints are called
7. THE Mock_Data_Service SHALL generate mock pipeline graph data with nodes (source, transform, destination) and edges for the pipeline builder visualization

### Requirement 22: State Persistence

**User Story:** As a platform user, I want my preferences and view settings to persist across sessions, so that I do not have to reconfigure the UI every time I return.

#### Acceptance Criteria

1. THE Storage_Utility SHALL be SSR-safe and perform no-ops during server-side rendering
2. WHEN reading a value from storage, THE Storage_Utility SHALL validate it against the provided Zod schema and return the default value if validation fails
3. THE App_Shell SHALL persist the following preferences to localStorage: theme, sidebar collapsed state, table page size, and last visited section
4. WHEN the application loads, THE App_Shell SHALL restore persisted preferences in order: theme, auth session, sidebar state, and last visited section

### Requirement 23: Error Handling in POC Context

**User Story:** As a platform user, I want clear error feedback when mock operations fail, so that the error handling patterns are established for the real backend integration.

#### Acceptance Criteria

1. WHEN the Mock_API_Client simulates an HTTP 400 response, THE App_Shell SHALL display field-level validation errors on the corresponding form fields
2. WHEN the Auth_Provider detects an expired or invalid token, THE Auth_Provider SHALL redirect to the /login page
3. WHEN the Mock_API_Client simulates an HTTP 403 response, THE Toast_Provider SHALL display an "Access Denied" toast
4. WHEN the Mock_API_Client simulates an HTTP 404 response, THE App_Shell SHALL display an empty state or "Resource not found" message
5. WHEN the Mock_API_Client simulates an HTTP 500 response, THE Toast_Provider SHALL display a generic error toast with a Retry action
6. IF Keycloak is unreachable during login or token refresh, THEN THE App_Shell SHALL display an "Authentication service unavailable" page with a retry button

### Requirement 24: Docker Containerization

**User Story:** As a DevOps engineer, I want the frontend POC to be containerized and connectable to Keycloak in the root docker-compose, so that the full auth flow works in the development environment.

#### Acceptance Criteria

1. THE App_Shell SHALL provide a development Dockerfile that mounts source code as a volume and runs the Next.js dev server on port 3000
2. THE App_Shell SHALL provide a docker-compose service definition that can be included in the root docker-compose via extends or profiles
3. THE App_Shell SHALL configure environment variables for Keycloak URL, Keycloak realm, Keycloak client ID, and the application base URL
4. THE App_Shell SHALL connect to the Keycloak instance running in the root docker-compose network
5. THE App_Shell SHALL use a .env.local file for local development and environment variable injection for Docker deployment
6. THE App_Shell SHALL expose port 3000 and accept NEXT_PUBLIC_KEYCLOAK_URL, NEXT_PUBLIC_KEYCLOAK_REALM, and NEXT_PUBLIC_KEYCLOAK_CLIENT_ID as environment variables
