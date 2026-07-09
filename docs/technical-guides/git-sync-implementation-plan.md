# DataAgentX Git Sync — Implementation Plan

## GitHub OAuth Permissions Required

### Scopes Requested During OAuth Initiation

```
repo read:org read:user workflow
```

| Scope | Permission | Required For |
|-------|-----------|-------------|
| `repo` | Full repository access (read + write) | Read file tree, read/write file content, create commits, create/manage branches, create/merge PRs |
| `read:org` | Read organization membership | List org repos, determine which repos user can access |
| `read:user` | Read user profile | Display connected username, verify authentication |
| `workflow` | Trigger GitHub Actions | Future: trigger CI/CD on sync commits |

### What Each Phase Needs

| Phase | Minimum Scopes | Operations Used |
|-------|---------------|-----------------|
| Phase 1 (Export) | `repo`, `read:user` | create_commit, get_file_tree, create_or_update_file |
| Phase 2 (Auto-Sync) | `repo`, `read:user` | create_commit (batched) |
| Phase 3 (Import) | `repo`, `read:user`, `read:org` | get_file_tree, get_file_content, list_repos |
| Phase 4 (Branch + PRs) | `repo`, `read:org`, `read:user` | create_branch, create_pull_request, merge_pull_request |

### PAT (Personal Access Token) — Equivalent Permissions

If using PAT instead of OAuth, the token needs these scopes checked:
- ✅ `repo` (Full control of private repositories)
- ✅ `read:org` (Read org and team membership)
- ✅ `workflow` (Update GitHub Action workflows)

---

## Phase 1 — Serialization & Export

### Goal
Define YAML schema for each entity type. Provide a manual "Export to Git" action that serializes all workspace entities and commits them to the configured GitHub repo.

### Backend Structure

```
backend/app/services/git_sync/
├── __init__.py
├── serializers/
│   ├── __init__.py
│   ├── base.py                    # BaseSerializer abstract class
│   ├── pipeline_serializer.py
│   ├── semantic_model_serializer.py
│   ├── domain_model_serializer.py
│   ├── agent_serializer.py
│   ├── connection_serializer.py
│   ├── policy_serializer.py
│   ├── contract_serializer.py
│   └── project_serializer.py     # Top-level manifest
├── deserializers/
│   ├── __init__.py
│   ├── base.py                    # BaseDeserializer abstract class
│   ├── pipeline_deserializer.py
│   ├── semantic_model_deserializer.py
│   ├── domain_model_deserializer.py
│   ├── agent_deserializer.py
│   ├── connection_deserializer.py
│   ├── policy_deserializer.py
│   ├── contract_deserializer.py
│   └── project_deserializer.py
├── export_service.py              # Orchestrates full workspace export
├── git_client.py                  # Wraps GitHubConnector for repo operations
├── lock_manager.py                # Manages .dataagentx/lock.yaml
├── models.py                      # GitSyncConfig DB model
├── schemas.py                     # Pydantic models for YAML validation
└── utils.py                       # Slug generation, path helpers, checksum

backend/app/routers/
└── git_sync.py                    # New router: export/import/config endpoints
```

### Base Serializer Contract

```python
class FileOutput:
    path: str          # Relative path in repo
    content: str       # File content (YAML, SQL, Python, Markdown)
    language: str      # "yaml" | "sql" | "python" | "markdown"

class BaseSerializer(ABC):
    @abstractmethod
    def get_kind(self) -> str: ...

    @abstractmethod
    def serialize(self, entity: Any, workspace_slug: str) -> list[FileOutput]: ...

    @abstractmethod
    def get_entity_path(self, entity: Any) -> str: ...
```

### Base Deserializer Contract

```python
class FileInput:
    path: str
    content: str
    language: str

class BaseDeserializer(ABC):
    @abstractmethod
    def get_kind(self) -> str: ...

    @abstractmethod
    def deserialize(self, files: list[FileInput]) -> dict[str, Any]: ...

    @abstractmethod
    def validate(self, files: list[FileInput]) -> list[str]: ...
```

