# Implementation Plan: Pipeline Git Integration

## Overview

Bottom-up implementation of pipeline-scoped Git integration. The backend follows the existing factory-pattern architecture: `GitSyncService` in `backend/app/services/git_sync/service.py` is the single orchestration class, `BaseGitClient` ABC defines the provider interface, and clients register via `@register_git_client` decorator. No separate service files exist — all operations (export, import, branch management, conflict detection) are methods on `GitSyncService`.

New pipeline-scoped operations are added as methods to the existing `GitSyncService`, new abstract methods are added to `BaseGitClient` (with implementations in both `GitHubClient` and `GitLabClient`), and a new router handles the pipeline-specific endpoints.

## Tasks

- [x] 1. Extend BaseGitClient with repository management methods
  - [x] 1.1 Add `create_repository` and `check_repo_exists` to BaseGitClient ABC
    - Add abstract methods to `backend/app/services/git_sync/clients/base_git_client.py`:
      - `async def create_repository(self, name: str, description: str = "", private: bool = True) -> dict` — creates a new repo, returns `{url, default_branch, full_name}`
      - `async def check_repo_exists(self, name: str) -> bool` — checks if a repo with given name exists under the configured owner
      - `async def list_repositories(self) -> list[dict]` — lists repos for the authenticated user/org, returns `[{name, full_name, default_branch, private, description}]`
      - `async def create_branch(self, source_branch: str, new_branch: str) -> dict` — creates a new branch from source, returns `{name, sha}`
      - `async def get_diff(self, base: str, head: str) -> dict` — gets diff between two refs, returns `{files: [{path, status, additions, deletions, patch}]}`
    - _Requirements: 2.3, 2.5, 3.1, 6.2, 9.2, 11.1, 11.2, 11.5_

  - [x] 1.2 Implement new methods in GitHubClient
    - Implement in `backend/app/services/git_sync/clients/github_client.py`:
      - `create_repository()` — POST to `https://api.github.com/user/repos` (or `/orgs/{org}/repos` if org configured)
      - `check_repo_exists()` — GET `https://api.github.com/repos/{owner}/{name}`, return True if 200
      - `list_repositories()` — GET `/user/repos` or `/orgs/{org}/repos` with pagination
      - `create_branch()` — GET ref for source branch SHA, POST new ref `refs/heads/{new_branch}`
      - `get_diff()` — GET `/repos/{owner}/{repo}/compare/{base}...{head}`, parse files array
    - _Requirements: 2.3, 2.5, 3.1, 6.2, 9.2, 11.1, 11.2, 11.5_

  - [x] 1.3 Implement new methods in GitLabClient
    - Implement in `backend/app/services/git_sync/clients/gitlab_client.py`:
      - `create_repository()` — POST to `/projects`
      - `check_repo_exists()` — GET `/projects/{encoded_path}`
      - `list_repositories()` — GET `/projects` with membership filter
      - `create_branch()` — POST `/projects/{id}/repository/branches`
      - `get_diff()` — GET `/projects/{id}/repository/compare`
    - _Requirements: 2.3, 2.5, 3.1, 6.2, 9.2, 11.1, 11.2, 11.5_

  - [ ]* 1.4 Write property test for pipeline name validation (Property 1)
    - **Property 1: Repository-Pipeline Bijection** — For any valid pipeline name, the name maps to a valid repository name and the mapping is 1:1 (bijection)
    - Use `hypothesis` to generate strings and verify valid names produce valid repo names
    - **Validates: Requirements 2.3, 2.5**

