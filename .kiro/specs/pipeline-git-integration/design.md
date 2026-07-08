# Design Document: Pipeline Git Integration

## Overview

Pipeline Git Integration extends the pipeline builder to provide first-class Git version control for each pipeline. Every pipeline maintains a 1:1 relationship with a Git repository (pipeline name = repo name), enabling branch management, commit/push/pull, inline diff comparison, and visual conflict resolution — all within the pipeline builder workspace.

The system introduces a new pipeline-scoped API layer on top of the existing `GitSyncService`, a new `pipeline-git-store` for frontend state management, UI extensions to the onboarding wizard (creation mode toggle + Git provider step), and three new workspace components: Git Toolbar, Diff Panel, and Conflict Resolver UI.

## Architecture

```mermaid
graph TD
    subgraph Frontend ["Frontend (Next.js / React 19)"]
        OW[Onboarding Wizard]
        GT[Git Toolbar]
        DP[Diff Panel]
        CR[Conflict Resolver UI]
        PGS[pipeline-git-store]
        PBS[pipeline-builder-store]
        GPS[git-providers-store]
    end

    subgraph Backend ["Backend (FastAPI)"]
        PGR[Pipeline Git Router]
        GSS[GitSyncService]
        CF[ClientFactory]
        BC[BaseGitClient ABC]
    end

    subgraph External ["External"]
        GH[GitHub API]
        GL[GitLab API]
    end

    OW --> GPS
    OW --> PGS
    GT --> PGS
    DP --> PGS
    CR --> PGS
    PGS --> PGR
    PGR --> GSS
    GSS --> CF
    CF --> BC
    BC --> GH
    BC --> GL
```

## Sequence Diagrams

### New Pipeline Creation with Repository

```mermaid
sequenceDiagram
    participant U as User
    participant OW as Onboarding Wizard
    participant PGS as pipeline-git-store
    participant API as Pipeline Git API
    participant PGSVC as GitSyncService
    participant GIT as Git Provider

    U->>OW: Select "Create as New"
    OW->>OW: Show template + runtime + Git provider + name
    U->>OW: Submit form
    OW->>PGS: createPipelineWithRepo(name, provider, runtime, template)
    PGS->>API: POST /pipeline-git/repos
    API->>PGSVC: create_pipeline_repo(...)
    PGSVC->>GIT: Create repository
    GIT-->>PGSVC: Repo created
    PGSVC->>PGSVC: Create pipeline entity
    PGSVC->>PGSVC: Export initial scaffold
    PGSVC-->>API: {pipeline_id, repo_url, branch}
    API-->>PGS: Success response
    PGS-->>OW: Navigate to builder
```

### Commit and Push Flow

```mermaid
sequenceDiagram
    participant U as User
    participant GT as Git Toolbar
    participant PGS as pipeline-git-store
    participant API as Pipeline Git API
    participant GSS as GitSyncService
    participant GIT as Git Provider

    U->>GT: Click "Commit"
    GT->>GT: Show inline message input
    U->>GT: Enter message, confirm
    GT->>PGS: push(pipelineId, branch, message)
    PGS->>API: POST /pipeline-git/{id}/push
    API->>GSS: pipeline_push(id, branch, message)
    GSS->>GIT: Serialize + create commit on branch
    GIT-->>GSS: commit_sha
    GSS-->>API: ExportResult
    API-->>PGS: {commit_sha, files_changed}
    PGS-->>GT: Update sync status
```

### Pull with Conflict Detection

```mermaid
sequenceDiagram
    participant U as User
    participant GT as Git Toolbar
    participant PGS as pipeline-git-store
    participant API as Pipeline Git API
    participant GSS as GitSyncService
    participant GIT as Git Provider

    U->>GT: Click "Pull"
    GT->>PGS: pull(pipelineId)
    PGS->>API: POST /pipeline-git/{id}/pull
    API->>GSS: pipeline_pull(id, branch)
    GSS->>GIT: Fetch remote changes + detect conflicts
    GIT-->>GSS: File tree + conflict info

    alt No Conflicts
        GSS-->>API: PullResult(has_conflicts=false)
        API-->>PGS: Updated pipeline state
        PGS-->>GT: Reload pipeline graph
    else Conflicts Detected
        GSS-->>API: PullResult(has_conflicts=true, conflicts=[...])
        API-->>PGS: Conflict data
        PGS-->>GT: Open Conflict Resolver UI
    end
```