### GitSyncConfig — Database Model

```python
class GitSyncConfig(Base, BaseModel):
    __tablename__ = "git_sync_configs"

    repo_owner: Mapped[str]           # GitHub org/user
    repo_name: Mapped[str]            # Repository name
    branch: Mapped[str]               # Target branch (default: "main")
    path_prefix: Mapped[str]          # Root path in repo (default: "/")
    auto_sync: Mapped[bool]           # Enable auto-commit on save (Phase 2)
    sync_mode: Mapped[str]            # platform_to_git | git_to_platform | bidirectional
    commit_prefix: Mapped[str]        # e.g. "[dataagentx]"
    last_sync_at: Mapped[datetime]    # Last successful sync timestamp
    last_commit_sha: Mapped[str]      # Last commit SHA pushed/pulled
    status: Mapped[str]               # idle | syncing | error
    webhook_id: Mapped[int]           # GitHub webhook ID (Phase 4)
    webhook_secret: Mapped[str]       # HMAC secret for webhook verification (Phase 4)
    environment_binding: Mapped[str]  # DEV | STAGING | PROD (Phase 4)
```

### API Endpoints

```
POST /api/v1/git-sync/export
  Body: { "message": "optional commit message" }
  Response: { commit_sha, files_changed, branch }

GET  /api/v1/git-sync/status
  Response: { configured, last_sync_at, branch, pending_changes, last_commit_sha }

GET  /api/v1/git-sync/config
  Response: { repo_owner, repo_name, branch, auto_sync, sync_mode, ... }

PUT  /api/v1/git-sync/config
  Body: { repo_owner, repo_name, branch, auto_sync, ... }
```

### Export Service Logic

```python
class ExportService:
    async def export_workspace(self, commit_message: str = None) -> dict:
        # 1. Load sync config
        # 2. Serialize all entities (pipelines, models, agents, etc.)
        # 3. Generate lock file (.dataagentx/lock.yaml)
        # 4. Create multi-file commit via GitHubConnector.execute_operation("create_commit")
        # 5. Update sync status in DB
        # 6. Return { commit_sha, files_changed, branch }
```

### Frontend

- Git Sync section in workspace settings
- "Push to Git" button
- Sync status indicator (last synced, commit SHA)
- Config form (repo, branch, auto-sync toggle)

### Tasks

| # | Task | Effort |
|---|------|--------|
| 1.1 | Create `git_sync/` module structure + `__init__.py` files | 1h |
| 1.2 | `BaseSerializer` + `BaseDeserializer` ABCs | 2h |
| 1.3 | `PipelineSerializer` (pipeline.yaml + component SQL/Python files) | 4h |
| 1.4 | `SemanticModelSerializer` (model.yaml + SQL metric files) | 3h |
| 1.5 | `DomainModelSerializer` (model.yaml) | 2h |
| 1.6 | `AgentSerializer` (agent.yaml + prompt .md files + tool .yaml) | 3h |
| 1.7 | `ConnectionSerializer` (connections.yaml — no secrets) | 1h |
| 1.8 | `PolicySerializer` + `ContractSerializer` | 2h |
| 1.9 | `ProjectSerializer` (dataagentx.yaml manifest) | 2h |
| 1.10 | Pydantic validation models (`schemas.py`) | 3h |
| 1.11 | `GitSyncConfig` model + Alembic migration | 2h |
| 1.12 | `git_client.py` (wraps GitHubConnector) | 2h |
| 1.13 | `lock_manager.py` (generate/parse lock file) | 2h |
| 1.14 | `export_service.py` (orchestrates full export) | 4h |
| 1.15 | `routers/git_sync.py` (export + config endpoints) | 3h |
| 1.16 | Register router in `main.py` | 0.5h |
| 1.17 | Frontend: git-sync store + config UI + Push button | 5h |
| 1.18 | Unit tests: serialize → deserialize round-trip | 4h |