- [x] 2. Add pipeline-git data models, schema migration, and router schemas
  - [x] 2.1 Add `repository_url` and `git_provider` columns to pipeline_projects table
    - Create Alembic migration adding to `pipeline_projects`:
      - `repository_url: Text, nullable=True` — stores the full Git repository URL (e.g. "https://github.com/org/my-pipeline")
      - `git_provider: Text, nullable=True` — stores the provider name ("github" or "gitlab")
    - Update `backend/app/models/pipeline_projects.py` — add both columns as `Mapped[Optional[str]]`
    - Update `create_pipeline_repo` logic (task 3.1) to populate these columns when creating a pipeline project + repo
    - _Requirements: 2.5, 2.6_

  - [x] 2.2 Add pipeline-git data models to git_sync models
    - Add to `backend/app/services/git_sync/models.py`:
      - `CreateRepoResult(pipeline_id, repo_url, default_branch, initial_commit_sha)`
      - `ImportFromRepoResult(pipeline_id, repo_url, branch, import_result: ImportResult)`
      - `ImportFromZipResult(pipeline_id, repo_url, branch, initial_commit_sha, import_result: ImportResult)`
      - `PullResult(has_conflicts, import_result: Optional[ImportResult], conflicts: list[ConflictSection])`
      - `ConflictSection(id, file_path, section_name, ours, theirs)`
      - `ConflictResolution(conflict_id, resolution: Literal["ours","theirs","manual"], manual_content: Optional[str])`
      - `DiffResult(files: list[DiffFile], base_ref, head_ref)`
      - `DiffFile(path, status, additions, deletions, patch)`
    - _Requirements: 11.6, 2.3, 2.4, 6.3, 8.3, 9.2, 10.1_

  - [x] 2.3 Create Pydantic request/response schemas for pipeline-git router
    - Create `backend/app/routers/schemas/pipeline_git.py` with:
      - `CreateRepoRequest(name, provider, template_id?, runtime_id?, project_id?)`
      - `PushRequest(branch, commit_message)` with commit_message 1-72 char validator
      - `PullRequest(branch)`
      - `CreateBranchRequest(source_branch, new_branch_name)` with Git ref name validator
      - `SwitchBranchRequest(target_branch)`
      - `ImportRepoRequest(provider, repo_owner, repo_name)`
      - `ResolveConflictsRequest(resolutions: list[ConflictResolution])`
    - Pipeline name validator: 1-100 chars, alphanumeric + hyphens, no leading/trailing hyphen
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6_

- [x] 3. Add pipeline-scoped methods to GitSyncService
  - [x] 3.1 Add `create_pipeline_repo` method to GitSyncService
    - Add to `backend/app/services/git_sync/service.py`:
      - Accepts: workspace_id, user_id, name, provider, template_id, runtime_id, project_id
      - Calls `client.check_repo_exists(name)` — raise error if exists
      - Calls `client.create_repository(name)` — creates the remote repo
      - Creates pipeline entity in DB (reuse existing `_load_all_entities` pattern for Pipeline model)
      - Performs initial export using existing `trigger_export` logic (serialize scaffold → commit)
      - Returns `CreateRepoResult`
    - _Requirements: 2.3, 2.4, 2.5, 2.6, 2.7_

  - [x] 3.2 Add `import_pipeline_from_repo` method to GitSyncService
    - Accepts: workspace_id, user_id, provider, repo_owner, repo_name
    - Builds client for the specified repo using `build_git_client`
    - Calls existing import logic (reuse `trigger_import` internal flow: get file tree → deserialize → resolve identity)
    - Creates pipeline entity from deserialized data
    - Returns `ImportFromRepoResult`
    - _Requirements: 3.1, 3.2, 3.3, 3.4_

  - [x] 3.3 Add `import_pipeline_from_zip` method to GitSyncService
    - Accepts: workspace_id, user_id, provider, zip_contents (bytes), pipeline_name
    - Extracts zip in memory, deserializes using `self.deserializer_registry`
    - Calls `client.create_repository(pipeline_name)`
    - Pushes extracted contents as initial commit (reuse serialization + commit logic from `trigger_export`)
    - Creates pipeline entity
    - Returns `ImportFromZipResult`
    - _Requirements: 4.1, 4.2, 4.3, 4.4_

  - [x] 3.4 Add `pipeline_push` method to GitSyncService
    - Accepts: pipeline_id, branch, commit_message
    - Loads single pipeline entity by ID (not all workspace entities)
    - Serializes using `self.serializer_registry`
    - Validates secrets, generates commit message if not provided
    - Calls `client.create_commit()` on specified branch
    - Returns `ExportResult`
    - Handles push rejection (remote ahead) by catching appropriate API error and returning structured response
    - _Requirements: 7.2, 7.3, 7.4_

  - [x] 3.5 Add `pipeline_pull` method to GitSyncService
    - Accepts: pipeline_id, branch
    - Gets file tree from remote for pipeline path
    - Deserializes remote state
    - Uses `client.detect_conflicts()` to check for conflicts
    - If no conflicts: applies changes (returns `PullResult(has_conflicts=False)`)
    - If conflicts: returns `PullResult(has_conflicts=True, conflicts=[...])` without applying
    - _Requirements: 8.1, 8.2, 8.3_

  - [x] 3.6 Add `pipeline_create_branch` and `pipeline_switch_branch` methods
    - `pipeline_create_branch(pipeline_id, source_branch, new_branch_name)`:
      - Validates branch doesn't exist (call `client.list_branches()`)
      - Calls `client.create_branch(source_branch, new_branch_name)`
      - Returns `BranchInfo`
    - `pipeline_switch_branch(pipeline_id, target_branch)`:
      - Reimports pipeline state from target branch (calls import logic for single pipeline)
      - Returns `ImportResult`
    - `pipeline_list_branches(pipeline_id)`:
      - Reuses existing `list_branches` logic with pipeline-scoped config
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_

  - [x] 3.7 Add `pipeline_get_diff` and `pipeline_resolve_conflicts` methods
    - `pipeline_get_diff(pipeline_id, base_ref, head_ref)`:
      - Calls `client.get_diff(base_ref, head_ref)`
      - Filters results to pipeline path prefix
      - Returns `DiffResult`
    - `pipeline_resolve_conflicts(pipeline_id, resolutions: list[ConflictResolution])`:
      - Applies each resolution (ours=keep local, theirs=take remote, manual=use provided content)
      - Creates merge commit via `client.create_commit()`
      - Returns `ExportResult`
    - _Requirements: 9.1, 9.2, 10.4, 10.5_

  - [ ]* 3.8 Write property test for export idempotence (Property 3)
    - **Property 3: Export Idempotence** — Exporting the same unmodified pipeline state twice produces commits with identical tree hashes
    - Mock Git client, verify serialized output is byte-identical across repeated calls
    - **Validates: Requirements 7.2, 7.3**

  - [ ]* 3.9 Write property test for conflict detection completeness (Property 4)
    - **Property 4: Conflict Detection Completeness** — If a file was modified both locally and remotely since the last common ancestor, it must appear in the conflicts list
    - Generate random local/remote file modifications, verify conflict detection includes all double-modified files
    - **Validates: Requirements 8.3, 10.1**

