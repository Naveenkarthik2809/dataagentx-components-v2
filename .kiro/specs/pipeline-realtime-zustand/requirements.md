# Requirements Document

## Introduction

This feature converts the DataAgentX pipeline builder from mock/static data to a fully realtime Zustand-driven architecture. All pipeline state (nodes, configurations, status, generated files) is stored in Zustand and reflected in the UI in realtime. The Files tab gains multi-language code generation (SQL, Python, YAML, JSON, SnowSQL) that syncs with node configurations, a language selector in the code editor, full context-menu file/folder management, and the Publish modal is replaced with a right sidebar panel that transitions pipeline status from Draft to Active on commit.

## Glossary

- **Pipeline_Store**: The Zustand store (`useWorkspaceStore`) managing all pipeline canvas state including nodes, connections, configurations, execution, and UI state.
- **File_Sync_Store**: The Zustand store (`useFileSyncStore`) managing the virtual file system, git-like staging/commit, and bidirectional sync between canvas and file tree.
- **Pipeline_Builder_Store**: The Zustand store (`usePipelineBuilderStore`) managing pipeline list, tabs, and per-pipeline canvas persistence.
- **Node**: A visual element on the pipeline canvas representing a data operation (source, transform, target, etc.).
- **Start_Node**: A special node type (`type: "start"`) that serves as the pipeline entry point and produces no output files.
- **Code_Editor**: The Monaco-based editor component displayed in the Files tab right panel for viewing and editing generated code.
- **Language_Selector**: A dropdown/select control in the code editor header allowing users to switch between SQL, Python, YAML, JSON, and SnowSQL views.
- **File_Tree**: The hierarchical virtual file system displayed in the Files tab left panel, showing folders and files generated from pipeline nodes.
- **Context_Menu**: A right-click popup menu providing file/folder operations (create, rename, delete, change format).
- **Publish_Sidebar**: A right-side sliding panel (replacing the current modal) for staging, committing, and pushing pipeline changes.
- **Pipeline_Status**: The lifecycle state of a pipeline, either "Draft" or "Active".
- **Forward_Sync**: The mechanism that propagates canvas node changes to the file tree (canvas → files).
- **Reverse_Sync**: The mechanism that propagates file edits back to canvas node configurations (files → canvas).
- **SnowSQL**: Snowflake-specific SQL dialect used for Snowflake runtime pipelines.

## Requirements

### Requirement 1: Realtime Zustand State for All Pipeline Components

**User Story:** As a pipeline developer, I want all pipeline state (nodes, configurations, status, connections) stored in Zustand and reflected in the UI in realtime, so that I see immediate feedback for every action without relying on mock data.

#### Acceptance Criteria

1. WHEN a node is created on the canvas, THE Pipeline_Store SHALL add the node to its state and THE File_Sync_Store SHALL create corresponding files within 100ms of the state change.
2. WHEN a node configuration is updated in the inspector panel, THE Pipeline_Store SHALL persist the updated configuration and THE Code_Editor SHALL display the regenerated code reflecting the new configuration.
3. WHEN a node is deleted from the canvas, THE Pipeline_Store SHALL remove the node from state and THE File_Sync_Store SHALL remove the corresponding files from the file tree.
4. WHEN a node label is renamed, THE Pipeline_Store SHALL update the label in state and THE File_Sync_Store SHALL rename the corresponding file in the file tree.
5. THE Pipeline_Store SHALL maintain the pipeline status (Draft or Active) as a reactive state property accessible by all subscribed components.
6. WHILE the pipeline status is "Draft", THE Pipeline_Store SHALL set `isDraft` to `true` and all UI components reading this state SHALL display the Draft badge.
7. WHEN a connection is added or removed between nodes, THE Pipeline_Store SHALL update the connections array and all dependent components SHALL re-render with the updated topology.

### Requirement 2: Multi-Language File Generation from Node Configurations