## Components and Interfaces

### Component 1: Pipeline Git Router (Backend)

**Purpose**: Exposes pipeline-scoped Git operations as REST endpoints. Separate from the existing workspace-level `/git-sync` router.

**Interface**:
```python
# backend/app/routers/pipeline_git.py

router = APIRouter(prefix="/pipeline-git", tags=["Pipeline Git"])

# POST /pipeline-git/repos — Create repo + pipeline
# POST /pipeline-git/{pipeline_id}/branches — Create branch
# POST /pipeline-git/{pipeline_id}/push — Export + commit + push
# POST /pipeline-git/{pipeline_id}/pull — Pull + import
# GET  /pipeline-git/{pipeline_id}/diff — Diff between refs
# GET  /pipeline-git/{pipeline_id}/branches — List branches
# POST /pipeline-git/{pipeline_id}/branches/switch — Switch branch
# POST /pipeline-git/import-repo — Import from existing repo
# POST /pipeline-git/import-zip — Import from zip file
```

**Responsibilities**:
- Validate pipeline ownership and workspace context
- Delegate to `GitSyncService` pipeline-scoped methods for orchestration
- Return structured success/error responses

### Component 2: GitSyncService Pipeline Methods (Backend)

**Purpose**: Pipeline-scoped Git operations added as methods to the existing `GitSyncService` class in `backend/app/services/git_sync/service.py`. Follows the same architecture where all sync logic lives in one orchestration class with Git-provider-specific operations delegated to the client (BaseGitClient).

**Interface** (new methods on existing class):
```python
class GitSyncService:
    # ... existing methods (trigger_export, trigger_import, list_branches, etc.) ...

    async def create_pipeline_repo(
        self,
        workspace_id: UUID,
        user_id: UUID,
        name: str,
        provider: str,
        template_id: str | None,
        runtime_id: str | None,
        project_id: str | None,
    ) -> CreateRepoResult:
        """Create a new repo on the Git provider + pipeline entity + initial export."""
        ...

    async def import_pipeline_from_repo(
        self,
        workspace_id: UUID,
        user_id: UUID,
        provider: str,
        repo_owner: str,
        repo_name: str,
    ) -> ImportFromRepoResult:
        """Import pipeline from an existing repository."""
        ...

    async def import_pipeline_from_zip(
        self,
        workspace_id: UUID,
        user_id: UUID,
        provider: str,
        zip_contents: bytes,
        pipeline_name: str,
    ) -> ImportFromZipResult:
        """Import pipeline from uploaded zip, create repo, push initial commit."""
        ...

    async def pipeline_push(
        self,
        pipeline_id: UUID,
        branch: str,
        commit_message: str,
    ) -> ExportResult:
        """Serialize single pipeline and push to remote."""
        ...

    async def pipeline_pull(
        self,
        pipeline_id: UUID,
        branch: str,
    ) -> PullResult:
        """Pull remote changes for pipeline and apply or return conflicts."""
        ...

    async def pipeline_create_branch(
        self,
        pipeline_id: UUID,
        source_branch: str,
        new_branch_name: str,
    ) -> BranchInfo:
        """Create a new branch from source on remote."""
        ...

    async def pipeline_switch_branch(
        self,
        pipeline_id: UUID,
        target_branch: str,
    ) -> ImportResult:
        """Switch branch — reimport pipeline state from target branch."""
        ...

    async def pipeline_get_diff(
        self,
        pipeline_id: UUID,
        base_ref: str,
        head_ref: str,
    ) -> DiffResult:
        """Get diff between two refs (branches or commits)."""
        ...

    async def pipeline_list_branches(
        self,
        pipeline_id: UUID,
    ) -> list[BranchInfo]:
        """List all branches for the pipeline's repo."""
        ...

    async def pipeline_resolve_conflicts(
        self,
        pipeline_id: UUID,
        resolutions: list[ConflictResolution],
    ) -> ExportResult:
        """Apply conflict resolutions and create merge commit."""
        ...
```

