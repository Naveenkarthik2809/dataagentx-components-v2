# Requirements Document

## Introduction

This feature introduces pipeline type differentiation (Orchestration Pipeline vs Transformation Pipeline) into the pipeline builder workspace. Users can create multiple pipelines as tabs, each with a designated type. The "Run Transformation" action node allows orchestration pipelines to reference and invoke transformation pipelines within the same workspace. Pipeline names are editable inline. All state is managed in Zustand with auto-sync to the existing persistence layer.

Additionally, this feature introduces a virtual file system that mirrors the pipeline structure, enabling a project-like file explorer experience. Each pipeline tab maps to a folder, each node maps to a file, and a `.d.ai` metadata folder is auto-generated. A mock Git workflow (stage, commit, push) is provided via the existing Publish button. Bidirectional sync ensures that canvas interactions update the file tree and vice versa, all managed reactively through Zustand.

## Glossary

- **Pipeline_Builder_Store**: The Zustand store (`usePipelineBuilderStore`) managing pipeline list, tabs, canvas state persistence, and pipeline metadata.
- **Workspace_Store**: The Zustand store (`useWorkspaceStore`) managing the active canvas nodes, connections, and UI state for the currently visible pipeline.
- **Pipeline_Tab**: A tab in the tab bar representing an open pipeline with its own canvas state, name, and type.
- **Pipeline_Type**: A classification of a pipeline as either "orchestration" or "transformation".
- **Orchestration_Pipeline**: A pipeline type that orchestrates workflow execution, starting with a Start node, and can invoke transformation pipelines.
- **Transformation_Pipeline**: A pipeline type that performs data transformations and can be referenced by orchestration pipelines via the Run Transformation node.
- **Create_Pipeline_Modal**: A dialog/modal that collects pipeline name and pipeline type when creating a new tab.
- **Run_Transformation_Node**: A node in the "Action" category (nodeType "custom", action "run-transformation") that executes a selected transformation pipeline.
- **Tab_Bar**: The `PipelineTabBar` component displaying open pipeline tabs and the add (+) button.
- **Pipeline_File_System**: A virtual (in-memory) file system managed in Zustand that represents the pipeline project structure as folders and files within the `FileTreeView` component.
- **Root_Folder**: The top-level folder in the Pipeline_File_System, named after the pipeline project name (e.g., "My first project").
- **DAI_Folder**: A hidden metadata folder (`.d.ai`) automatically created inside the Root_Folder containing pipeline AI configuration files and a README.
- **Pipeline_Folder**: A folder inside the Root_Folder representing a single Pipeline_Tab; created dynamically when a tab is added.
- **Node_File**: A file inside a Pipeline_Folder representing a single canvas node, ordered to match the node's position on the canvas.
- **File_Sync_Store**: The Zustand store (or slice within Pipeline_Builder_Store) managing the virtual file system state, Git mock state, and bidirectional sync logic.
- **Git_Mock**: A mock implementation of Git operations (stage, commit, diff, push) that operates on the Pipeline_File_System state without making real network calls.
- **Commit_Button**: The existing "Publish" button in the workspace top bar, repurposed to trigger the Git commit/push workflow.
- **File_Tree_View**: The existing `FileTreeView` component that renders the virtual file system in the pipeline builder's file-tree view mode.

## Requirements

### Requirement 1: Pipeline Type Data Model

**User Story:** As a developer, I want pipelines to have a type property, so that the system can distinguish between orchestration and transformation pipelines.

#### Acceptance Criteria

1. THE Pipeline_Builder_Store SHALL store a `pipelineType` field on each Pipeline_Tab with a value of either "orchestration" or "transformation".
2. WHEN a new pipeline is created, THE Pipeline_Builder_Store SHALL persist the selected pipeline type on the corresponding Pipeline_Tab.
3. THE Pipeline_Builder_Store SHALL expose a selector that returns all Pipeline_Tabs of type "transformation" within the current workspace.

### Requirement 2: Create Pipeline Modal

**User Story:** As a user, I want to see a modal when clicking the + icon in the tab bar, so that I can specify the pipeline name and type before creating a new tab.

#### Acceptance Criteria

1. WHEN the user clicks the add (+) button in the Tab_Bar, THE Create_Pipeline_Modal SHALL open.
2. THE Create_Pipeline_Modal SHALL display a text input field for pipeline name with a default value of "Untitled Pipeline".
3. THE Create_Pipeline_Modal SHALL display a select field for pipeline type with exactly two options: "Orchestration Pipeline" and "Transformation Pipeline".
4. THE Create_Pipeline_Modal SHALL default the pipeline type select to "Orchestration Pipeline".
5. WHEN the user confirms the Create_Pipeline_Modal with a valid name, THE Pipeline_Builder_Store SHALL create a new Pipeline_Tab with the specified name and type.
6. WHEN the user cancels or dismisses the Create_Pipeline_Modal, THE Pipeline_Builder_Store SHALL not create a new Pipeline_Tab.
7. IF the pipeline name input is empty, THEN THE Create_Pipeline_Modal SHALL disable the confirm button.

