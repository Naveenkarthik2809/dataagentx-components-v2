# Requirements Document

## Introduction

Pipeline Git Integration enables users to create pipelines backed by dedicated Git repositories or import existing pipelines from repositories/zip files. Once created, the pipeline builder provides a persistent Git operations toolbar for branch management, committing, pushing, pulling, comparing changes via inline diff, and resolving merge conflicts through a visual merge UI. Each pipeline maintains a 1:1 relationship with a Git repository where the pipeline name equals the repository name.

## Glossary

- **Pipeline_Builder**: The canvas-based workspace UI where users design and edit pipeline graphs using @xyflow/react nodes and edges.
- **Git_Toolbar**: A persistent toolbar rendered within the Pipeline_Builder displaying branch name, sync status, and action buttons for Git operations.
- **Onboarding_Wizard**: The multi-step creation flow (existing `PipelineOnboarding` component) extended with a creation-mode toggle and Git provider selection.
- **Git_Provider**: A configured workspace-level Git service (GitHub or GitLab) retrieved from the backend via the git client registry.
- **Repository**: A remote Git repository hosted on the selected Git_Provider with a 1:1 mapping to a pipeline (pipeline name = repo name).
- **Diff_Panel**: An inline side panel within the Pipeline_Builder that displays file-level changes in a VS Code-style unified or split diff view using Monaco editor's diff capabilities.
- **Conflict_Resolver_UI**: A visual merge interface that presents per-section conflicts with ours/theirs toggle choices and a manual edit option.
- **Import_Service**: The existing backend service (`ImportService`) that deserializes repository contents into pipeline entities.
- **Export_Service**: The existing backend service (`ExportService`) that serializes pipeline entities to Git-compatible file structures.
- **Branch_Manager**: The existing backend service (`BranchManager`) that handles branch listing, creation, and commit history retrieval.
- **Inline_Button_Loader**: A loading spinner rendered inside action buttons during async operations, replacing the button label text while maintaining button dimensions.

## Requirements

### Requirement 1: Pipeline Creation Mode Selection

**User Story:** As a pipeline developer, I want to choose between creating a new pipeline or importing an existing one, so that I can start from scratch or reuse existing pipeline definitions.

#### Acceptance Criteria

1. WHEN the user opens the Onboarding_Wizard, THE Onboarding_Wizard SHALL display a toggle with two options: "Create as New" and "Import Existing".
2. WHEN the user selects "Create as New", THE Onboarding_Wizard SHALL proceed to the template selection step followed by a combined runtime and Git_Provider selection step.
3. WHEN the user selects "Import Existing", THE Onboarding_Wizard SHALL display options to import from a Git_Provider repository or upload a zip file.
4. THE Onboarding_Wizard SHALL default to "Create as New" mode when no selection has been made.

### Requirement 2: New Pipeline Creation with Git Repository

**User Story:** As a pipeline developer, I want the system to automatically create a Git repository when I create a new pipeline, so that my pipeline is version-controlled from the start.

#### Acceptance Criteria

1. WHEN the user reaches the Git_Provider selection step, THE Onboarding_Wizard SHALL fetch and display all configured Git_Provider instances from the workspace services API.
2. WHEN no Git_Provider is configured for the workspace, THE Onboarding_Wizard SHALL display a message directing the user to configure a Git_Provider in workspace settings.
3. WHEN the user enters a pipeline name, THE Onboarding_Wizard SHALL validate that a Repository with that name does not already exist on the selected Git_Provider.
4. IF the Repository name already exists on the Git_Provider, THEN THE Onboarding_Wizard SHALL display a validation error indicating the name is taken and prevent submission.
5. WHEN the user submits the creation form with a valid name, THE Onboarding_Wizard SHALL create a new Repository on the selected Git_Provider with the pipeline name as the repository name.
6. WHEN repository creation succeeds, THE Onboarding_Wizard SHALL create the pipeline entity and perform an initial export of the pipeline scaffold to the Repository default branch.
7. IF repository creation fails, THEN THE Onboarding_Wizard SHALL display the error message from the Git_Provider and allow the user to retry.