**Total Phase 1: ~45 hours (6 days)**

---


## Phase 2 — Auto-Sync (Platform → Git)

### Goal
On every save/update/delete of a syncable entity, auto-commit the change to the configured branch. Configurable: auto-commit immediately vs batch commit (debounce).

### Architecture

```
User saves entity → CRUD service → DB update → Post-save hook fires
                                                        ↓
                                              AutoSyncTrigger.on_entity_saved()
                                                        ↓
                                              ┌─────────────────────┐
                                              │ Debounce (5s Redis)  │
                                              └─────────┬───────────┘
                                                        ↓
                                              Temporal Workflow: GitSyncWorkflow
                                                        ↓
                                    Serialize changed entities → Single commit to Git
```

### Backend Files

```
backend/app/services/git_sync/
├── auto_sync.py                   # AutoSyncTrigger + DebouncedSyncManager
└── temporal/
    ├── workflows.py               # GitSyncWorkflow
    └── activities.py              # serialize_entity, commit_to_github
```

### Auto-Sync Trigger

```python
class AutoSyncTrigger:
    SYNCABLE_ENTITIES = ["pipeline", "semantic_model", "domain_model",
                         "agent", "policy", "contract"]

    @staticmethod
    async def on_entity_saved(workspace_id, entity_type, entity_id, action, actor_id):
        # 1. Check if auto-sync enabled for this workspace
        # 2. Check if entity_type is syncable
        # 3. Queue change in Redis (debounce window)
        # 4. After debounce expires, flush all pending changes as single commit
```

### Debouncing Strategy

```python
class DebouncedSyncManager:
    DEBOUNCE_WINDOW = 5  # seconds — wait for more changes before committing

    async def queue_change(self, workspace_id, entity_type, entity_id, action):
        # Store in Redis list with TTL
        # Schedule flush after DEBOUNCE_WINDOW

    async def flush(self, workspace_id):
        # Pop all pending changes from Redis
        # Serialize all changed entities
        # Create single commit: "[dataagentx] Update pipeline: X, Update agent: Y"
```

### Commit Message Generation

```python
def generate_commit_message(changes: list[dict], prefix: str = "[dataagentx]") -> str:
    """
    Examples:
    - "[dataagentx] Update pipeline: customer_ingestion"
    - "[dataagentx] Create semantic-model: revenue"
    - "[dataagentx] Update pipeline: order_sync, Delete agent: old_agent"
    - "[dataagentx] 5 changes (2 pipelines, 2 models, 1 agent)"
    """
    if len(changes) == 1:
        c = changes[0]
        return f"{prefix} {c['action'].title()} {c['entity_type']}: {c['name']}"
    elif len(changes) <= 3:
        parts = [f"{c['action'].title()} {c['entity_type']}: {c['name']}" for c in changes]
        return f"{prefix} {', '.join(parts)}"
    else:
        # Summarize
        by_type = {}
        for c in changes:
            by_type[c['entity_type']] = by_type.get(c['entity_type'], 0) + 1
        summary = ", ".join(f"{count} {t}s" for t, count in by_type.items())
        return f"{prefix} {len(changes)} changes ({summary})"
```

### Integration with GenericCRUDService

```python
# Modify backend/app/services/base.py — add post-save hook

class GenericCRUDService:
    def create(self, db, workspace_id, user_id, data):
        record = ...  # existing logic
        # NEW: trigger auto-sync
        await AutoSyncTrigger.on_entity_saved(
            workspace_id, self.model.__tablename__, record.id, "create", user_id
        )
        return record

    def update(self, db, id, workspace_id, user_id, data):
        record = ...  # existing logic
        await AutoSyncTrigger.on_entity_saved(
            workspace_id, self.model.__tablename__, record.id, "update", user_id
        )
        return record

    def delete(self, db, id, workspace_id, user_id):
        ...  # existing logic
        await AutoSyncTrigger.on_entity_saved(
            workspace_id, self.model.__tablename__, id, "delete", user_id
        )
```