### Requirement 3: New Tab Initialization with Start Node

**User Story:** As a user, I want every new pipeline tab to start with a Start node on the canvas, so that I have a clear entry point for building my pipeline.

#### Acceptance Criteria

1. WHEN a new Pipeline_Tab is created via the Create_Pipeline_Modal, THE Workspace_Store SHALL initialize the canvas with a single Start node at a default position.
2. THE Start node SHALL have type "start", label "Start", and config with nodeMode "output-only".
3. WHEN a new Pipeline_Tab is created, THE Workspace_Store SHALL set the pipeline name to the name provided in the Create_Pipeline_Modal.

### Requirement 4: Pipeline Name Editing

**User Story:** As a user, I want to edit the pipeline name inline from the top bar or tab, so that I can rename my pipeline without recreating it.

#### Acceptance Criteria

1. WHEN the user double-clicks the pipeline name in the Tab_Bar, THE Tab_Bar SHALL display an inline text input for editing the pipeline name.
2. WHEN the user confirms the inline edit (pressing Enter or clicking away), THE Pipeline_Builder_Store SHALL update the Pipeline_Tab label with the new name.
3. WHEN the user confirms the inline edit, THE Workspace_Store SHALL update the pipelineName to match the new name.
4. IF the user clears the name input and confirms, THEN THE Pipeline_Builder_Store SHALL revert the Pipeline_Tab label to the previous name.
5. WHEN the pipeline name is updated, THE Pipeline_Builder_Store SHALL mark the Pipeline_Tab as dirty (isDirty = true).

### Requirement 5: Zustand State Management and Auto-Sync

**User Story:** As a developer, I want all pipeline tab state to be managed in Zustand with auto-sync, so that changes persist across tab switches and page interactions.

#### Acceptance Criteria

1. WHEN the user switches between Pipeline_Tabs, THE Pipeline_Builder_Store SHALL save the current tab's canvas state (nodes and connections) before loading the target tab's canvas state.
2. WHEN the user modifies the canvas on any Pipeline_Tab, THE Pipeline_Builder_Store SHALL auto-sync the canvas state to the pipelineCanvasMap within 300ms (debounced).
3. THE Pipeline_Builder_Store SHALL preserve pipeline type metadata across tab switches.
4. WHEN a Pipeline_Tab is closed, THE Pipeline_Builder_Store SHALL remove its canvas state from the pipelineCanvasMap.

### Requirement 6: Run Transformation Node Configuration

**User Story:** As a user, I want the "Run Transformation" action node to show a select field listing all transformation pipelines in my workspace, so that I can choose which transformation to execute.

#### Acceptance Criteria

1. WHEN a Run_Transformation_Node is selected on the canvas, THE dynamic config sidebar SHALL display a select field labeled "Transformation Pipeline".
2. THE select field SHALL list all Pipeline_Tabs with pipelineType "transformation" in the current workspace as options.
3. THE select field options SHALL display the pipeline name as the label and the pipeline tab ID as the value.
4. WHEN a transformation pipeline is selected in the Run_Transformation_Node config, THE Workspace_Store SHALL persist the selection in the node's config under a `transformationPipelineId` property.
5. WHEN a transformation Pipeline_Tab is added or removed, THE select field options in any open Run_Transformation_Node config SHALL update dynamically to reflect the current list.
6. IF no transformation pipelines exist in the workspace, THEN THE select field SHALL display a disabled state with placeholder text "No transformation pipelines available".

### Requirement 7: Tab Display with Pipeline Type Indicator

**User Story:** As a user, I want to see the pipeline type on each tab, so that I can quickly distinguish between orchestration and transformation pipelines.

#### Acceptance Criteria

1. THE Tab_Bar SHALL display a visual indicator (icon or badge) on each Pipeline_Tab showing its pipeline type.
2. THE visual indicator for Orchestration_Pipeline tabs SHALL differ from the indicator for Transformation_Pipeline tabs.
3. WHEN a new Pipeline_Tab is created, THE Tab_Bar SHALL display the tab with the correct type indicator immediately.

### Requirement 8: Pipeline File System Structure

**User Story:** As a user, I want the pipeline project to be represented as a virtual file system in the file explorer, so that I can navigate my pipeline structure like a traditional project folder.

#### Acceptance Criteria