- [x] 4. Checkpoint - Backend service layer
  - Ensure all tests pass, ask the user if questions arise.

- [x] 5. Pipeline Git Router
  - [x] 5.1 Create pipeline-git router with all endpoints
    - Create `backend/app/routers/pipeline_git.py` with APIRouter prefix `/pipeline-git`
    - Endpoints (all delegate to `GitSyncService` methods):
      - `POST /repos` → `service.create_pipeline_repo(...)` — create repo + pipeline
      - `POST /import-repo` → `service.import_pipeline_from_repo(...)` — import from existing repo
      - `POST /import-zip` → `service.import_pipeline_from_zip(...)` — import from zip (multipart)
      - `POST /{pipeline_id}/push` → `service.pipeline_push(...)` — commit + push
      - `POST /{pipeline_id}/pull` → `service.pipeline_pull(...)` — pull remote changes
      - `GET /{pipeline_id}/branches` → `service.pipeline_list_branches(...)` — list branches
      - `POST /{pipeline_id}/branches` → `service.pipeline_create_branch(...)` — create branch
      - `POST /{pipeline_id}/branches/switch` → `service.pipeline_switch_branch(...)` — switch branch
      - `GET /{pipeline_id}/diff` → `service.pipeline_get_diff(...)` — diff between refs
      - `POST /{pipeline_id}/conflicts/resolve` → `service.pipeline_resolve_conflicts(...)` — resolve conflicts
      - `GET /{pipeline_id}/repos/check-name` → `service.check_repo_name(...)` — validate name availability
    - Add workspace context + admin role validation (same pattern as `backend/app/routers/git_sync.py`)
    - Use existing `success_response`/`error_response` helpers
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6_

  - [x] 5.2 Register pipeline-git router in app main
    - Add to the FastAPI app router registry (same pattern as existing git_sync router)
    - _Requirements: 11.1_

  - [ ]* 5.3 Write unit tests for pipeline-git router endpoints
    - Test all responses with valid/invalid inputs and error conditions
    - Mock `GitSyncService` to isolate router logic
    - _Requirements: 11.6_

