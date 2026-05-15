# Requirements Document

## Introduction

This feature replaces the mock-data-driven source/target picker sidebar on the pipeline canvas with a real-data implementation that reuses the connection page's listing and wizard flow. The sidebar will dynamically list existing connections fetched from the `GET /data-sources` API, allow users to select an existing connection to add as a source or target node, and optionally create a new connection using the same multi-step wizard already used on the Connections page. The implementation follows the established API → Zustand → UI data flow pattern.

## Glossary

- **Pipeline_Canvas**: The React Flow-based visual ETL builder where users compose data pipelines by connecting nodes.
- **Source_Target_Sidebar**: The sidebar panel on the Pipeline Canvas that allows users to add source or target nodes.
- **Data_Source**: A persisted connection record returned by the `GET /data-sources` API, representing a configured database or file connection.
- **Connector_Catalog**: The read-only list of available connector types fetched from `GET /connectors`.
- **Connection_Wizard**: The multi-step panel (Select Connector → Configure Auth → Discover Schema → Review & Submit) used to create or edit a Data_Source.
- **Workspace_Store**: The Zustand store (`workspace-store.ts`) managing pipeline canvas nodes, connections, and UI state.
- **Data_Sources_Store**: The Zustand store (`data-sources-store.ts`) managing CRUD operations and listing for Data_Source records.
- **Connection_Wizard_Store**: The Zustand store (`connection-wizard-store.ts`) managing wizard lifecycle, step state, and submission.
- **Canvas_Node**: A visual node on the Pipeline Canvas representing a source, target, transform, or other pipeline element.

## Requirements

### Requirement 1: Fetch and Display Existing Connections in the Sidebar

**User Story:** As a pipeline builder, I want to see my existing connections listed in the source/target sidebar, so that I can quickly add them as pipeline nodes without re-configuring.

#### Acceptance Criteria

1. WHEN the Source_Target_Sidebar is opened and the Data_Sources_Store has not yet been populated, THE Source_Target_Sidebar SHALL invoke the Data_Sources_Store `fetch` action (the same action used by the Connections page) to retrieve Data_Source records.
2. WHILE the Data_Sources_Store `loading` flag is true, THE Source_Target_Sidebar SHALL display a loading indicator in place of the connection list.
3. IF the Data_Sources_Store fetch fails, THEN THE Source_Target_Sidebar SHALL display the error string returned by the store and SHALL NOT render any connection cards.
4. WHEN Data_Source records are loaded, THE Source_Target_Sidebar SHALL display each Data_Source as a card showing the connection name, connector type, and status, where clicking a card adds the corresponding source or target node to the pipeline canvas.
5. THE Source_Target_Sidebar SHALL reuse the Data_Sources_Store instance (not create a separate store) to ensure data consistency with the Connections page.
6. IF the Data_Sources_Store contains zero Data_Source records after a successful fetch, THEN THE Source_Target_Sidebar SHALL display an empty-state message indicating no connections are available.
7. WHEN the Source_Target_Sidebar is opened and the Data_Sources_Store already contains previously fetched Data_Source records, THE Source_Target_Sidebar SHALL display the existing records without triggering a new fetch.

### Requirement 2: Search and Filter Connections in the Sidebar

**User Story:** As a pipeline builder, I want to search and filter the connections listed in the sidebar, so that I can quickly find the connection I need.

#### Acceptance Criteria

1. THE Source_Target_Sidebar SHALL provide a text search input that filters displayed Data_Source records by performing a case-insensitive substring match against the connection name.
2. THE Source_Target_Sidebar SHALL provide a filter control that filters displayed Data_Source records by connector type, with selectable options derived from the Connector_Catalog store.
3. WHEN the user types in the search input, THE Source_Target_Sidebar SHALL update the displayed list within 300 milliseconds of the last keystroke without additional API calls.
4. WHEN filters are applied, THE Source_Target_Sidebar SHALL show only Data_Source records matching all active filter criteria simultaneously (search text AND connector type).
5. IF no Data_Source records match the active filter criteria, THEN THE Source_Target_Sidebar SHALL display an empty-state message indicating no connections match the current search or filter.
6. WHEN the user clears the search input and resets the connector type filter to its default value, THE Source_Target_Sidebar SHALL display all available Data_Source records.

### Requirement 3: Add Existing Connection as a Source Node

**User Story:** As a pipeline builder, I want to click an existing connection in the sidebar to add it as a source node on the canvas, so that I can build pipelines from my configured data sources.

#### Acceptance Criteria

1. WHEN the user clicks a Data_Source card while the Source_Target_Sidebar is in source mode, THE Workspace_Store SHALL create a new Canvas_Node of type "source" at a position that does not overlap any existing node, using a default initial placement of x=80 and y equal to the lowest existing node's y-position plus 80 pixels, adjusted by the non-overlapping algorithm with a minimum gap of 20 pixels between nodes.
2. WHEN a source Canvas_Node is created from a Data_Source, THE Canvas_Node config SHALL include the Data_Source ID as `connector`, the Data_Source connection name as the node label, and the Data_Source connector type as `subtype`.
3. WHEN a source Canvas_Node is created, THE Source_Target_Sidebar SHALL close automatically within the same user action (no additional click required).
4. WHEN a source Canvas_Node is created, THE Pipeline_Canvas SHALL open the node inspector panel for the newly created node, displaying that node's configuration.
5. IF no Data_Source cards are available in the Source_Target_Sidebar, THEN THE Source_Target_Sidebar SHALL display a message indicating no connections are configured and no node creation action SHALL be available.

### Requirement 4: Add Existing Connection as a Target Node