**Responsibilities**:
- Resolve pipeline → Git config mapping (pipeline_id → provider, repo_owner, repo_name, token via `WorkspaceServiceConfig`)
- Reuse existing serialization/deserialization logic inline (same pattern as `trigger_export`/`trigger_import`)
- Delegate all Git-provider-specific operations to the client via `build_git_client` factory
- Manage pipeline entity creation alongside repo creation
- Handle conflict detection using `client.detect_conflicts()` and `client.get_merge_conflicts()`

### Component 3: Onboarding Wizard Extension (Frontend)

**Purpose**: Extends the existing `PipelineOnboarding` component with a creation-mode toggle and Git provider selection step.

**Interface**:
```typescript
// frontend/components/pipelines/pipeline-onboarding.tsx (extended)

interface OnboardingState {
  mode: "create" | "import";
  importMethod: "repo" | "zip" | null;
  selectedProvider: string | null;
  selectedRepo: { owner: string; name: string } | null;
  pipelineName: string;
  nameValidation: "idle" | "checking" | "valid" | "taken";
  zipFile: File | null;
}
```

**Responsibilities**:
- Render mode toggle ("Create as New" / "Import Existing")
- Fetch and display Git providers from `git-providers-store`
- Validate pipeline name uniqueness against Git provider
- Handle repo import flow (list repos → select → import)
- Handle zip import flow (upload → validate → import)
- Orchestrate creation via `pipeline-git-store`

### Component 4: Git Toolbar (Frontend)

**Purpose**: Persistent toolbar in the pipeline builder workspace showing branch, sync status, and action buttons.

**Interface**:
```typescript
// frontend/components/pipeline-workspace/git-toolbar.tsx

interface GitToolbarProps {
  pipelineId: string;
}

// Internal state managed via pipeline-git-store selectors
// Renders: branch dropdown, sync status badge, commit/push/pull/diff buttons
// Uses Inline_Button_Loader pattern during async operations
```

**Responsibilities**:
- Display current branch name (clickable → dropdown)
- Show sync status indicator (idle / syncing / error)
- Provide action buttons: Create Branch, Commit, Push, Pull, Compare Changes
- Show inline input for commit message and branch name creation
- Disable other buttons while an operation is in progress
- Display Inline_Button_Loader on the active action button

### Component 5: Diff Panel (Frontend)

**Purpose**: Side panel showing file-level changes with Monaco diff viewer.

**Interface**:
```typescript
// frontend/components/pipeline-workspace/diff-panel.tsx

interface DiffPanelProps {
  pipelineId: string;
  onClose: () => void;
}

interface DiffFile {
  path: string;
  status: "added" | "modified" | "deleted";
  additions: number;
  deletions: number;
}

interface DiffContent {
  original: string;  // base version
  modified: string;  // current version
  language: string;  // for syntax highlighting
}
```

**Responsibilities**:
- Fetch diff data from API on open
- Render file list with change indicators (color-coded)
- Render Monaco diff editor for selected file
- Preserve pipeline state when panel is open/closed
- Support unified and side-by-side diff modes

### Component 6: Conflict Resolver UI (Frontend)

**Purpose**: Visual merge interface for resolving per-section conflicts detected during pull.

**Interface**:
```typescript
// frontend/components/pipeline-workspace/conflict-resolver.tsx

interface ConflictResolverProps {
  pipelineId: string;
  conflicts: ConflictSection[];
  onResolve: (resolutions: ConflictResolution[]) => void;
  onCancel: () => void;
}

interface ConflictSection {
  id: string;
  filePath: string;
  sectionName: string;
  ours: string;    // local version
  theirs: string;  // remote version
}

interface ConflictResolution {
  conflictId: string;
  resolution: "ours" | "theirs" | "manual";
  manualContent?: string;
}
```