### Frontend

- Auto-sync toggle in git sync config
- Real-time sync status indicator (syncing spinner, last synced timestamp)
- Sync history log (recent commits made by auto-sync)
- Error notification if sync fails

### Tasks

| # | Task | Effort |
|---|------|--------|
| 2.1 | `auto_sync.py` — AutoSyncTrigger + DebouncedSyncManager | 4h |
| 2.2 | Temporal workflow + activities for async git commit | 4h |
| 2.3 | Integrate trigger into `GenericCRUDService` (post-save hook) | 3h |
| 2.4 | Commit message generation logic | 1h |
| 2.5 | Redis setup for debounce queue (if not already available) | 2h |
| 2.6 | Frontend: auto-sync toggle + real-time status | 3h |
| 2.7 | Frontend: sync history log | 2h |
| 2.8 | Error handling + retry logic for failed commits | 2h |
| 2.9 | Integration test: save entity → verify commit in repo | 3h |

**Total Phase 2: ~24 hours (3 days)**

---


## Phase 3 — Import (Git → Platform)

### Goal
Import from a GitHub repo: clone/read the repo, parse all YAML + native files, create/update/delete entities in the platform. Handle conflicts when an entity exists with local changes.

### Backend Files

```
backend/app/services/git_sync/
├── import_service.py              # Orchestrates full repo import
├── incremental_import.py          # Import only changed files (for webhook use in Phase 4)
├── diff_engine.py                 # Computes what changed (new/updated/deleted)
├── conflict_detector.py           # Detects platform vs git conflicts
├── conflict_resolver.py           # Resolves conflicts (platform_wins/git_wins/manual)
└── entity_resolver.py             # Maps file paths ↔ entity IDs via lock file
```

### API Endpoints

```
POST /api/v1/git-sync/import
  Body: { "branch": "main", "dry_run": false }
  Response: { entities_created, entities_updated, entities_deleted, errors }

POST /api/v1/git-sync/import/preview
  Body: { "branch": "main" }
  Response: { changes: [{ path, kind, action, name }], summary: { create, update, delete } }

GET  /api/v1/git-sync/conflicts
  Response: { conflicts: [{ entity_id, kind, path, platform_modified_at, git_modified_at }] }

GET  /api/v1/git-sync/conflicts/{entity_id}/diff
  Response: { platform_content, git_content, unified_diff, changes }

POST /api/v1/git-sync/conflicts/{entity_id}/resolve
  Body: { resolution: "platform_wins" | "git_wins" | "manual", content?: string }
  Response: { resolved: true }
```

### Import Service Logic

```python
class ImportService:
    async def import_repo(self, branch: str = "main", dry_run: bool = False) -> dict:
        # 1. Get file tree from GitHub repo
        # 2. Group files by entity (find YAML files with 'kind:' field + sibling native files)
        # 3. Load existing lock file for ID mapping
        # 4. For each entity group:
        #    a. Validate via deserializer
        #    b. Check if entity exists (lock file or name match)
        #    c. If exists: check for conflicts
        #    d. If no conflict or dry_run=false: create/update entity
        # 5. Detect deletions (in lock but not in repo → soft-delete)
        # 6. Update lock file
        # 7. Return results summary
```

### Conflict Detection Logic

```python
class ConflictDetector:
    def detect(self, workspace_id) -> list[Conflict]:
        # For each entity in lock file:
        #   - Was entity modified in platform AFTER last_synced_at?
        #   - Was file modified in Git AFTER last_synced_at? (compare checksum)
        #   - If BOTH changed → conflict
        #   - If only one side changed → no conflict (auto-resolve)
```

### Conflict Resolution Strategies

| Strategy | Behavior |
|----------|----------|
| `platform_wins` | Keep platform version, push to Git (overwrite Git) |
| `git_wins` | Import Git version, overwrite platform entity |
| `manual` | User provides merged content via UI, apply to both |
| `skip` | Leave conflict unresolved, don't sync this entity |

