# Requirements Document

## Introduction

This document defines the requirements for the DataAgentX Frontend Platform — a comprehensive data/AI platform frontend built with Next.js 16, React 19, TypeScript 5.9, Tailwind CSS 4, and shadcn/ui. The platform provides 65 pages across 10 sections covering data ingestion, model management, pipeline orchestration, AI agent building, reporting, rule engines, operations monitoring, and administration. All backend communication is routed through a Django API Gateway, authentication is handled via Keycloak (OIDC/RBAC), and the application is containerized with Docker.

## Glossary

- **App_Shell**: The root layout component that wraps all authenticated pages, providing sidebar, topbar, and provider composition
- **Auth_Provider**: The Keycloak OIDC authentication context provider managing tokens, user identity, and session lifecycle
- **API_Client**: The centralized HTTP client layer that communicates with the Django API Gateway, handling token injection, envelope unwrapping, and error mapping
- **Middleware**: The Next.js middleware that intercepts route requests for authentication and role-based access control
- **Zustand_Store**: A client-side state management store (one global for auth/workspace, one per platform section) using the Zustand library
- **Pipeline_Builder**: The visual drag-and-drop interface for designing ETL pipeline DAGs
- **Pipeline_Validator**: The client-side algorithm that validates pipeline graphs for cycles, disconnected nodes, and missing configurations
- **Rule_Engine**: The client-side condition evaluation engine that matches rule conditions against data rows
- **Serializer_Service**: The service that converts between visual ETL pipeline configurations and executable code (SQL, Python, YAML)
- **Executor_Service**: The service that submits code for sandboxed execution and streams results via WebSocket
- **Health_Service**: The service that checks backend liveness and readiness without authentication
- **Theme_Provider**: The next-themes wrapper providing light, dark, and system-preferred theme support via CSS custom properties
- **URL_State_Hook**: The useUrlState hook that synchronizes component state with URL query parameters for deep linking
- **Data_Table**: The reusable table component wrapping TanStack Table with pagination, sorting, filtering, and selection
- **Search_Filter**: The reusable search and filter bar component supporting text search, select, multi-select, and date-range filters
- **Toast_Provider**: The Sonner-based notification system for success, error, warning, info, and loading toasts
- **Confirm_Dialog**: The accessible confirmation dialog used for destructive actions
- **Code_Editor**: The Monaco-based code editor component supporting Python, SQL, JSON, YAML, and JavaScript
- **Skip_Nav**: The skip-to-content accessibility link rendered as the first focusable element on every page
- **Storage_Utility**: The SSR-safe localStorage/sessionStorage wrapper with Zod validation on read
- **Sentry_Client**: The Sentry browser SDK for error tracking, performance monitoring, and session replay

## Requirements

### Requirement 1: Authentication and Session Management

**User Story:** As a platform user, I want to authenticate via Keycloak OIDC, so that my identity is verified and my session is securely managed.

#### Acceptance Criteria

1. WHEN a user navigates to a protected route without a valid token, THE Middleware SHALL redirect the user to the /login page with the original URL preserved as a return URL
2. WHEN a user completes Keycloak OIDC login, THE Auth_Provider SHALL exchange the authorization code for access, refresh, and ID tokens and store them in httpOnly cookies
3. WHEN a user has a valid access token, THE Middleware SHALL decode the JWT, extract user roles, and inject user context into request headers for server components
4. WHEN an access token expires, THE Auth_Provider SHALL attempt to refresh the session using the refresh token before making the API request
5. IF the refresh token is invalid or expired, THEN THE Auth_Provider SHALL terminate the session, clear all stored tokens, and redirect the user to the /login page
6. WHEN a user initiates logout, THE Auth_Provider SHALL terminate the Keycloak session, reset all auth state to defaults, and redirect to the /login page
7. THE Middleware SHALL allow public routes (/login, /callback, /_next, /favicon.ico) to pass through without authentication checks

### Requirement 2: Role-Based Access Control

**User Story:** As a platform administrator, I want to restrict access to certain pages based on user roles, so that sensitive operations are protected.