**Responsibilities**:
- Display side-by-side comparison of ours/theirs per section
- Provide toggle controls per section: ours, theirs, manual
- Show editable textarea for manual resolution
- Track resolution state for all conflicts
- Enable "Resolve All" button only when all conflicts have a selection
- Submit resolutions → merge commit on confirm
- Discard pull and restore pre-pull state on cancel

## Data Models

### Backend Models

```python
# backend/app/services/git_sync/models.py (additions)

@dataclass
class CreateRepoResult:
    pipeline_id: UUID
    repo_url: str
    default_branch: str
    initial_commit_sha: str

@dataclass
class ImportFromRepoResult:
    pipeline_id: UUID
    repo_url: str
    branch: str
    import_result: ImportResult

@dataclass
class ImportFromZipResult:
    pipeline_id: UUID
    repo_url: str
    branch: str
    initial_commit_sha: str
    import_result: ImportResult

@dataclass
class PullResult:
    has_conflicts: bool
    import_result: Optional[ImportResult]
    conflicts: list[ConflictSection]

@dataclass
class ConflictSection:
    id: str
    file_path: str
    section_name: str
    ours: str
    theirs: str

@dataclass
class ConflictResolution:
    conflict_id: str
    resolution: Literal["ours", "theirs", "manual"]
    manual_content: Optional[str] = None

@dataclass
class DiffResult:
    files: list[DiffFile]
    base_ref: str
    head_ref: str

@dataclass
class DiffFile:
    path: str
    status: str  # "added", "modified", "deleted"
    additions: int
    deletions: int
    patch: str  # unified diff content
```

**Validation Rules**:
- Pipeline name: 1-100 chars, alphanumeric + hyphens, must not start/end with hyphen
- Branch name: 1-255 chars, must conform to Git ref naming rules
- Commit message: 1-72 chars for subject line

### Frontend State Models

```typescript
// frontend/stores/pipeline-git-store.ts

interface PipelineGitConfig {
  pipelineId: string;
  provider: string;
  repoOwner: string;
  repoName: string;
  currentBranch: string;
  defaultBranch: string;
}

interface PipelineGitState {
  config: PipelineGitConfig | null;
  branches: BranchInfo[];
  syncStatus: "idle" | "syncing" | "error";
  lastCommitSha: string | null;
  lastSyncAt: string | null;
  error: string | null;

  // UI state
  operationInProgress: GitOperation | null;
  diffPanelOpen: boolean;
  diffData: DiffResult | null;
  conflictResolverOpen: boolean;
  conflicts: ConflictSection[];
}

type GitOperation =
  | "commit"
  | "push"
  | "pull"
  | "create-branch"
  | "switch-branch"
  | "diff";

interface BranchInfo {
  name: string;
  lastCommitSha: string;
  ahead: number;
  behind: number;
}
```

### API Request/Response Schemas

```typescript
// POST /pipeline-git/repos
interface CreateRepoRequest {
  name: string;
  provider: string;
  templateId?: string;
  runtimeId?: string;
  projectId?: string;
}

interface CreateRepoResponse {
  pipelineId: string;
  repoUrl: string;
  defaultBranch: string;
  initialCommitSha: string;
}

// POST /pipeline-git/{id}/push
interface PushRequest {
  branch: string;
  commitMessage: string;
}

interface PushResponse {
  commitSha: string;
  filesChanged: number;
  branch: string;
}

// POST /pipeline-git/{id}/pull
interface PullRequest {
  branch: string;
}

interface PullResponse {
  hasConflicts: boolean;
  created: number;
  updated: number;
  deleted: number;
  conflicts: ConflictSection[];
}

// GET /pipeline-git/{id}/diff?base={ref}&head={ref}
interface DiffResponse {
  files: DiffFile[];
  baseRef: string;
  headRef: string;
}

// POST /pipeline-git/{id}/branches
interface CreateBranchRequest {
  sourceBranch: string;
  newBranchName: string;
}

// POST /pipeline-git/{id}/branches/switch
interface SwitchBranchRequest {
  targetBranch: string;
}

// POST /pipeline-git/import-repo
interface ImportRepoRequest {
  provider: string;
  repoOwner: string;
  repoName: string;
}

// POST /pipeline-git/import-zip
// multipart/form-data with fields: file, pipelineName, provider
```