- [x] 6. Frontend pipeline-git-store
  - [x] 6.1 Create pipeline-git-store with state and actions
    - Create `frontend/stores/pipeline-git-store.ts` using Zustand
    - State: `config`, `branches`, `syncStatus`, `lastCommitSha`, `lastSyncAt`, `error`, `operationInProgress`, `diffPanelOpen`, `diffData`, `conflictResolverOpen`, `conflicts`
    - Actions (all call `/pipeline-git/*` via `apiClient`):
      - `loadGitConfig(pipelineId)` — fetch pipeline's git config
      - `fetchBranches(pipelineId)` — GET /pipeline-git/{id}/branches
      - `createBranch(pipelineId, source, name)` — POST /pipeline-git/{id}/branches
      - `switchBranch(pipelineId, target)` — POST /pipeline-git/{id}/branches/switch
      - `push(pipelineId, branch, message)` — POST /pipeline-git/{id}/push
      - `pull(pipelineId, branch)` — POST /pipeline-git/{id}/pull
      - `openDiff(pipelineId, base, head)` — GET /pipeline-git/{id}/diff
      - `closeDiff()` — clear diff state
      - `resolveConflicts(pipelineId, resolutions)` — POST /pipeline-git/{id}/conflicts/resolve
      - `cancelConflictResolution()` — restore pre-pull state
      - `createRepoAndPipeline(req)` — POST /pipeline-git/repos
      - `importFromRepo(req)` — POST /pipeline-git/import-repo
      - `importFromZip(file, name, provider)` — POST /pipeline-git/import-zip
      - `checkRepoName(provider, name)` — GET /pipeline-git/{id}/repos/check-name
      - `reset()` — clear all state
    - Enforce mutual exclusion: reject new operations if `operationInProgress !== null`
    - _Requirements: 5.3, 6.2, 6.4, 6.5, 7.2, 7.3, 7.4, 8.1, 8.2, 8.3, 9.1_

  - [ ]* 6.2 Write property test for operation mutual exclusion (Property 7)
    - **Property 7: Operation Mutual Exclusion** — While `operationInProgress !== null`, no other Git operation can be initiated
    - Use fast-check to generate sequences of concurrent action calls, verify invariant holds
    - **Validates: Requirements 5.4, 7.5**

  - [ ]* 6.3 Write property test for cancel preserves state (Property 8)
    - **Property 8: Cancel Preserves State** — Cancelling conflict resolution restores exact pre-pull state
    - Generate arbitrary pre-pull states, simulate pull with conflicts, cancel, assert equality
    - **Validates: Requirements 10.5**

- [x] 7. Checkpoint - Backend + Store complete
  - Ensure all tests pass, ask the user if questions arise.

- [x] 8. Onboarding Wizard extension
  - [x] 8.1 Add creation-mode toggle to pipeline-onboarding
    - Extend `frontend/components/pipelines/pipeline-onboarding.tsx`:
      - Add toggle at top: "Create as New" (default) / "Import Existing"
      - "Create as New" → existing template + runtime flow + new Git provider + name step
      - "Import Existing" → show import method cards (Repository / Zip File)
    - Follow existing UI patterns (same card styling, radio indicators, Material Symbols icons)
    - _Requirements: 1.1, 1.2, 1.3, 1.4_

  - [x] 8.2 Implement Git provider selection and repo name validation
    - After runtime selection, add Git provider step:
      - Fetch providers from `useGitProvidersStore` (already has `fetchProviders()`)
      - Render provider cards same style as runtime cards (icon + name + badge)
      - Show "No provider configured" message when empty, with link to workspace settings
    - Add pipeline name input:
      - Debounced (500ms) call to `pipeline-git-store.checkRepoName()`
      - Show inline error "Repository name already taken" when exists
      - Show checkmark when available
    - Wire "Create" button to `pipeline-git-store.createRepoAndPipeline()`
    - Show Inline_Button_Loader during creation
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7_

  - [x] 8.3 Implement repository import flow
    - "Import Existing" → "Import from Repository" card:
      - Fetch repos via `useGitHubStore.fetchRepos()` (already exists)
      - Display searchable/filterable repo list
      - On select → call `pipeline-git-store.importFromRepo()`
      - Show progress with Inline_Button_Loader
      - Handle partial import: display error summary with file paths, offer "Continue with partial" or "Cancel"
    - _Requirements: 3.1, 3.2, 3.3, 3.4_

  - [x] 8.4 Implement zip file import flow
    - "Import Existing" → "Import Zip File" card:
      - Render drag-and-drop file zone (accept `.zip` only, max 50MB)
      - On upload → call `pipeline-git-store.importFromZip()`
      - Show progress, display errors if zip is invalid
    - _Requirements: 4.1, 4.2, 4.3, 4.4_

  - [ ]* 8.5 Write unit tests for onboarding wizard extension
    - Test mode toggle rendering and switching
    - Test provider selection display states
    - Test name validation (debounce, error, success)
    - _Requirements: 1.1, 1.2, 1.3, 1.4_