#### Acceptance Criteria

1. WHEN a user without the "admin" role navigates to any /admin route, THE Middleware SHALL redirect the user to /overview/dashboard
2. WHEN rendering navigation items, THE App_Shell SHALL hide navigation entries where the user does not have the requiredRole
3. THE Auth_Provider SHALL expose a hasRole function that returns true if the authenticated user possesses the specified role
4. THE API_Client SHALL include the Bearer access token in the Authorization header of every API request

### Requirement 3: API Client and Response Envelope Handling

**User Story:** As a frontend developer, I want a centralized API client that handles authentication, error mapping, and response unwrapping, so that all backend communication is consistent and reliable.

#### Acceptance Criteria

1. WHEN the backend returns a response with success=true, THE API_Client SHALL unwrap the ApiEnvelope and return the data field as the typed result
2. WHEN the backend returns a response with success=false, THE API_Client SHALL throw an ApiError containing the message from the envelope
3. WHEN the backend returns HTTP 401, THE API_Client SHALL invoke the onUnauthorized callback and throw an ApiError
4. WHEN the backend returns HTTP 400 with field-level validation details, THE API_Client SHALL include the details in the thrown ApiError for form error mapping
5. THE API_Client SHALL set the Content-Type header to application/json for all POST and PUT requests
6. THE API_Client SHALL include the /api/v1/ version prefix in the base URL for all requests
7. WHEN uploading a file, THE API_Client SHALL use multipart/form-data encoding and invoke the onProgress callback with a percentage value between 0 and 100

### Requirement 4: Zustand State Management

**User Story:** As a frontend developer, I want predictable state management with clear loading and error states, so that the UI accurately reflects data fetching status.

#### Acceptance Criteria

1. WHEN a Zustand_Store fetch action begins, THE Zustand_Store SHALL set the corresponding loading flag to true
2. WHEN a Zustand_Store fetch action completes successfully, THE Zustand_Store SHALL set the loading flag to false and populate the data array from the API response
3. IF a Zustand_Store fetch action fails, THEN THE Zustand_Store SHALL set the loading flag to false, set the error field with the error message, and leave the data array unchanged
4. WHEN a Zustand_Store delete action is called, THE Zustand_Store SHALL remove the item from the local array and clear the selectedItem if it matches the deleted ID
5. WHEN a Zustand_Store reset action is called, THE Zustand_Store SHALL restore all state fields to their initial default values

### Requirement 5: Form Validation

**User Story:** As a platform user, I want immediate feedback on form input errors, so that I can correct mistakes before submission.

#### Acceptance Criteria

1. THE App_Shell SHALL validate all form inputs against Zod schemas before allowing submission via React Hook Form
2. WHEN a form field fails Zod validation, THE App_Shell SHALL display the field-level error message adjacent to the invalid field
3. WHEN the backend returns HTTP 400 with field-level error details, THE App_Shell SHALL map each server error to the corresponding form field using form.setError
4. WHEN a form submission fails due to a non-field server error, THE Toast_Provider SHALL display an error toast with the server message
5. WHEN a form submission fails, THE App_Shell SHALL retain all user-entered data in the form fields

### Requirement 6: Pipeline Graph Validation

**User Story:** As a data engineer, I want the pipeline builder to validate my pipeline graph before execution, so that I can catch structural errors early.

#### Acceptance Criteria

1. WHEN a user requests pipeline execution, THE Pipeline_Validator SHALL check the pipeline graph for cycles using depth-first search and report any cycle as a validation error
2. WHEN a pipeline graph contains a node with no incoming or outgoing edges and the graph has more than one node, THE Pipeline_Validator SHALL report a warning for the disconnected node
3. WHEN a pipeline node has an empty or missing configuration, THE Pipeline_Validator SHALL report a validation error identifying the node and its type
4. WHEN a pipeline graph lacks at least one source node or at least one destination node, THE Pipeline_Validator SHALL report a validation error
5. WHEN the Pipeline_Validator returns errors, THE Pipeline_Builder SHALL highlight invalid nodes with red borders, display error messages inline on each node, and disable the Run button
6. THE Pipeline_Validator SHALL return a valid=true result only when zero validation errors are found