### Requirement 3: Pipeline Import from Repository

**User Story:** As a pipeline developer, I want to import an existing pipeline from a Git repository, so that I can continue working on pipelines previously defined in version control.

#### Acceptance Criteria

1. WHEN the user selects "Import from Repository" in import mode, THE Onboarding_Wizard SHALL display a repository selector listing repositories available on the selected Git_Provider.
2. WHEN the user selects a repository, THE Import_Service SHALL deserialize the repository contents into pipeline entities using the existing deserializer registry.
3. WHEN deserialization completes successfully, THE Pipeline_Builder SHALL render the imported pipeline graph with all nodes and edges intact.
4. IF the Import_Service encounters deserialization errors, THEN THE Onboarding_Wizard SHALL display a summary of errors with affected file paths and allow the user to proceed with partial import or cancel.

### Requirement 4: Pipeline Import from Zip File

**User Story:** As a pipeline developer, I want to import a pipeline from a zip file, so that I can onboard pipelines that are not currently hosted in a Git repository.

#### Acceptance Criteria

1. WHEN the user selects "Import Zip File" in import mode, THE Onboarding_Wizard SHALL display a file upload area accepting a single .zip file.
2. WHEN the user uploads a zip file, THE Import_Service SHALL extract and deserialize the zip contents using the same deserialization logic as repository imports.
3. WHEN zip import completes successfully, THE Onboarding_Wizard SHALL create a new Repository on the selected Git_Provider and push the imported contents as the initial commit.
4. IF the zip file does not contain a valid pipeline definition, THEN THE Import_Service SHALL return descriptive errors indicating which required files or fields are missing.

### Requirement 5: Git Toolbar Display

**User Story:** As a pipeline developer, I want a persistent Git toolbar in the pipeline builder, so that I can see my current branch and sync status at all times.

#### Acceptance Criteria

1. THE Git_Toolbar SHALL be persistently visible within the Pipeline_Builder workspace when the pipeline has an associated Repository.
2. THE Git_Toolbar SHALL display the current branch name, sync status indicator, and action buttons for Git operations.
3. WHEN the sync status changes (idle, syncing, error), THE Git_Toolbar SHALL update the status indicator in real time without requiring a page refresh.
4. WHILE a Git operation is in progress, THE Git_Toolbar SHALL display an Inline_Button_Loader on the triggered action button and disable other Git action buttons.

### Requirement 6: Branch Management

**User Story:** As a pipeline developer, I want to create and switch branches from the pipeline builder, so that I can work on features in isolation without leaving my workspace.

#### Acceptance Criteria

1. WHEN the user clicks "Create Branch" in the Git_Toolbar, THE Git_Toolbar SHALL display an inline input field for the new branch name with the current branch as the source.
2. WHEN the user submits the branch name, THE Branch_Manager SHALL create the branch on the remote Repository and switch the local pipeline context to the new branch.
3. IF the branch name already exists on the Repository, THEN THE Git_Toolbar SHALL display a validation error and prevent branch creation.
4. WHEN the user clicks the branch name in the Git_Toolbar, THE Git_Toolbar SHALL display a dropdown listing all available branches from the Repository.
5. WHEN the user selects a different branch from the dropdown, THE Pipeline_Builder SHALL reload the pipeline state from the selected branch via the Import_Service.

### Requirement 7: Commit and Push Operations

**User Story:** As a pipeline developer, I want to commit and push my pipeline changes from the builder, so that I can save my work to version control without switching contexts.

#### Acceptance Criteria

