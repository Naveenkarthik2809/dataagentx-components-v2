# Requirements Document

## Introduction

This feature enhances the schema browser and related data connection flows in the DataAgentX frontend. The changes address five areas: persisting schema discovery state across page refreshes using Zustand localStorage middleware, eagerly fetching schema discovery data when opening a pipeline and re-fetching when the schema browser is opened, pre-loading node-types and system-runtimes data at login time, implementing a fallback-to-API pattern for existing connection selection, and updating the connection wizard step indicator to use numeric-only labels with hover tooltips plus a close icon.

## Glossary

- **Schema_Discovery_Store**: The Zustand store (`schema-discovery-store.ts`) that manages schema tree data, column cache, and discovery context for the schema browser.
- **Schema_Browser_Store**: The Zustand store (`schema-browser-store.ts`) that manages schema browser UI state including expanded nodes, search query, and table creation.
- **Pipeline_Node_Types_Store**: The Zustand store (`pipeline-node-types-store.ts`) that fetches and caches pipeline node type definitions from the backend.
- **System_Runtimes_Store**: The Zustand store (`system-runtimes-store.ts`) that fetches and caches available system runtimes from the backend.
- **Auth_Provider**: The React context provider (`auth-provider.tsx`) that manages authentication state and runs post-login initialization logic.
- **Connection_Wizard_Panel**: The sliding panel component (`connection-wizard-panel.tsx`) that renders the multi-step connection creation wizard.
- **Step_Indicator**: The component (`step-indicator.tsx`) that renders step numbers and labels in the connection wizard.
- **Data_Sources_Store**: The Zustand store (`data-sources-store.ts`) that manages the list of saved data source connections.
- **Persist_Middleware**: The Zustand `persist` middleware that serializes store state to localStorage and rehydrates on page load.
- **Stale_Threshold**: A configurable time duration after which cached connection data is considered stale and requires re-fetching from the API.

## Requirements

### Requirement 1: Persist Schema Discovery State

**User Story:** As a user, I want my schema browser discovery data to survive page refreshes, so that I do not have to re-discover schemas every time I reload the application.

#### Acceptance Criteria

1. THE Schema_Discovery_Store SHALL use Persist_Middleware to serialize the schema tree, columns cache, resolved runtime type, resolution mode, discovery context, and loaded flag to localStorage.
2. WHEN the application loads, THE Schema_Discovery_Store SHALL rehydrate persisted state from localStorage.
3. WHEN the schema tree is successfully fetched from the API, THE Schema_Discovery_Store SHALL persist the updated state to localStorage.
4. THE Schema_Discovery_Store SHALL use a versioned storage key to allow cache invalidation on schema changes.
5. THE Schema_Browser_Store SHALL use Persist_Middleware to serialize the expanded nodes and search query to localStorage.
6. WHEN the application loads, THE Schema_Browser_Store SHALL rehydrate the expanded nodes and search query from localStorage.

### Requirement 2: Eager and Background Schema Discovery Fetching

**User Story:** As a user, I want schema discovery to start loading when I open a pipeline and refresh when I open the schema browser, so that the schema browser is ready quickly and always shows current data.

#### Acceptance Criteria

1. WHEN a pipeline is opened, THE Schema_Discovery_Store SHALL initiate a schema tree fetch using the pipeline's system runtime context.
2. WHEN the schema browser panel is opened, THE Schema_Discovery_Store SHALL initiate a background re-fetch of the schema tree regardless of the loaded flag.
3. WHILE the background re-fetch is in progress, THE Schema_Discovery_Store SHALL continue to display the previously cached schema tree data.
4. WHEN the background re-fetch completes successfully, THE Schema_Discovery_Store SHALL replace the cached schema tree with the fresh data.
5. IF the background re-fetch fails, THEN THE Schema_Discovery_Store SHALL retain the previously cached schema tree and set the error state.

### Requirement 3: Pre-load Node Types and System Runtimes at Login

**User Story:** As a user, I want node types and system runtimes to be loaded immediately after login, so that pipeline creation flows are responsive without waiting for initial data fetches.

#### Acceptance Criteria

1. WHEN the user is authenticated, THE Auth_Provider SHALL invoke the Pipeline_Node_Types_Store fetch action during post-login initialization.
2. WHEN the user is authenticated, THE Auth_Provider SHALL invoke the System_Runtimes_Store fetch action during post-login initialization.
3. THE Pipeline_Node_Types_Store SHALL skip the fetch if the loaded flag is already true.
4. THE System_Runtimes_Store SHALL skip the fetch if the loaded flag is already true.
5. IF the node types fetch fails during post-login initialization, THEN THE Auth_Provider SHALL allow the application to continue loading without blocking the user.
6. IF the system runtimes fetch fails during post-login initialization, THEN THE Auth_Provider SHALL allow the application to continue loading without blocking the user.

### Requirement 4: Connection Selection with API Fallback

**User Story:** As a user, I want the "select existing connection" flow to check the API when my local cache is empty or stale, so that I always see the most up-to-date list of available connections.

#### Acceptance Criteria

1. WHEN the user opens the existing connection selector, THE Data_Sources_Store SHALL first check for cached connection data in Zustand state.
2. IF the cached connection data is empty or older than the Stale_Threshold, THEN THE Data_Sources_Store SHALL fetch the connection list from the API.
3. WHILE the API fetch is in progress, THE Data_Sources_Store SHALL display a loading indicator to the user.
4. WHEN the API fetch completes successfully, THE Data_Sources_Store SHALL update the cached connection list and record the fetch timestamp.
5. IF the cached connection data exists and is within the Stale_Threshold, THEN THE Data_Sources_Store SHALL use the cached data without making an API call.
6. IF the API fetch fails, THEN THE Data_Sources_Store SHALL display the stale cached data with an error notification indicating the data may be outdated.

### Requirement 5: Connection Wizard Step Indicator Redesign

**User Story:** As a user, I want the connection wizard steps to show only numbers with hover tooltips and have a visible close icon, so that the wizard panel is compact and easy to dismiss.

#### Acceptance Criteria

1. THE Step_Indicator SHALL render step numbers without text labels regardless of the compact prop value.
2. WHEN the user hovers over a step number, THE Step_Indicator SHALL display a tooltip showing the full step label text.
3. THE Step_Indicator SHALL display the tooltip with accessible attributes including role and aria-label.
4. THE Connection_Wizard_Panel SHALL render a close icon button in the top-right corner of the wizard header.
5. WHEN the user clicks the close icon, THE Connection_Wizard_Panel SHALL close the wizard and reset the wizard state.
6. THE close icon button SHALL include an accessible aria-label with the value "Close wizard".