### Requirement 7: Rule Condition Evaluation

**User Story:** As a data governance user, I want to define rule conditions that are evaluated against data rows, so that I can enforce data quality policies.

#### Acceptance Criteria

1. WHEN evaluating rule conditions against a data row, THE Rule_Engine SHALL return true only if all AND-grouped conditions match
2. WHEN evaluating OR-grouped conditions, THE Rule_Engine SHALL return true if at least one condition in the OR group matches
3. THE Rule_Engine SHALL support the following operators: eq, neq, gt, gte, lt, lte, in, not_in, contains, regex, is_null, is_not_null
4. WHEN a field value is null or undefined and the operator is is_null, THE Rule_Engine SHALL return true
5. WHEN a field value is null or undefined and the operator is is_not_null, THE Rule_Engine SHALL return false
6. THE Rule_Engine SHALL evaluate conditions without producing side effects on the input data row

### Requirement 8: Theme Support

**User Story:** As a platform user, I want to switch between light, dark, and system-preferred themes, so that I can use the platform comfortably in any lighting condition.

#### Acceptance Criteria

1. THE Theme_Provider SHALL support three theme modes: light, dark, and system (follows OS preference)
2. WHEN the user selects a theme, THE Theme_Provider SHALL persist the preference to localStorage under the key "dataagentx-theme"
3. WHEN the application loads, THE Theme_Provider SHALL restore the previously selected theme from localStorage
4. THE Theme_Provider SHALL apply the theme using the class strategy on the HTML element so that Tailwind dark: variants work natively
5. THE App_Shell SHALL define all colors as HSL CSS custom properties on :root (light) and .dark (dark) following the shadcn/ui convention
6. THE App_Shell SHALL reference only CSS custom property tokens via Tailwind classes and never use hardcoded color values

### Requirement 9: URL State Synchronization and Deep Linking

**User Story:** As a platform user, I want filters, pagination, sorting, and tab selections to be reflected in the URL, so that I can share links, bookmark views, and use browser back/forward navigation.

#### Acceptance Criteria

1. WHEN a user changes a filter, page, sort, or tab on a page that uses URL_State_Hook, THE URL_State_Hook SHALL update the URL query parameters via router.replace without creating a new history entry
2. WHEN a user refreshes the page, THE URL_State_Hook SHALL restore the exact same view state from the URL query parameters
3. WHEN a URL query parameter is missing, THE URL_State_Hook SHALL fall back to the default value defined in the Zod schema
4. WHEN a URL query parameter contains an invalid value, THE URL_State_Hook SHALL fall back to the default value defined in the Zod schema
5. WHEN rapid state updates occur, THE URL_State_Hook SHALL debounce URL updates at 150ms to prevent URL thrashing
6. WHEN the user navigates using browser back/forward buttons, THE URL_State_Hook SHALL restore the previous URL state correctly

### Requirement 10: Data Source Management

**User Story:** As a data engineer, I want to connect, configure, and manage data sources, so that I can ingest data into the platform.

#### Acceptance Criteria

1. WHEN a user selects a connector type, THE App_Shell SHALL fetch the connector configuration schema from the API and generate a dynamic form using Zod validation
2. WHEN a user submits connection credentials, THE App_Shell SHALL test the connection via the API before creating the source
3. IF the connection test fails, THEN THE App_Shell SHALL display the connection error to the user without creating the source
4. WHEN a source is created successfully, THE Zustand_Store SHALL append the new source to the sources list and re-render the source explorer
5. WHEN a source discovery workflow completes, THE App_Shell SHALL receive a WebSocket notification and update the source status to ready
6. WHEN listing sources, THE App_Shell SHALL support pagination, search, status filtering, and sorting via URL state synchronization

### Requirement 11: Pipeline Execution and Monitoring

**User Story:** As a data engineer, I want to execute pipelines and monitor their progress in real time, so that I can track data processing workflows.

#### Acceptance Criteria