- [ ] 9. Git Toolbar component
  - [x] 9.1 Create git-toolbar component with branch display and status
    - Create `frontend/components/pipeline-workspace/git-toolbar.tsx`
    - Render persistent bar (conditionally when pipeline has git config):
      - Branch name pill (clickable → dropdown)
      - Sync status indicator: green dot (idle), spinner (syncing), red dot (error)
      - Action buttons: Create Branch, Commit, Push, Pull, Compare Changes
    - While `operationInProgress !== null`:
      - Active button shows Inline_Button_Loader (spinner replacing label, maintaining button width)
      - All other Git buttons get `disabled` state
    - Wire all state/actions to `usePipelineGitStore` selectors
    - _Requirements: 5.1, 5.2, 5.3, 5.4_

  - [x] 9.2 Implement branch dropdown and create-branch inline input
    - Branch name click: call `fetchBranches()`, show dropdown with all branches + ahead/behind counts
    - Select branch: call `switchBranch()`, show Inline_Button_Loader, reload pipeline canvas after success
    - "Create Branch" button: show inline text input (slide-in animation), validate name (no spaces, git-ref compliant)
    - Submit: call `createBranch()`, auto-switch to new branch on success
    - Duplicate name: show inline validation error
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_

  - [x] 9.3 Implement commit/push/pull action buttons
    - "Commit" button: click → show inline commit message input (1-72 chars), submit → calls `push()` (serializes + commits + pushes in one call)
    - "Pull" button: calls `pull()`, on `has_conflicts=true` → opens Conflict Resolver, on success → reloads pipeline
    - Push rejection handling: show toast via `sonner` — "Push rejected: remote has newer changes. Pull first."
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 8.1, 8.2, 8.3, 8.4_

  - [ ]* 9.4 Write unit tests for git-toolbar component
    - Test button enabled/disabled based on `operationInProgress`
    - Test Inline_Button_Loader rendering during each operation type
    - Test branch dropdown open/close and selection
    - _Requirements: 5.4, 6.4_

- [x] 10. Diff Panel component
  - [x] 10.1 Create diff-panel component with file list and Monaco diff viewer
    - Create `frontend/components/pipeline-workspace/diff-panel.tsx`
    - Side panel (slides in from right, same pattern as existing sidebars):
      - File list header with change counts (N added, N modified, N deleted)
      - File items: icon + path + status badge (A/M/D with color coding)
      - On file select: render `@monaco-editor/react` DiffEditor with `original` vs `modified`
    - "Compare Changes" button in toolbar calls `openDiff(pipelineId, lastCommitSha, "HEAD")`
    - Close button returns to canvas without losing unsaved state
    - _Requirements: 9.1, 9.2, 9.3, 9.4_

  - [ ]* 10.2 Write property test for diff accuracy (Property 6)
    - **Property 6: Diff Accuracy** — Files listed in diff panel match exactly the set of files that differ between compared refs
    - Generate mock DiffResult responses, verify rendered file list matches
    - **Validates: Requirements 9.2, 9.3**