**User Story:** As a pipeline developer, I want JSON files generated for SQL, Python, YAML, JSON, and SnowSQL for each node, so that I can view the pipeline logic in multiple representations that stay in sync with my configurations.

#### Acceptance Criteria

1. WHEN a node of type source, transform, or target is created, THE File_Sync_Store SHALL generate file entries for SQL, Python, YAML, JSON, and SnowSQL languages based on the node configuration.
2. WHEN a node configuration is updated, THE Forward_Sync SHALL regenerate the code content for all five language variants (SQL, Python, YAML, JSON, SnowSQL) and update the corresponding file entries in the File_Sync_Store.
3. THE Code_Editor SHALL display the code for the currently selected language variant, reflecting the latest node configuration.
4. WHEN the user switches the language in the Language_Selector, THE Code_Editor SHALL display the corresponding language variant of the same file without data loss.
5. FOR ALL node types that produce files, THE File_Sync_Store SHALL store a `languages` map containing keys `sql`, `python`, `yaml`, `json`, and `snowsql` with generated code content for each.
6. WHEN a transform node is created with a specific transform type (e.g., deduplication, filter, join), THE Code_Editor SHALL display contextually appropriate code for each language variant based on the transform configuration.

### Requirement 3: Code Editor Language Selector

**User Story:** As a pipeline developer, I want a select dropdown in the code editor that includes SQL, Python, YAML, JSON, and SnowSQL options, so that I can switch between language views and see the synced code for each.

#### Acceptance Criteria

1. THE Code_Editor SHALL display a select element in its header area containing the options: SQL, Python, YAML, JSON, and SnowSQL.
2. WHEN the user selects a different language from the Language_Selector, THE Code_Editor SHALL update its displayed content to the code generated for that language from the current node configuration.
3. THE Language_Selector SHALL persist the selected language in the Pipeline_Store so that switching between files retains the user's language preference.
4. THE Code_Editor SHALL set the Monaco editor language mode to match the selected language (sql, python, yaml, json, sql for SnowSQL).
5. WHEN the user edits code in the Code_Editor, THE Reverse_Sync SHALL parse the edited code and update the corresponding node configuration in the Pipeline_Store.

### Requirement 4: Start Node File Exclusion

**User Story:** As a pipeline developer, I want the Start node to produce no files in the file tree, so that the file system only contains actionable pipeline code.

#### Acceptance Criteria

1. WHEN a Start_Node exists in the pipeline, THE File_Sync_Store SHALL NOT create any file entries (e.g., start.sql, start.py) for that node.
2. WHEN the Forward_Sync processes node additions, THE Forward_Sync SHALL skip nodes where `node.type === "start"` and produce no file operations for them.
3. THE File_Tree SHALL NOT display any file associated with the Start_Node regardless of the selected language variant.

### Requirement 5: Folder Context Menu Operations

**User Story:** As a pipeline developer, I want to right-click on a folder in the Files tab and see options to create a folder, create a file, delete the folder, and rename it, so that I can manage my project file structure directly.

#### Acceptance Criteria

1. WHEN the user right-clicks on a folder in the File_Tree, THE Context_Menu SHALL display the options: "Create Folder", "Create File", "Delete Folder", and "Rename".
2. WHEN the user selects "Create Folder", THE File_Sync_Store SHALL add a new empty folder as a child of the right-clicked folder and THE File_Tree SHALL display the new folder with an inline rename input focused.
3. WHEN the user selects "Create File", THE File_Sync_Store SHALL add a new empty file as a child of the right-clicked folder and THE File_Tree SHALL display the new file with an inline rename input focused.
4. WHEN the user selects "Delete Folder", THE File_Sync_Store SHALL remove the folder and all its children from the file tree, and THE File_Tree SHALL no longer display the deleted folder.
5. WHEN the user selects "Rename", THE File_Tree SHALL display an inline rename input pre-filled with the current folder name, and upon confirmation THE File_Sync_Store SHALL update the folder name.
6. IF the user attempts to delete a folder containing node-linked files, THEN THE File_Sync_Store SHALL remove the corresponding nodes from the Pipeline_Store via Reverse_Sync.