1. WHEN a user clicks Run Pipeline, THE Pipeline_Builder SHALL first validate the pipeline graph and only proceed if validation passes
2. WHEN a pipeline run is submitted, THE App_Shell SHALL receive a run ID and subscribe to WebSocket updates for that run
3. WHILE a pipeline is executing, THE Pipeline_Builder SHALL update individual node statuses in real time as WebSocket messages arrive
4. WHEN a pipeline run completes, THE App_Shell SHALL display the final status and update the pipeline store
5. WHEN a user enables dry_run mode, THE App_Shell SHALL submit the pipeline with dry_run=true and display the preview results including sample output, schema, and warnings
6. WHEN a user cancels a running pipeline, THE App_Shell SHALL send a cancel request and update the run status to cancelled

### Requirement 12: ETL Serialization

**User Story:** As a data engineer, I want to convert between visual pipeline configurations and executable code, so that I can work in both visual and code modes.

#### Acceptance Criteria

1. WHEN a user requests config-to-code conversion, THE Serializer_Service SHALL send the ETL stage configurations and target language to the backend and return the generated code
2. WHEN a user requests code-to-config conversion, THE Serializer_Service SHALL send the code and language to the backend and return the reconstructed ETL stage configurations
3. THE Serializer_Service SHALL support SQL, Python, and YAML as target languages
4. THE Serializer_Service SHALL include runtime engine selection in serialization requests

### Requirement 13: Code Execution

**User Story:** As a data engineer, I want to execute SQL and Python code interactively with real-time output streaming, so that I can test and debug data transformations.

#### Acceptance Criteria

1. WHEN a user submits code for execution, THE Executor_Service SHALL return a job_id immediately with HTTP 202 status without blocking the UI
2. WHEN a code execution is running, THE Executor_Service SHALL stream logs and output via WebSocket using the ExecutionStreamMessage format
3. WHEN a user cancels a running execution, THE Executor_Service SHALL send a cancel request to the backend
4. THE Executor_Service SHALL support SQL and Python as execution languages
5. WHEN a code execution completes, THE Executor_Service SHALL return the result including output data, execution duration, rows processed, and any warnings or errors

### Requirement 14: Agent Building and Deployment

**User Story:** As an AI developer, I want to build, configure, test, and deploy AI agents with prompts, tools, and RAG contexts, so that I can create intelligent automation workflows.

#### Acceptance Criteria

1. WHEN a user creates a new agent, THE App_Shell SHALL fetch available prompts and tools from the API and present them for selection
2. WHEN a user configures an agent, THE App_Shell SHALL validate the agent configuration against the agentSchema Zod schema including temperature (0-2), maxTokens (1-128000), and topP (0-1)
3. WHEN a user tests an agent, THE App_Shell SHALL submit a test request to the API and stream the response back to the user
4. WHEN a user deploys an agent, THE App_Shell SHALL send a deploy request and update the agent status in the Zustand_Store
5. WHEN a user configures RAG context, THE App_Shell SHALL allow selection of existing RAG contexts and configuration of retrieval parameters (topK, scoreThreshold, strategy)

### Requirement 15: Health Monitoring

**User Story:** As a platform operator, I want to view the health status of all backend services, so that I can identify and respond to system issues.

#### Acceptance Criteria

1. THE Health_Service SHALL check backend liveness via GET /health/live without requiring authentication
2. THE Health_Service SHALL check backend readiness via GET /health/ready and return per-provider health status
3. WHEN the readiness check returns unhealthy providers, THE App_Shell SHALL display the degraded or down status for each affected provider on the operations dashboard
4. THE App_Shell SHALL display health status for storage, config, workflow, auth, compute, observability (metrics, logs, traces), and runtime engine providers

### Requirement 16: Workspace Management

**User Story:** As a platform administrator, I want to manage workspace settings and team members, so that I can control the platform environment.

#### Acceptance Criteria