1. THE File_Sync_Store SHALL maintain a virtual file tree rooted at a Root_Folder named after the pipeline project name.
2. WHEN the pipeline project is initialized, THE File_Sync_Store SHALL create a DAI_Folder (`.d.ai`) inside the Root_Folder containing a `config.json` file and a `README.md` file.
3. WHEN a new Pipeline_Tab is created, THE File_Sync_Store SHALL create a corresponding Pipeline_Folder inside the Root_Folder with the same name as the Pipeline_Tab label.
4. WHEN a Pipeline_Tab is renamed, THE File_Sync_Store SHALL rename the corresponding Pipeline_Folder to match the new label.
5. WHEN a Pipeline_Tab is closed or deleted, THE File_Sync_Store SHALL remove the corresponding Pipeline_Folder from the Root_Folder.
6. THE File_Tree_View SHALL render the virtual file tree from the File_Sync_Store state reactively.
7. THE File_Sync_Store SHALL store the virtual file tree in Zustand and update it reactively on every pipeline structure change.

### Requirement 9: Node-to-File Mapping

**User Story:** As a user, I want every node on the canvas to appear as a file in the pipeline folder, so that I can see the pipeline structure reflected in the file explorer.

#### Acceptance Criteria

1. WHEN a node is added to the canvas, THE File_Sync_Store SHALL create a corresponding Node_File inside the active Pipeline_Folder.
2. THE Node_File name SHALL be derived from the node label (lowercased, spaces replaced with hyphens) with an appropriate file extension based on the template mode (`.sql` or `.py`).
3. WHEN a node is removed from the canvas, THE File_Sync_Store SHALL remove the corresponding Node_File from the Pipeline_Folder.
4. WHEN a node label is updated, THE File_Sync_Store SHALL rename the corresponding Node_File to reflect the new label.
5. THE Node_Files inside a Pipeline_Folder SHALL be ordered to match the topological order of nodes on the canvas (left-to-right based on position.x).
6. WHEN a node's configuration is updated, THE File_Sync_Store SHALL update the content of the corresponding Node_File to reflect the new configuration.

### Requirement 10: Root README File

**User Story:** As a user, I want a README.md at the root of my pipeline project folder, so that I have a standard documentation entry point for the project.

#### Acceptance Criteria

1. WHEN the pipeline project is initialized, THE File_Sync_Store SHALL create a `README.md` file at the Root_Folder level.
2. THE `README.md` content SHALL include the pipeline project name as a heading and a brief auto-generated description listing the pipeline tabs in the project.
3. WHEN a Pipeline_Tab is added or removed, THE File_Sync_Store SHALL update the `README.md` content to reflect the current list of pipelines.

### Requirement 11: Git Commit and Publish (Mock)

**User Story:** As a user, I want to commit and publish my pipeline changes using a Git-like workflow, so that I can version-control my pipeline project.

#### Acceptance Criteria

1. WHEN the user clicks the Commit_Button (existing "Publish" button), THE File_Sync_Store SHALL open a commit dialog displaying all modified, added, and deleted files since the last commit.
2. THE commit dialog SHALL allow the user to stage individual files or stage all files.
3. THE commit dialog SHALL display a text input for the commit message.
4. WHEN the user confirms the commit with a non-empty message, THE File_Sync_Store SHALL record a mock commit object containing the commit message, timestamp, staged file paths, and a generated commit hash.
5. WHEN a commit is recorded, THE File_Sync_Store SHALL update the file status of all committed files from "modified" or "added" to "committed".
6. THE File_Sync_Store SHALL maintain a commit history array containing all recorded mock commits.
7. THE File_Sync_Store SHALL track each file's status as one of: "untracked", "added", "modified", "committed", or "deleted".
8. WHEN the user triggers a push action from the commit dialog, THE File_Sync_Store SHALL simulate a push by marking all committed changes as "pushed" and displaying a success notification.
9. THE File_Tree_View SHALL display a visual indicator (icon or color) on files based on their Git status (modified, added, committed).

### Requirement 12: Bidirectional File Sync

**User Story:** As a user, I want changes on the canvas to reflect in the file tree and changes in the file tree to reflect on the canvas, so that both views stay in sync at all times.

#### Acceptance Criteria

1. WHEN any node interaction occurs on the canvas (add, remove, update, reorder), THE File_Sync_Store SHALL synchronously update the corresponding files in the virtual file tree.
2. WHEN a Node_File is edited in the File_Tree_View code editor, THE File_Sync_Store SHALL parse the file content and update the corresponding node's configuration in the Workspace_Store.
3. WHEN a Node_File is deleted from the File_Tree_View, THE File_Sync_Store SHALL remove the corresponding node and its connections from the Workspace_Store.
4. WHEN a Node_File is renamed in the File_Tree_View, THE File_Sync_Store SHALL update the corresponding node's label in the Workspace_Store.
5. THE File_Sync_Store SHALL subscribe to Workspace_Store changes and propagate canvas mutations to the file tree without requiring manual refresh.
6. THE File_Sync_Store SHALL subscribe to file tree edits and propagate file mutations to the Workspace_Store without requiring manual refresh.
7. THE bidirectional sync SHALL prevent infinite update loops by using a sync lock flag that suppresses propagation when the opposite direction initiated the change.