## State Management Design

### New Store: pipeline-git-store.ts

```typescript
// frontend/stores/pipeline-git-store.ts

import { create } from "zustand";
import { apiClient } from "@/lib/api/client";

interface PipelineGitStore extends PipelineGitState {
  // Initialization
  loadGitConfig: (pipelineId: string) => Promise<void>;
  reset: () => void;

  // Branch operations
  fetchBranches: (pipelineId: string) => Promise<void>;
  createBranch: (pipelineId: string, sourceBranch: string, name: string) => Promise<void>;
  switchBranch: (pipelineId: string, targetBranch: string) => Promise<void>;

  // Commit / Push / Pull
  push: (pipelineId: string, branch: string, message: string) => Promise<void>;
  pull: (pipelineId: string, branch: string) => Promise<void>;

  // Diff
  openDiff: (pipelineId: string, baseRef: string, headRef: string) => Promise<void>;
  closeDiff: () => void;

  // Conflict resolution
  resolveConflicts: (pipelineId: string, resolutions: ConflictResolution[]) => Promise<void>;
  cancelConflictResolution: () => void;

  // Repo creation / import
  createRepoAndPipeline: (req: CreateRepoRequest) => Promise<CreateRepoResponse>;
  importFromRepo: (req: ImportRepoRequest) => Promise<ImportFromRepoResult>;
  importFromZip: (file: File, name: string, provider: string) => Promise<ImportFromZipResult>;
}
```

**Integration with Existing Stores**:
- `pipeline-git-store` reads pipeline context from `pipeline-builder-store` (currentPipelineId)
- After `switchBranch` or `pull` (no conflicts), calls `pipeline-builder-store.openPipeline()` to reload canvas
- `git-providers-store` provides provider list for onboarding wizard
- `workspace-store` manages `diffPanelOpen` and `conflictResolverOpen` UI flags

### Store Interaction Flow

```mermaid
graph LR
    PGS[pipeline-git-store] --> PBS[pipeline-builder-store]
    PGS --> WS[workspace-store]
    PGS --> GPS[git-providers-store]
    OW[Onboarding Wizard] --> PGS
    OW --> GPS
    GT[Git Toolbar] --> PGS
    DP[Diff Panel] --> PGS
    CR[Conflict Resolver] --> PGS
    PBS --> WS
```

## Error Handling

### Error Scenario 1: Repository Name Already Exists

**Condition**: User enters a pipeline name that matches an existing repo on the Git provider.
**Response**: Display inline validation error on the name field: "A repository with this name already exists on {provider}."
**Recovery**: User changes the name and resubmits.

### Error Scenario 2: Push Rejected (Remote Ahead)

**Condition**: Remote branch has commits not present locally.
**Response**: Toast notification: "Push rejected — remote has newer changes. Pull first."
**Recovery**: User clicks Pull, resolves any conflicts, then retries Push.

### Error Scenario 3: Git Provider Token Expired

**Condition**: The workspace's Git provider token is invalid or expired.
**Response**: Error toast with action link: "Git authentication failed. Re-configure in workspace settings."
**Recovery**: User navigates to workspace services → reconfigures Git provider.

### Error Scenario 4: Zip Import Validation Failure

**Condition**: Uploaded zip does not contain valid pipeline definition files.
**Response**: Display error summary with list of missing/invalid files and descriptive messages.
**Recovery**: User uploads a corrected zip or cancels import.

### Error Scenario 5: Network Failure During Git Operation