1. WHEN a user is authenticated, THE Zustand_Store SHALL fetch and populate the workspace context from the API
2. WHEN an admin updates workspace settings, THE Zustand_Store SHALL send the update to the API and refresh the local workspace state
3. THE App_Shell SHALL include workspace context in all API requests via headers or path parameters
4. THE App_Shell SHALL prevent users from accessing resources belonging to other workspaces

### Requirement 17: Error Handling

**User Story:** As a platform user, I want clear and actionable error feedback, so that I can understand what went wrong and how to recover.

#### Acceptance Criteria

1. WHEN the API returns HTTP 400, THE App_Shell SHALL display field-level validation errors from the response body on the corresponding form fields
2. WHEN the API returns HTTP 401, THE Auth_Provider SHALL attempt token refresh and redirect to login if refresh fails
3. WHEN the API returns HTTP 403, THE Toast_Provider SHALL display an "Access Denied" toast without redirecting the user
4. WHEN the API returns HTTP 404, THE App_Shell SHALL display an empty state or "Resource not found" page
5. WHEN the API returns HTTP 429, THE Toast_Provider SHALL display a "Too many requests" toast with a retry-after countdown
6. WHEN the API returns HTTP 500 or higher, THE Toast_Provider SHALL display a generic error toast with a Retry action
7. WHEN a WebSocket connection drops during real-time monitoring, THE App_Shell SHALL display a "Connection lost" banner and attempt reconnection with exponential backoff (1s, 2s, 4s, 8s, 16s) up to 5 attempts
8. WHEN a WebSocket reconnects after disconnection, THE App_Shell SHALL fetch the latest state via REST API to synchronize missed updates
9. IF Keycloak is unreachable during login or token refresh, THEN THE App_Shell SHALL display an "Authentication service unavailable" page with a retry button without exposing internal service details
10. WHEN a file upload fails mid-transfer, THE App_Shell SHALL show the upload progress bar in an error state with the file name and offer a Retry button

### Requirement 18: Optimistic Updates

**User Story:** As a platform user, I want immediate UI feedback when I perform actions, so that the interface feels responsive.

#### Acceptance Criteria

1. WHEN an optimistic update is initiated, THE Zustand_Store SHALL capture the previous state before applying the mutation locally
2. WHEN the API call for an optimistic update succeeds, THE Zustand_Store SHALL reconcile the local state with the server response
3. IF the API call for an optimistic update fails, THEN THE Zustand_Store SHALL revert the state to the captured previous state and THE Toast_Provider SHALL display an error toast
4. THE Zustand_Store SHALL ensure that stale optimistic state is never persisted to localStorage

### Requirement 19: Accessibility

**User Story:** As a user with accessibility needs, I want the platform to be fully navigable via keyboard and compatible with screen readers, so that I can use all features without barriers.

#### Acceptance Criteria

1. THE App_Shell SHALL render a Skip_Nav link as the first focusable element on every page that jumps focus to the main content area
2. THE App_Shell SHALL ensure all interactive elements are reachable via Tab key in logical DOM order
3. WHEN a modal or dialog is open, THE App_Shell SHALL trap focus inside the dialog and close it when the user presses Escape
4. THE App_Shell SHALL associate all form inputs with labels via htmlFor/id and link error messages via aria-describedby
5. THE App_Shell SHALL use aria-live="polite" regions for dynamic content updates including toast notifications, loading states, and real-time status changes
6. THE App_Shell SHALL set decorative icons to aria-hidden="true" and provide descriptive alt text for informative images
7. THE App_Shell SHALL use proper semantic table markup with thead, th scope="col" for all data tables
8. THE App_Shell SHALL ensure all theme tokens meet WCAG 2.1 AA contrast ratios (4.5:1 for normal text, 3:1 for large text) in both light and dark themes
9. THE App_Shell SHALL ensure interactive elements have a minimum 44x44px touch target on mobile
10. THE App_Shell SHALL use both color and icon/text for error states and never rely on color alone
11. WHEN the user has prefers-reduced-motion enabled, THE App_Shell SHALL disable animations and transitions
12. THE App_Shell SHALL provide visible focus rings on all interactive elements using :focus-visible styling

### Requirement 20: Security