### Frontend

- "Import from Repo" button
- Import preview modal (shows what will be created/updated/deleted)
- Confirm/cancel before executing
- Progress indicator during import
- Results summary (success/errors)
- Conflict banner when conflicts exist
- Side-by-side diff viewer for conflicts
- Resolution buttons (Use Git / Use Platform / Edit Manually)

### Tasks

| # | Task | Effort |
|---|------|--------|
| 3.1 | `entity_resolver.py` (lock file ↔ entity ID mapping) | 2h |
| 3.2 | `diff_engine.py` (detect new/updated/deleted from file tree) | 3h |
| 3.3 | `import_service.py` (full import orchestration) | 5h |
| 3.4 | `conflict_detector.py` | 3h |
| 3.5 | `conflict_resolver.py` (all 3 strategies) | 3h |
| 3.6 | All deserializers (pipeline, semantic, domain, agent, etc.) | 8h |
| 3.7 | Import + preview + conflict endpoints in router | 3h |
| 3.8 | Frontend: Import preview modal | 3h |
| 3.9 | Frontend: Conflict list + diff viewer | 5h |
| 3.10 | Frontend: Conflict resolution UI | 3h |
| 3.11 | Handle edge cases (missing refs, circular deps, invalid YAML) | 3h |
| 3.12 | Integration test: import from real repo | 3h |

**Total Phase 3: ~44 hours (5-6 days)**

---


## Phase 4 — Branch Workflow & PR Integration

### Goal
Link workspaces to Git branches. Changes auto-commit to the workspace's branch. Promote between environments via PRs. Manual "Pull from Git" to sync changes from merged PRs into target workspace (no webhooks).

### Concept

```
GitHub Repository: dataagentx/customer-analytics

  Branch: develop     <-->  Workspace: Dev Environment
  Branch: staging     <-->  Workspace: Stage Environment
  Branch: main        <-->  Workspace: Prod Environment

Promotion Flow:
  Dev workspace (auto-sync to develop branch)
       | PR: develop -> staging (via "Promote" button)
  Stage workspace (manual "Pull from Git" after PR merge)
       | PR: staging -> main (via "Promote" button)
  Prod workspace (manual "Pull from Git" after PR merge)
```

### Backend Files

```
backend/app/services/git_sync/
├── promotion_service.py           # Create PRs for environment promotion
└── branch_manager.py              # Branch creation, comparison, history
```

### API Endpoints

```
POST /api/v1/git-sync/promote
  Body: { "target_branch": "staging", "title": "Promote dev changes", "description": "..." }
  Response: { pull_request_url, pr_number, head, base }

POST /api/v1/git-sync/pull
  Body: { "branch": "main" }
  Response: { entities_created, entities_updated, entities_deleted, errors }

GET  /api/v1/git-sync/branches
  Response: { branches: [{ name, environment, last_commit_sha, last_commit_date, ahead, behind }] }

GET  /api/v1/git-sync/history
  Query: ?branch=main&per_page=20
  Response: { commits: [{ sha, message, author, date, files_changed }] }
```

### Promotion Service

```python
class PromotionService:
    async def promote(self, workspace_id, target_branch, title, description="") -> dict:
        # 1. Load sync config (get current branch)
        # 2. Create PR: current_branch -> target_branch
        # 3. PR body includes change summary (entities modified since last promotion)
        # 4. Return PR URL + number

    def _build_pr_body(self, workspace_id, description) -> str:
        # List all entities changed since last sync to target branch
        # Format as markdown checklist
```

### Branch Manager

```python
class BranchManager:
    async def list_branches(self, workspace_id) -> list[dict]:
        # List all branches in the repo
        # For each, check if bound to a workspace/environment
        # Include ahead/behind counts relative to main

    async def get_history(self, workspace_id, branch, per_page=20) -> list[dict]:
        # List commits on the branch
        # Parse commit messages to extract entity change info

    async def compare(self, workspace_id, base_branch, head_branch) -> dict:
        # Show what's different between two branches
        # Used for promotion preview
```