1. WHEN the user clicks "Commit" in the Git_Toolbar, THE Git_Toolbar SHALL display an inline input for the commit message.
2. WHEN the user submits the commit message, THE Export_Service SHALL serialize the current pipeline state and create a commit on the current branch.
3. WHEN the user clicks "Push" in the Git_Toolbar, THE Export_Service SHALL push the local commits to the remote Repository on the current branch.
4. IF the push is rejected due to remote changes, THEN THE Git_Toolbar SHALL notify the user to pull before pushing.
5. WHILE the commit or push operation is in progress, THE Git_Toolbar SHALL display an Inline_Button_Loader on the respective button.

### Requirement 8: Pull Operation with Conflict Detection

**User Story:** As a pipeline developer, I want to pull remote changes into my pipeline, so that I can stay synchronized with my team's work.

#### Acceptance Criteria

1. WHEN the user clicks "Pull" in the Git_Toolbar, THE Import_Service SHALL fetch and apply remote changes from the current branch of the Repository.
2. WHEN the pull completes without conflicts, THE Pipeline_Builder SHALL update the pipeline graph to reflect the merged remote changes.
3. IF the pull detects conflicts between local and remote changes, THEN THE Pipeline_Builder SHALL open the Conflict_Resolver_UI instead of applying changes directly.
4. WHILE the pull operation is in progress, THE Git_Toolbar SHALL display an Inline_Button_Loader on the pull button.

### Requirement 9: Inline Diff Panel

**User Story:** As a pipeline developer, I want to compare my local changes against the last committed version, so that I can review what I am about to commit.

#### Acceptance Criteria

1. WHEN the user clicks "Compare Changes" in the Git_Toolbar, THE Pipeline_Builder SHALL open the Diff_Panel as a side panel within the workspace.
2. THE Diff_Panel SHALL display a file-level list of changed, added, and deleted files with change indicators.
3. WHEN the user selects a file in the Diff_Panel, THE Diff_Panel SHALL render a VS Code-style unified diff view using Monaco editor diff capabilities showing additions, deletions, and modifications.
4. WHEN the user closes the Diff_Panel, THE Pipeline_Builder SHALL return to the standard canvas view without losing any unsaved state.

### Requirement 10: Conflict Resolution UI

**User Story:** As a pipeline developer, I want a visual merge interface for resolving conflicts, so that I can resolve version control conflicts without leaving the pipeline builder.

#### Acceptance Criteria

1. WHEN conflicts are detected during a pull operation, THE Conflict_Resolver_UI SHALL display each conflicting section with the local version ("ours") and the remote version ("theirs") side by side.
2. THE Conflict_Resolver_UI SHALL provide per-section toggle controls allowing the user to choose "ours", "theirs", or "manual edit" for each conflict.
3. WHEN the user selects "manual edit" for a section, THE Conflict_Resolver_UI SHALL display an editable text area pre-populated with the conflicting content for manual resolution.
4. WHEN the user resolves all conflicts and confirms, THE Import_Service SHALL apply the resolved content and THE Export_Service SHALL create a merge commit with the resolutions.
5. IF the user cancels conflict resolution, THEN THE Pipeline_Builder SHALL discard the pull operation and retain the pre-pull pipeline state.

### Requirement 11: Backend API Endpoints

**User Story:** As a frontend developer, I want well-defined API endpoints for Git operations, so that the UI can perform branch creation, push, pull, and diff retrieval.

#### Acceptance Criteria

1. THE Git_Provider SHALL expose a POST endpoint for creating a new Repository given a name and optional description.
2. THE Git_Provider SHALL expose a POST endpoint for creating a branch given a source branch and target branch name.
3. THE Export_Service SHALL expose a POST endpoint for push operations that accepts the pipeline ID, branch, and commit message.
4. THE Import_Service SHALL expose a POST endpoint for pull operations that accepts the pipeline ID and branch, returning the updated pipeline state or conflict data.
5. THE Git_Provider SHALL expose a GET endpoint for retrieving diff data between two references (branches or commits) for a given Repository.
6. IF any endpoint receives invalid parameters, THEN THE endpoint SHALL return a structured error response with a descriptive message and appropriate HTTP status code.