**User Story:** As a platform administrator, I want the frontend to follow security best practices, so that user data and credentials are protected.

#### Acceptance Criteria

1. THE Auth_Provider SHALL store access tokens in httpOnly cookies and never in localStorage
2. THE App_Shell SHALL set SameSite=Strict on authentication cookies and include a Django CSRF token via X-CSRFToken header on all POST, PUT, and DELETE requests
3. THE App_Shell SHALL validate all user inputs with Zod schemas before submission
4. WHEN rendering user-provided HTML content, THE App_Shell SHALL sanitize it with DOMPurify before using dangerouslySetInnerHTML
5. THE App_Shell SHALL configure Content-Security-Policy headers with default-src 'self', script-src 'self', and connect-src whitelisted to the API gateway and Keycloak
6. THE App_Shell SHALL display only secret references (IDs and names) in the UI and never expose secret values
7. THE App_Shell SHALL implement client-side request throttling to complement server-side rate limits

### Requirement 21: State Persistence

**User Story:** As a platform user, I want my preferences and view settings to persist across sessions, so that I do not have to reconfigure the UI every time I return.

#### Acceptance Criteria

1. THE Storage_Utility SHALL be SSR-safe and perform no-ops during server-side rendering
2. WHEN reading a value from storage, THE Storage_Utility SHALL validate it against the provided Zod schema and return the default value if validation fails
3. THE App_Shell SHALL persist the following preferences to localStorage: theme, sidebar collapsed state, table page size, source explorer view mode, last visited section, data table column visibility, and filter presets
4. THE App_Shell SHALL persist pipeline builder zoom/pan state to sessionStorage so it survives in-page navigation but clears on tab close
5. WHEN the application loads, THE App_Shell SHALL restore persisted preferences in order: theme, auth session, workspace, sidebar state, and last visited section

### Requirement 22: Error Tracking and Monitoring

**User Story:** As a platform operator, I want unhandled exceptions and API errors to be captured and reported, so that the team can diagnose and fix issues.

#### Acceptance Criteria

1. WHEN an unhandled exception occurs, THE Sentry_Client SHALL capture it with user context (userId, email, role, workspaceId) and breadcrumbs
2. WHEN an API error (4xx/5xx) occurs, THE Sentry_Client SHALL capture it with the endpoint, status code, and request context
3. THE Sentry_Client SHALL send no PII beyond userId and email to Sentry
4. THE Sentry_Client SHALL upload source maps during CI builds for readable stack traces
5. THE Sentry_Client SHALL collect Core Web Vitals (LCP, FID, CLS, INP, TTFB) and report them to Sentry Performance

### Requirement 23: Sidebar Navigation

**User Story:** As a platform user, I want a sidebar that reflects my current location and adapts to my screen size, so that I can navigate the platform efficiently.

#### Acceptance Criteria

1. WHEN a user navigates to a route, THE App_Shell SHALL highlight the corresponding section in the sidebar
2. THE App_Shell SHALL support collapsing and expanding the sidebar, persisting the collapsed state to localStorage
3. THE App_Shell SHALL render the sidebar in a collapsed state on mobile viewports
4. THE App_Shell SHALL hide navigation items for which the user does not have the required role

### Requirement 24: Shared UI Components

**User Story:** As a frontend developer, I want a consistent set of reusable UI components, so that all platform sections have a uniform look and behavior.

#### Acceptance Criteria

1. THE Data_Table SHALL support server-side pagination, sorting, column filtering, row selection, row actions, loading skeletons, and empty state rendering
2. THE Search_Filter SHALL support text search with debounced input, select filters, multi-select filters, and date-range filters
3. THE Toast_Provider SHALL support success, error, warning, info, and loading toast types with optional action buttons
4. THE Confirm_Dialog SHALL use role="alertdialog" with aria-describedby, trap focus while open, and close on Escape or Cancel without performing the action
5. THE Code_Editor SHALL support Python, SQL, JSON, YAML, and JavaScript languages with optional read-only mode, minimap, and line numbers
6. THE App_Shell SHALL render a StatusBadge component that displays status with both color and label text, and supports an animated pulse for running states