- [x] 11. Conflict Resolver component
  - [x] 11.1 Create conflict-resolver component with per-section resolution
    - Create `frontend/components/pipeline-workspace/conflict-resolver.tsx`
    - Full-width overlay panel (replaces canvas temporarily):
      - Header: "Resolve Conflicts (N remaining)"
      - Per-conflict card:
        - File path + section name
        - Side-by-side panels: "Ours (local)" vs "Theirs (remote)"
        - Toggle buttons per section: "Keep Ours" / "Accept Theirs" / "Manual Edit"
        - Manual edit: expandable Monaco editor pre-populated with conflict content
      - Footer: "Resolve All & Commit" (enabled only when all conflicts have resolution) + "Cancel"
    - Confirm → `resolveConflicts()` → creates merge commit → closes resolver → reloads pipeline
    - Cancel → `cancelConflictResolution()` → restores pre-pull state → closes resolver
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5_

  - [ ]* 11.2 Write property test for resolution totality (Property 5)
    - **Property 5: Resolution Totality** — Cannot submit until every conflict has a resolution (ours/theirs/manual with non-empty content)
    - Use fast-check to generate conflict lists with partial/complete resolutions, verify submit enabled only when all resolved
    - **Validates: Requirements 10.4**

- [ ] 12. Integration wiring
  - [x] 12.1 Integrate git-toolbar into pipeline builder workspace
    - Import `GitToolbar` in the workspace layout (likely `workspace-topbar.tsx` or adjacent)
    - Render conditionally: only when `usePipelineGitStore.config !== null`
    - Call `loadGitConfig(pipelineId)` when pipeline opens in builder
    - After `switchBranch` or `pull` (no conflicts): trigger `usePipelineBuilderStore.openPipeline()` to reload canvas
    - _Requirements: 5.1, 5.2, 6.5, 8.2_

  - [x] 12.2 Integrate diff-panel and conflict-resolver into workspace layout
    - Render `DiffPanel` when `diffPanelOpen === true` (from `usePipelineGitStore`)
    - Render `ConflictResolver` when `conflictResolverOpen === true`
    - Ensure panels overlay/replace canvas appropriately without losing pipeline state
    - _Requirements: 9.1, 9.4, 10.1_

  - [ ]* 12.3 Write integration tests for end-to-end flows
    - Test: Create pipeline → verify store state → commit → verify push response
    - Test: Pull with conflicts → open resolver → resolve → verify merge
    - Test: Branch switch → verify pipeline state reload
    - _Requirements: 2.5, 2.6, 7.2, 8.2, 8.3, 6.5_

- [x] 13. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- **Docker environment**: The project runs in Docker. All backend tests must be run inside the Docker container (e.g. `docker exec -it <container_name> pytest ...`). Do not attempt to run tests on the host directly.
- Tasks marked with `*` are optional and can be skipped for faster MVP
- **Architecture alignment**: All backend logic is added to existing `GitSyncService` in `backend/app/services/git_sync/service.py` — no separate service files
- **Client pattern**: New Git operations added as abstract methods on `BaseGitClient`, implemented in both `GitHubClient` and `GitLabClient`
- **Factory reuse**: `build_git_client()` from `clients/factory.py` continues to be the single entry point for client construction
- **Frontend reuse**: `git-providers-store` (providers list), `github-store` (repo fetching), `@monaco-editor/react` (diff/merge views), `sonner` (toasts)
- **UI patterns**: Inline_Button_Loader, Material Symbols icons, MD3 design tokens — match existing `pipeline-onboarding.tsx` and `workspace-topbar.tsx` styles
- The onboarding wizard is extended (not rewritten) to preserve existing template + runtime flow

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "2.1", "2.2", "2.3"] },
    { "id": 1, "tasks": ["1.2", "1.3", "1.4"] },
    { "id": 2, "tasks": ["3.1", "3.2", "3.3"] },
    { "id": 3, "tasks": ["3.4", "3.5", "3.6"] },
    { "id": 4, "tasks": ["3.7", "3.8", "3.9"] },
    { "id": 5, "tasks": ["5.1", "5.2"] },
    { "id": 6, "tasks": ["5.3", "6.1"] },
    { "id": 7, "tasks": ["6.2", "6.3", "8.1"] },
    { "id": 8, "tasks": ["8.2", "8.3", "8.4", "8.5"] },
    { "id": 9, "tasks": ["9.1", "9.2", "9.3"] },
    { "id": 10, "tasks": ["9.4", "10.1", "10.2"] },
    { "id": 11, "tasks": ["11.1", "11.2", "12.1", "12.2"] },
    { "id": 12, "tasks": ["12.3"] }
  ]
}
```