### Pull (Manual Refetch)

The "Pull from Git" action reuses the ImportService from Phase 3:

```python
@router.post("/pull")
async def pull_from_git(body: PullRequest, ctx, db):
    """Manual pull - re-import from the configured branch."""
    sync_config = get_sync_config(db, ctx.workspace_id)
    branch = body.branch or sync_config.branch
    import_service = ImportService(db, ctx.workspace_id, github_connector)
    result = await import_service.import_repo(branch=branch, dry_run=False)
    return success_response(data=result)
```

### Frontend

- Environment binding dropdown in sync config (DEV/STAGING/PROD mapped to branch)
- "Promote" button: creates PR to next environment's branch
- "Pull from Git" button: manual refetch (re-import from branch)
- Branch comparison view (what's different between environments)
- Commit history timeline (filterable by branch)
- PR status tracking (open PRs created by DataAgentX)

### Tasks

| # | Task | Effort |
|---|------|--------|
| 4.1 | Add environment_binding field to GitSyncConfig model + migration | 1h |
| 4.2 | `promotion_service.py` (create PR with change summary) | 3h |
| 4.3 | `branch_manager.py` (list, compare, history) | 3h |
| 4.4 | Add promote + pull + branches + history endpoints to router | 3h |
| 4.5 | Frontend: Environment binding UI | 3h |
| 4.6 | Frontend: Promote button + PR creation flow | 3h |
| 4.7 | Frontend: "Pull from Git" button (manual refetch) | 2h |
| 4.8 | Frontend: Commit history timeline | 4h |
| 4.9 | Frontend: Branch comparison view | 4h |
| 4.10 | Integration test: promote -> PR -> manual pull | 3h |

**Total Phase 4: ~29 hours (4 days)**

---

## Summary

| Phase | Description | Effort | Calendar |
|-------|-------------|--------|----------|
| 1 | Serialization & Export | ~45h | 6 days |
| 2 | Auto-Sync (Platform to Git) | ~24h | 3 days |
| 3 | Import (Git to Platform) + Conflict Resolution | ~44h | 5-6 days |
| 4 | Branch Workflow & PR Integration (manual pull) | ~29h | 4 days |
| **Total** | | **~142h** | **~18 days** |

### Execution Order

```
Phase 1 (Serialization & Export)
       |
Phase 2 (Auto-Sync) <-- can start after Phase 1 export works
       |
Phase 3 (Import + Conflicts) <-- needs Phase 1 deserializers
       |
Phase 4 (Branch + PRs + Manual Pull) <-- needs Phase 2 + 3
```

### MVP (Minimum Viable)

**Phase 1 alone** gives you:
- Manual "Push to Git" for full workspace backup
- Version-controlled YAML + SQL/Python files
- Disaster recovery (re-import from repo)
- Portable project definitions

---

## Dependencies

| Dependency | Required For | Status |
|-----------|-------------|--------|
| GitHub OAuth with `repo` scope | All phases | Done |
| GitHubConnector with all operations | All phases | Done |
| Temporal infrastructure | Phase 2 | Exists |
| Redis | Phase 2 (debouncing) | Needs verification |

---

## Database Migrations

| Phase | Migration | Description |
|-------|-----------|-------------|
| 1 | `create_git_sync_configs` | New table with repo, branch, sync settings |
| 4 | `add_environment_binding` | Add environment_binding column |

---

## Security

1. **Credentials NEVER in Git** — Serializers explicitly exclude credentials, auth_config, secrets
2. **Branch protection** — Recommend enabling on main/prod branches
3. **Audit logging** — All sync operations logged in audit_logs
4. **Rate limiting** — GitHub API: 5000 req/hour. Batch commits where possible.