### Requirement 25: Pagination Consistency

**User Story:** As a platform user, I want pagination to work correctly across all list views, so that I can browse large datasets reliably.

#### Acceptance Criteria

1. WHEN a user changes the page, THE Data_Table SHALL trigger a new API call with the correct page offset and page size
2. THE Data_Table SHALL ensure that page multiplied by pageSize does not exceed totalCount
3. WHEN the API returns paginated results, THE Data_Table SHALL display the pagination metadata including current page, total pages, and total count

### Requirement 26: WebSocket Real-Time Updates

**User Story:** As a platform user, I want real-time updates for long-running operations, so that I can monitor progress without manually refreshing.

#### Acceptance Criteria

1. WHEN a WebSocket connection is established for a pipeline run, THE App_Shell SHALL update node statuses in the pipeline store as messages arrive
2. WHEN a WebSocket connection is established for code execution, THE App_Shell SHALL stream log, output, error, and complete messages to the UI
3. WHEN a WebSocket connection drops, THE App_Shell SHALL attempt reconnection with exponential backoff up to 5 attempts
4. IF all WebSocket reconnection attempts fail, THEN THE App_Shell SHALL display an error state to the user

### Requirement 27: Dry Run and Preview

**User Story:** As a data engineer, I want to preview pipeline execution results before committing to a full run, so that I can verify transformations on sample data.

#### Acceptance Criteria

1. WHEN a user enables dry_run mode, THE App_Shell SHALL submit the pipeline with dry_run=true and a configurable sample_size (default 100 records)
2. WHEN a dry run completes, THE App_Shell SHALL display the preview including input record count, output record count, sample output, output schema, and warnings
3. THE App_Shell SHALL display dry run jobs with a _dry_run suffix in job listings to distinguish them from full runs
4. THE App_Shell SHALL indicate that dry run output is temporary and auto-cleaned after 1 hour

### Requirement 28: Zod Schema Validation

**User Story:** As a frontend developer, I want all data inputs validated against typed schemas, so that invalid data is caught before reaching the backend.

#### Acceptance Criteria

1. THE App_Shell SHALL validate source creation inputs against createSourceSchema requiring a non-empty name (max 100 chars), a valid connector type, and a non-empty config object
2. THE App_Shell SHALL validate sync configuration inputs against syncConfigSchema requiring valid UUIDs for sourceId and destinationId, a valid cron expression, and at least one selected stream
3. THE App_Shell SHALL validate pipeline inputs against pipelineSchema requiring a non-empty name (max 200 chars) and optional description (max 1000 chars)
4. THE App_Shell SHALL validate agent inputs against agentSchema requiring a non-empty name, a valid UUID for modelId, temperature between 0 and 2, maxTokens between 1 and 128000, and topP between 0 and 1
5. THE App_Shell SHALL validate rule inputs against ruleSchema requiring a non-empty name, a valid rule type, priority between 0 and 1000, at least one condition, and at least one action
6. THE App_Shell SHALL validate prompt inputs against promptSchema requiring a non-empty name, a non-empty template (max 50000 chars), and variable names matching the pattern ^[a-zA-Z_][a-zA-Z0-9_]*$
7. THE App_Shell SHALL validate secret inputs against secretSchema requiring an alphanumeric name with underscores, a valid secret type, and a non-empty value

### Requirement 29: Docker Containerization

**User Story:** As a DevOps engineer, I want the frontend to be containerized for both development and production, so that deployment is consistent and reproducible.

#### Acceptance Criteria

1. THE App_Shell SHALL provide a development Dockerfile that mounts source code as a volume and runs the Next.js dev server on port 3000
2. THE App_Shell SHALL provide a production Dockerfile using multi-stage builds with a non-root user (nextjs:nodejs) and standalone output mode
3. THE App_Shell SHALL provide a docker-compose configuration that exposes port 3000 and accepts backend URLs via environment variables
4. THE App_Shell SHALL configure environment variables for API gateway URL, WebSocket URL, Keycloak URL, Keycloak realm, and Keycloak client ID