### Requirement 6: File Context Menu Operations

**User Story:** As a pipeline developer, I want to right-click on a file in the Files tab and see options to rename, delete, and change file format, so that I can manage individual files directly.

#### Acceptance Criteria

1. WHEN the user right-clicks on a file in the File_Tree, THE Context_Menu SHALL display the options: "Rename", "Delete", and "Change File Format".
2. WHEN the user selects "Rename", THE File_Tree SHALL display an inline rename input pre-filled with the current file name, and upon confirmation THE File_Sync_Store SHALL update the file name and trigger Reverse_Sync to update the corresponding node label.
3. WHEN the user selects "Delete", THE File_Sync_Store SHALL remove the file from the file tree, and IF the file is linked to a node THEN THE Reverse_Sync SHALL remove the corresponding node from the Pipeline_Store.
4. WHEN the user selects "Change File Format", THE Context_Menu SHALL display a submenu with format options (SQL, Python, YAML, JSON, SnowSQL), and upon selection THE File_Sync_Store SHALL update the file extension and regenerate the file content in the new format.
5. WHEN a file format is changed, THE File_Sync_Store SHALL update the file extension to match the new format (.sql, .py, .yaml, .json, .snowsql).

### Requirement 7: Publish Sidebar Replacing Modal

**User Story:** As a pipeline developer, I want the Publish action to open a right sidebar panel instead of a modal dialog, and I want the "Commit & Push" action to change the pipeline status from Draft to Active, so that publishing feels integrated into the workspace and clearly transitions the pipeline lifecycle.

#### Acceptance Criteria

1. WHEN the user clicks the "Publish" button in the topbar, THE Publish_Sidebar SHALL slide in from the right side of the workspace as a panel (not a modal overlay).
2. THE Publish_Sidebar SHALL display the list of changed files with staging checkboxes, a commit message input, and a "Commit & Push" button, matching the functionality of the previous CommitDialog.
3. WHEN the user clicks "Commit & Push" in the Publish_Sidebar, THE File_Sync_Store SHALL commit the staged files and push them, AND THE Pipeline_Store SHALL set `isDraft` to `false` changing the pipeline status to "Active".
4. WHEN the pipeline status changes from Draft to Active, THE workspace topbar SHALL replace the "Draft" badge with an "Active" badge.
5. WHEN the Publish_Sidebar is open, THE user SHALL be able to close it by clicking a close button or clicking outside the panel.
6. THE Publish_Sidebar SHALL NOT block interaction with the rest of the workspace (it is a panel, not a modal).

### Requirement 8: Comprehensive Zustand Realtime Synchronization

**User Story:** As a pipeline developer, I want every part of the pipeline builder to be properly stored in Zustand with realtime updates, so that the entire application state is consistent and reactive without page refreshes.

#### Acceptance Criteria

1. THE Pipeline_Store SHALL be the single source of truth for all canvas state including nodes, connections, selected nodes, pipeline name, template mode, environment, branch, and pipeline status.
2. THE File_Sync_Store SHALL be the single source of truth for the virtual file system including file tree structure, file contents, git staging state, and commit history.
3. WHEN any state in the Pipeline_Store changes, all subscribed React components SHALL re-render with the updated state within a single React render cycle.
4. THE Forward_Sync SHALL propagate all node mutations (add, remove, label change, config change) from the Pipeline_Store to the File_Sync_Store without requiring manual triggers.
5. THE Reverse_Sync SHALL propagate file edits and deletions from the File_Sync_Store back to the Pipeline_Store without creating infinite update loops (using the sync lock mechanism).
6. WHEN the user switches between the GRAPH tab and FILES tab, THE UI SHALL reflect the current Zustand state without re-fetching or re-initializing data.
7. THE Pipeline_Builder_Store SHALL persist per-tab canvas state so that switching between pipeline tabs restores the exact node and connection state.