**Condition**: Network timeout or connection loss during push/pull/branch operation.
**Response**: Set syncStatus to "error", show toast with retry action.
**Recovery**: User clicks retry or manually triggers the operation again.

## Testing Strategy

### Unit Testing Approach

- Backend: Test `PipelineGitService` methods with mocked Git clients and database sessions
- Frontend: Test `pipeline-git-store` actions with mocked API responses
- Component tests for Git Toolbar, Diff Panel, and Conflict Resolver using Testing Library

### Property-Based Testing Approach

**Property Test Library**: fast-check (frontend), hypothesis (backend)

- Pipeline name validation: Any valid name produces a valid repo name (bijection)
- Conflict resolution: Resolving all conflicts always produces a valid merge state
- Diff symmetry: diff(A, B) files matches inverse of diff(B, A) in terms of additions/deletions

### Integration Testing Approach

- End-to-end flow: Create pipeline → commit → push → create branch → switch branch → verify state
- Import/export round-trip: Export pipeline → Import from repo → verify entity equality
- Conflict resolution: Simulate concurrent edits → pull → resolve → verify merge commit

## Correctness Properties

### Property 1: Repository-Pipeline Bijection

For all pipelines P with an associated repository R, `P.name === R.name` and the mapping is 1:1.

**Validates: Requirements 2.3, 2.5**

### Property 2: Branch Switch Consistency

After switching to branch B, the pipeline graph state must exactly equal the deserialized state from branch B's HEAD commit.

**Validates: Requirements 6.5**

### Property 3: Export Idempotence

Exporting the same unmodified pipeline state twice produces commits with identical tree hashes (no empty commits).

**Validates: Requirements 7.2, 7.3**

### Property 4: Conflict Detection Completeness

If a file was modified both locally and remotely since the last common ancestor, it must appear in the conflicts list during pull.

**Validates: Requirements 8.3, 10.1**

### Property 5: Resolution Totality

The Conflict Resolver UI cannot submit until every conflict section has a resolution selection (ours, theirs, or manual with non-empty content).

**Validates: Requirements 10.4**

### Property 6: Diff Accuracy

The files listed in the diff panel must match exactly the set of files that differ between the two compared refs.

**Validates: Requirements 9.2, 9.3**

### Property 7: Operation Mutual Exclusion

While any Git operation is in progress (`operationInProgress !== null`), no other Git operation can be initiated from the toolbar.

**Validates: Requirements 5.4, 7.5**

### Property 8: Cancel Preserves State

Cancelling conflict resolution must restore the pipeline graph to its exact pre-pull state with no mutations.

**Validates: Requirements 10.5**

## Performance Considerations

- **Lazy Diff Loading**: Diff panel fetches file list first, then loads individual file diffs on selection (avoid loading all patches upfront for large repos).
- **Branch List Caching**: Cache branch list in `pipeline-git-store` with 30s TTL to avoid repeated API calls during toolbar interactions.
- **Optimistic UI Updates**: Commit/push operations update the local sync status immediately, with rollback on failure.
- **Debounced Name Validation**: Pipeline name uniqueness check is debounced (500ms) to avoid excessive API calls during typing.

## Security Considerations

- Git provider tokens are never exposed to the frontend; all Git operations go through the backend proxy.
- Pipeline-scoped endpoints validate that the requesting user has workspace admin role.
- Zip file uploads are size-limited (50MB max) and validated server-side before deserialization.
- All commit messages are sanitized to prevent injection into Git commit metadata.

## Dependencies

**Backend**:
- Existing: `ExportService`, `ImportService`, `BranchManager`, `build_git_client`, `BaseGitClient` protocol
- New: `PipelineGitService` (orchestration), pipeline Git router

**Frontend**:
- Existing: `@monaco-editor/react` (diff view), `zustand` (state), `react-hook-form` + `zod` (form validation), `sonner` (toasts)
- Existing stores: `git-providers-store`, `pipeline-builder-store`, `workspace-store`
- New: `pipeline-git-store`, Git Toolbar component, Diff Panel component, Conflict Resolver component