**User Story:** As a pipeline builder, I want to click an existing connection in the sidebar to add it as a target node on the canvas, so that I can define pipeline output destinations.

#### Acceptance Criteria

1. WHEN the user clicks a Data_Source card while in target mode, THE Workspace_Store SHALL create a new Canvas_Node of type "destination" at a non-overlapping position on the canvas, using the rightmost existing node's x-position plus 40 pixels as the initial x-coordinate and the vertical midpoint of existing nodes as the initial y-coordinate.
2. WHEN a target Canvas_Node is created from a Data_Source, THE Canvas_Node config SHALL include the Data_Source ID, connection name, connector type, and a default `nodeMode` of "input-only".
3. WHEN a target Canvas_Node is created, THE Source_Target_Sidebar SHALL close automatically.
4. WHEN a target Canvas_Node is created, THE Pipeline_Canvas SHALL open the node inspector for the newly created node.
5. WHEN the user clicks a Data_Source card while in target mode and a Canvas_Node of type "destination" referencing the same Data_Source ID already exists on the canvas, THE Workspace_Store SHALL still create a new separate Canvas_Node (allowing multiple target nodes from the same Data_Source).

### Requirement 5: Create New Connection from the Sidebar

**User Story:** As a pipeline builder, I want to create a new connection directly from the sidebar without leaving the pipeline canvas, so that I can add sources or targets that do not yet exist.

#### Acceptance Criteria

1. THE Source_Target_Sidebar SHALL display a "New Connection" button that initiates the connection creation flow.
2. WHEN the user clicks "New Connection", THE Source_Target_Sidebar SHALL open the Connection_Wizard within the sidebar panel using the Connection_Wizard_Store.
3. WHEN the Connection_Wizard completes successfully, THE Source_Target_Sidebar SHALL create a Canvas_Node whose type matches the current sidebar mode ("source" or "destination"), with the node config including the new Data_Source ID, connection name, and connector type, and SHALL close the sidebar automatically.
4. WHEN the Connection_Wizard completes successfully, THE Data_Sources_Store SHALL contain the new Data_Source record without requiring a manual refresh, so that both the sidebar and the Connections page reflect the new record.
5. IF the user cancels the Connection_Wizard, THEN THE Source_Target_Sidebar SHALL return to the connection listing view without creating a node, retaining any previously applied search query and filter state.
6. IF the Connection_Wizard submission fails, THEN THE Source_Target_Sidebar SHALL display the error message returned by the store and remain on the wizard review step so the user can retry.

### Requirement 6: Remove Mock Data Dependencies

**User Story:** As a developer, I want the pipeline canvas source/target picker to use real API data exclusively, so that the codebase is consistent and maintainable.

#### Acceptance Criteria

1. THE Source_Target_Sidebar SHALL NOT import or reference `mockConnectors` or `mockSemanticModels` from any pipeline-workspace mock module.
2. THE Source_Target_Sidebar SHALL derive connector type information (name, icon, and category) by looking up the connector identifier from Data_Source records against the Connector_Catalog store (`useConnectorsStore`).
3. THE ConnectorPicker component SHALL use the Connector_Catalog store (`useConnectorsStore`) instead of `mockConnectors` for displaying available connector types.
4. IF the Connector_Catalog store data array is empty when the Source_Target_Sidebar or ConnectorPicker renders, THEN THE component SHALL display an empty-state message indicating that connector data is unavailable.
5. THE ConnectorPicker component SHALL NOT import or reference `mockSemanticModels` from any pipeline-workspace mock module, and SHALL source semantic model entries from the application's store or API data.

### Requirement 7: Source/Target Mode Toggle

**User Story:** As a pipeline builder, I want to toggle between source and target mode in the sidebar, so that I can add nodes of either type from the same panel.

#### Acceptance Criteria

1. THE Source_Target_Sidebar SHALL display a toggle control with exactly two mutually exclusive options labeled "Source" and "Target", defaulting to "Source" mode when the sidebar is first opened.
2. WHEN the user switches mode, THE Source_Target_Sidebar SHALL retain the current search query and filter state.
3. WHILE in source mode, THE Source_Target_Sidebar SHALL visually distinguish the "Source" option as active using a primary color accent, and display the "Target" option as inactive.
4. WHILE in target mode, THE Source_Target_Sidebar SHALL visually distinguish the "Target" option as active using a secondary color accent, and display the "Source" option as inactive.
5. WHEN the user selects a mode, THE Source_Target_Sidebar SHALL use the selected mode to determine whether clicking a Data_Source card creates a Canvas_Node of type "source" or type "destination".

### Requirement 8: Data Flow Consistency

**User Story:** As a developer, I want the pipeline sidebar to follow the same API → Zustand → UI pattern as the Connections page, so that the architecture remains consistent and predictable.

#### Acceptance Criteria

1. THE Source_Target_Sidebar SHALL read the list of available data sources exclusively from the Data_Sources_Store state (not from local API calls or static mock imports within the component).
2. WHEN the Source_Target_Sidebar is opened, THE Source_Target_Sidebar SHALL invoke the Data_Sources_Store `fetch` action to retrieve current data rather than calling `apiClient` directly.
3. WHEN a new Data_Source is created via the sidebar wizard, THE Data_Sources_Store SHALL append the new record to its internal list within the same action so that all subscribed components (including the Source_Target_Sidebar and the Connections page) re-render with the new record without requiring a page reload or manual re-fetch call from the component.
4. IF the Data_Sources_Store `fetch` action fails, THEN THE Source_Target_Sidebar SHALL display an error indication and provide a retry mechanism to re-invoke the store fetch action.
