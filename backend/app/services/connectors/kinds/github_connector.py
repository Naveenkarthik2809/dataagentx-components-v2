"""
GitHub connector implementation — workspace service integration for VCS operations.

Supports PAT and OAuth authentication. Provides full GitHub API operations:
repos, branches, files, commits, PRs, tags, releases, webhooks, user/org, search.

Registered as a workspace_service connector — used by workspace_service_configs
for platform-level GitHub integration (not data pipeline ETL).
"""

import base64
import secrets
import time
from typing import Any, Optional

import httpx

from ..base import BaseConnector, ConnectorCapabilities, TriggerCapabilities
from ..factory import register_connector

GITHUB_API_BASE = "https://api.github.com"
GITHUB_OAUTH_AUTHORIZE_URL = "https://github.com/login/oauth/authorize"
GITHUB_OAUTH_TOKEN_URL = "https://github.com/login/oauth/access_token"

# Default OAuth scopes for full workspace integration
DEFAULT_SCOPES = "repo read:org read:user workflow"


@register_connector("github")
class GitHubConnector(BaseConnector):
    """
    GitHub connector — workspace service integration for VCS operations.

    Capabilities:
    - OAuth and PAT authentication
    - Repository CRUD
    - Branch management
    - File/tree browsing and manipulation
    - Multi-file commits via Git Data API
    - Pull request lifecycle
    - Tags and releases
    - Webhook management
    - User/org introspection
    - Code and repo search
    """

    # ═══════════════════════════════════════════════════════════════════════
    # REQUIRED ABSTRACT METHODS
    # ═══════════════════════════════════════════════════════════════════════

    def get_name(self) -> str:
        return "GitHub"

    def get_slug(self) -> str:
        return "github"

    def get_description(self) -> str:
        return "GitHub version control integration for repositories, branches, and collaboration."

    def get_icon(self) -> str:
        return "github"

    def get_category(self) -> str:
        return "version_control"

    # ═══════════════════════════════════════════════════════════════════════
    # CAPABILITIES & CONNECTION DEFINITION
    # ═══════════════════════════════════════════════════════════════════════

    def get_capabilities(self) -> ConnectorCapabilities:
        return ConnectorCapabilities(
            source=True,
            destination=True,
            schema_discovery=True,
            data_preview=True,
            incremental_sync=False,
            full_sync=True,
            batch_extraction=False,
            write_modes=["append"],
            triggers=TriggerCapabilities(webhook=True),
            oauth=True,
            workspace_service=True,
            service_operations=[
                # Repository operations
                "list_repos", "get_repo", "create_repo",
                # Branch operations
                "list_branches", "get_branch", "create_branch",
                "delete_branch", "get_default_branch",
                # File/Tree operations
                "get_file_tree", "get_file_content",
                "create_or_update_file", "delete_file",
                # Commit operations
                "list_commits", "get_commit", "create_commit", "compare_commits",
                # Push (ref update)
                "push",
                # Pull Request operations
                "list_pull_requests", "get_pull_request",
                "create_pull_request", "update_pull_request",
                "merge_pull_request", "list_pr_files", "list_pr_reviews",
                # Tag / Release operations
                "list_tags", "create_tag", "list_releases", "create_release",
                # Webhook operations
                "list_webhooks", "create_webhook", "delete_webhook", "ping_webhook",
                # User / Org operations
                "get_authenticated_user", "list_orgs", "list_org_repos",
                # Search
                "search_repos", "search_code",
            ],
        )

    def get_connection_definition(self) -> dict[str, Any]:
        return {
            "auth_methods": [
                {
                    "id": "github-pat",
                    "name": "Personal Access Token",
                    "description": "Authenticate using a GitHub personal access token",
                    "fields": [
                        {"name": "token", "label": "Personal Access Token", "type": "password", "required": True, "placeholder": "ghp_..."},
                        {"name": "username", "label": "Username", "type": "text", "required": False},
                        {"name": "org", "label": "Organization", "type": "text", "required": False},
                    ],
                },
                {
                    "id": "github-oauth",
                    "name": "OAuth (GitHub App)",
                    "description": "Authenticate using GitHub OAuth flow",
                    "fields": [],
                },
            ],
            "load_types": [],
        }

    def is_workspace_service(self) -> bool:
        return True

    def get_service_operations(self) -> list[str]:
        return self.get_capabilities().service_operations

    # ═══════════════════════════════════════════════════════════════════════
    # OAUTH SUPPORT
    # ═══════════════════════════════════════════════════════════════════════

    def supports_oauth(self) -> bool:
        return True

    def get_oauth_config(self) -> dict[str, Any]:
        return {
            "provider": "github",
            "authorization_url": GITHUB_OAUTH_AUTHORIZE_URL,
            "token_url": GITHUB_OAUTH_TOKEN_URL,
            "scopes": DEFAULT_SCOPES.split(),
            "scope_details": {
                "repo": "Full repository access (read/write code, commits, branches, PRs)",
                "read:org": "Read organization membership and repos",
                "read:user": "Read user profile information",
                "workflow": "Trigger and manage GitHub Actions workflows",
            },
        }

    def oauth_initiate(self, config: dict[str, Any], redirect_uri: str) -> dict[str, Any]:
        """Build GitHub OAuth authorization URL."""
        client_id = config.get("client_id")
        if not client_id:
            raise ValueError("client_id is required for GitHub OAuth")
        state = secrets.token_urlsafe(32)
        scopes = config.get("scopes", DEFAULT_SCOPES)
        url = (
            f"{GITHUB_OAUTH_AUTHORIZE_URL}"
            f"?client_id={client_id}"
            f"&redirect_uri={redirect_uri}"
            f"&scope={scopes}"
            f"&state={state}"
        )
        return {"redirect_url": url, "state": state}

    def oauth_callback(self, code: str, state: str, config: dict[str, Any]) -> dict[str, Any]:
        """Exchange authorization code for access token."""
        client_id = config.get("client_id")
        client_secret = config.get("client_secret")
        if not client_id or not client_secret:
            raise ValueError("client_id and client_secret are required")
        resp = httpx.post(
            GITHUB_OAUTH_TOKEN_URL,
            json={"client_id": client_id, "client_secret": client_secret, "code": code},
            headers={"Accept": "application/json"},
            timeout=30.0,
        )
        resp.raise_for_status()
        data = resp.json()
        return {
            "access_token": data.get("access_token"),
            "token_type": data.get("token_type", "bearer"),
            "scope": data.get("scope"),
        }

    def oauth_refresh(self, refresh_token: str, config: dict[str, Any]) -> dict[str, Any]:
        """GitHub classic OAuth tokens don't expire. Return as-is."""
        return {"access_token": refresh_token, "message": "GitHub tokens do not require refresh"}

    # ═══════════════════════════════════════════════════════════════════════
    # CONNECTION LIFECYCLE
    # ═══════════════════════════════════════════════════════════════════════

    def _build_client(self, config: dict[str, Any]) -> httpx.Client:
        """Build an authenticated httpx client for GitHub API."""
        token = config.get("token") or config.get("access_token")
        if not token:
            raise ValueError("No token or access_token found in config")
        return httpx.Client(
            base_url=GITHUB_API_BASE,
            headers={
                "Authorization": f"Bearer {token}",
                "Accept": "application/vnd.github+json",
                "X-GitHub-Api-Version": "2022-11-28",
            },
            timeout=30.0,
        )

    def connect(self, config: dict[str, Any]) -> Any:
        """Return an authenticated httpx client."""
        return self._build_client(config)

    def disconnect(self) -> None:
        """No persistent connection to close."""
        pass

    def test_connection(self, config: dict[str, Any]) -> dict[str, Any]:
        """Verify token by calling GET /user and checking scopes."""
        start = time.time()
        try:
            client = self._build_client(config)
            resp = client.get("/user")
            latency = int((time.time() - start) * 1000)
            if resp.status_code == 200:
                user = resp.json()
                scopes = resp.headers.get("X-OAuth-Scopes", "")
                return {
                    "success": True,
                    "message": f"Authenticated as {user['login']}",
                    "latency_ms": latency,
                    "user": user["login"],
                    "scopes": scopes,
                }
            return {
                "success": False,
                "message": f"GitHub API returned {resp.status_code}: {resp.text[:200]}",
                "latency_ms": latency,
            }
        except Exception as e:
            latency = int((time.time() - start) * 1000)
            return {"success": False, "message": str(e), "latency_ms": latency}

    # ═══════════════════════════════════════════════════════════════════════
    # SCHEMA DISCOVERY (repos/orgs mapped to schema concepts)
    # ═══════════════════════════════════════════════════════════════════════

    def discover_schema(self, config: dict[str, Any]) -> list[dict[str, Any]]:
        """Discover repos as schema objects."""
        result = self._list_repos(config, {})
        return [
            {"name": r.get("full_name", r.get("name", "")), "type": "repository"}
            for r in result.get("repositories", [])
        ]

    def fetch_schemas(self, config: dict[str, Any]) -> list[dict[str, Any]]:
        """Return orgs as schemas."""
        result = self._list_orgs(config, {})
        return [{"schema_name": o.get("login", "")} for o in result.get("organizations", [])]

    def list_tables(self, config: dict[str, Any], schema_name: str) -> list[dict[str, Any]]:
        """Return repos within an org as tables."""
        result = self._list_org_repos(config, {"org": schema_name})
        return [
            {"table_name": r.get("name", ""), "table_type": "REPOSITORY"}
            for r in result.get("repositories", [])
        ]

    def get_table_metadata(self, config: dict[str, Any], schema_name: str, table_name: str) -> dict[str, Any]:
        """Return repo metadata as table metadata."""
        result = self._get_repo(config, {"owner": schema_name, "repo": table_name})
        return {"schema_name": schema_name, "table_name": table_name, "columns": [], "metadata": result}

    def get_full_metadata(self, config: dict[str, Any]) -> dict[str, Any]:
        """Return all orgs + repos as full metadata tree."""
        orgs = self.fetch_schemas(config)
        schemas = []
        for org in orgs:
            tables = self.list_tables(config, org["schema_name"])
            schemas.append({"schema_name": org["schema_name"], "tables": tables})
        return {"schemas": schemas}

    def read(self, config, schema_object, *, limit=None, offset=None, filters=None):
        """Read commits from a repo (schema_object = 'owner/repo')."""
        parts = schema_object.split("/", 1)
        if len(parts) == 2:
            params = {"owner": parts[0], "repo": parts[1]}
            if limit:
                params["per_page"] = limit
            result = self._list_commits(config, params)
            return result.get("commits", [])
        return []

    def write(self, config, schema_object, data, *, mode="append"):
        """Write = create commit with file changes (schema_object = 'owner/repo')."""
        parts = schema_object.split("/", 1)
        if len(parts) == 2:
            result = self._create_commit(config, {
                "owner": parts[0], "repo": parts[1],
                "message": "Auto-commit via connector",
                "branch": "main",
                "files": data,
            })
            return {"rows_written": len(data), "status": "committed", **result}
        return {"rows_written": 0, "status": "invalid_schema_object"}

    # ═══════════════════════════════════════════════════════════════════════
    # SERVICE OPERATION DISPATCHER
    # ═══════════════════════════════════════════════════════════════════════

    def execute_operation(self, operation: str, config: dict[str, Any], params: dict[str, Any]) -> dict[str, Any]:
        """Dispatch to internal GitHub operation methods."""
        ops = {
            # Repos
            "list_repos": self._list_repos,
            "get_repo": self._get_repo,
            "create_repo": self._create_repo,
            # Branches
            "list_branches": self._list_branches,
            "get_branch": self._get_branch,
            "create_branch": self._create_branch,
            "delete_branch": self._delete_branch,
            "get_default_branch": self._get_default_branch,
            # Files / Tree
            "get_file_tree": self._get_file_tree,
            "get_file_content": self._get_file_content,
            "create_or_update_file": self._create_or_update_file,
            "delete_file": self._delete_file,
            # Commits
            "list_commits": self._list_commits,
            "get_commit": self._get_commit,
            "create_commit": self._create_commit,
            "compare_commits": self._compare_commits,
            # Push
            "push": self._push,
            # Pull Requests
            "list_pull_requests": self._list_pull_requests,
            "get_pull_request": self._get_pull_request,
            "create_pull_request": self._create_pull_request,
            "update_pull_request": self._update_pull_request,
            "merge_pull_request": self._merge_pull_request,
            "list_pr_files": self._list_pr_files,
            "list_pr_reviews": self._list_pr_reviews,
            # Tags / Releases
            "list_tags": self._list_tags,
            "create_tag": self._create_tag,
            "list_releases": self._list_releases,
            "create_release": self._create_release,
            # Webhooks
            "list_webhooks": self._list_webhooks,
            "create_webhook": self._create_webhook,
            "delete_webhook": self._delete_webhook,
            "ping_webhook": self._ping_webhook,
            # User / Org
            "get_authenticated_user": self._get_authenticated_user,
            "list_orgs": self._list_orgs,
            "list_org_repos": self._list_org_repos,
            # Search
            "search_repos": self._search_repos,
            "search_code": self._search_code,
        }
        handler = ops.get(operation)
        if not handler:
            raise NotImplementedError(f"Operation '{operation}' not supported by GitHubConnector")
        return handler(config, params)

    # ═══════════════════════════════════════════════════════════════════════
    # REPOSITORY OPERATIONS
    # ═══════════════════════════════════════════════════════════════════════

    def _list_repos(self, config: dict, params: dict) -> dict:
        """GET /user/repos — list repos for authenticated user."""
        client = self._build_client(config)
        per_page = params.get("per_page", 30)
        page = params.get("page", 1)
        sort = params.get("sort", "updated")
        resp = client.get(f"/user/repos?per_page={per_page}&page={page}&sort={sort}")
        repos = resp.json() if resp.status_code == 200 else []
        return {"repositories": repos, "total_count": len(repos)}

    def _get_repo(self, config: dict, params: dict) -> dict:
        """GET /repos/{owner}/{repo}"""
        client = self._build_client(config)
        owner, repo = params["owner"], params["repo"]
        resp = client.get(f"/repos/{owner}/{repo}")
        if resp.status_code == 200:
            return resp.json()
        return {"error": resp.text, "status_code": resp.status_code}

    def _create_repo(self, config: dict, params: dict) -> dict:
        """POST /user/repos or /orgs/{org}/repos"""
        client = self._build_client(config)
        org = params.get("org")
        url = f"/orgs/{org}/repos" if org else "/user/repos"
        body = {
            "name": params["name"],
            "private": params.get("private", True),
            "description": params.get("description", ""),
            "auto_init": params.get("auto_init", False),
        }
        resp = client.post(url, json=body)
        return resp.json()

    # ═══════════════════════════════════════════════════════════════════════
    # BRANCH OPERATIONS
    # ═══════════════════════════════════════════════════════════════════════

    def _list_branches(self, config: dict, params: dict) -> dict:
        """GET /repos/{owner}/{repo}/branches"""
        client = self._build_client(config)
        owner, repo = params["owner"], params["repo"]
        per_page = params.get("per_page", 30)
        resp = client.get(f"/repos/{owner}/{repo}/branches?per_page={per_page}")
        branches = resp.json() if resp.status_code == 200 else []
        return {"branches": branches}

    def _get_branch(self, config: dict, params: dict) -> dict:
        """GET /repos/{owner}/{repo}/branches/{branch}"""
        client = self._build_client(config)
        owner, repo, branch = params["owner"], params["repo"], params["branch"]
        resp = client.get(f"/repos/{owner}/{repo}/branches/{branch}")
        if resp.status_code == 200:
            return resp.json()
        return {"error": resp.text, "status_code": resp.status_code}

    def _create_branch(self, config: dict, params: dict) -> dict:
        """POST /repos/{owner}/{repo}/git/refs — create branch from SHA."""
        client = self._build_client(config)
        owner, repo = params["owner"], params["repo"]
        branch_name = params["branch"]
        sha = params["sha"]
        body = {"ref": f"refs/heads/{branch_name}", "sha": sha}
        resp = client.post(f"/repos/{owner}/{repo}/git/refs", json=body)
        return resp.json()

    def _delete_branch(self, config: dict, params: dict) -> dict:
        """DELETE /repos/{owner}/{repo}/git/refs/heads/{branch}"""
        client = self._build_client(config)
        owner, repo, branch = params["owner"], params["repo"], params["branch"]
        resp = client.delete(f"/repos/{owner}/{repo}/git/refs/heads/{branch}")
        return {"deleted": resp.status_code == 204}

    def _get_default_branch(self, config: dict, params: dict) -> dict:
        """Get default branch name for a repo."""
        repo_data = self._get_repo(config, params)
        return {"default_branch": repo_data.get("default_branch", "main")}

    # ═══════════════════════════════════════════════════════════════════════
    # FILE / TREE OPERATIONS
    # ═══════════════════════════════════════════════════════════════════════

    def _get_file_tree(self, config: dict, params: dict) -> dict:
        """GET /repos/{owner}/{repo}/git/trees/{sha}?recursive=1"""
        client = self._build_client(config)
        owner, repo = params["owner"], params["repo"]
        branch = params.get("branch", "main")
        recursive = params.get("recursive", True)
        url = f"/repos/{owner}/{repo}/git/trees/{branch}"
        if recursive:
            url += "?recursive=1"
        resp = client.get(url)
        if resp.status_code == 200:
            data = resp.json()
            return {"tree": data.get("tree", []), "truncated": data.get("truncated", False)}
        return {"tree": [], "truncated": False, "error": resp.text}

    def _get_file_content(self, config: dict, params: dict) -> dict:
        """GET /repos/{owner}/{repo}/contents/{path}?ref={branch}"""
        client = self._build_client(config)
        owner, repo = params["owner"], params["repo"]
        path = params["path"]
        branch = params.get("branch", "main")
        resp = client.get(f"/repos/{owner}/{repo}/contents/{path}?ref={branch}")
        if resp.status_code == 200:
            return resp.json()
        return {"error": resp.text, "status_code": resp.status_code}

    def _create_or_update_file(self, config: dict, params: dict) -> dict:
        """PUT /repos/{owner}/{repo}/contents/{path} — create or update a file."""
        client = self._build_client(config)
        owner, repo = params["owner"], params["repo"]
        path = params["path"]
        content_bytes = params["content"].encode() if isinstance(params["content"], str) else params["content"]
        body: dict[str, Any] = {
            "message": params["message"],
            "content": base64.b64encode(content_bytes).decode(),
            "branch": params.get("branch", "main"),
        }
        if params.get("sha"):
            body["sha"] = params["sha"]  # Required for updates
        resp = client.put(f"/repos/{owner}/{repo}/contents/{path}", json=body)
        return resp.json()

    def _delete_file(self, config: dict, params: dict) -> dict:
        """DELETE /repos/{owner}/{repo}/contents/{path}"""
        client = self._build_client(config)
        owner, repo = params["owner"], params["repo"]
        path = params["path"]
        body = {
            "message": params["message"],
            "sha": params["sha"],
            "branch": params.get("branch", "main"),
        }
        resp = client.request("DELETE", f"/repos/{owner}/{repo}/contents/{path}", json=body)
        if resp.status_code == 200:
            return resp.json()
        return {"deleted": False, "error": resp.text}

    # ═══════════════════════════════════════════════════════════════════════
    # COMMIT OPERATIONS
    # ═══════════════════════════════════════════════════════════════════════

    def _list_commits(self, config: dict, params: dict) -> dict:
        """GET /repos/{owner}/{repo}/commits"""
        client = self._build_client(config)
        owner, repo = params["owner"], params["repo"]
        branch = params.get("branch", "main")
        per_page = params.get("per_page", 30)
        page = params.get("page", 1)
        resp = client.get(
            f"/repos/{owner}/{repo}/commits?sha={branch}&per_page={per_page}&page={page}"
        )
        commits = resp.json() if resp.status_code == 200 else []
        return {"commits": commits}

    def _get_commit(self, config: dict, params: dict) -> dict:
        """GET /repos/{owner}/{repo}/commits/{sha}"""
        client = self._build_client(config)
        owner, repo, sha = params["owner"], params["repo"], params["sha"]
        resp = client.get(f"/repos/{owner}/{repo}/commits/{sha}")
        if resp.status_code == 200:
            return resp.json()
        return {"error": resp.text, "status_code": resp.status_code}

    def _create_commit(self, config: dict, params: dict) -> dict:
        """Create a multi-file commit using Git Data API (trees + commits + ref update).

        Params:
            owner, repo, branch, message, files: [{path, content, action}]
        """
        client = self._build_client(config)
        owner, repo = params["owner"], params["repo"]
        branch = params.get("branch", "main")
        message = params["message"]
        files = params.get("files", [])

        # 1. Get current branch HEAD SHA
        ref_resp = client.get(f"/repos/{owner}/{repo}/git/ref/heads/{branch}")
        if ref_resp.status_code != 200:
            return {"error": f"Branch '{branch}' not found", "status_code": ref_resp.status_code}
        head_sha = ref_resp.json()["object"]["sha"]

        # 2. Get base tree SHA
        commit_resp = client.get(f"/repos/{owner}/{repo}/git/commits/{head_sha}")
        if commit_resp.status_code != 200:
            return {"error": "Failed to get base commit", "status_code": commit_resp.status_code}
        base_tree_sha = commit_resp.json()["tree"]["sha"]

        # 3. Build tree items
        tree_items = []
        for f in files:
            action = f.get("action", "create")
            if action == "delete":
                tree_items.append({"path": f["path"], "mode": "100644", "type": "blob", "sha": None})
            else:
                tree_items.append({"path": f["path"], "mode": "100644", "type": "blob", "content": f["content"]})

        # 4. Create new tree
        tree_resp = client.post(
            f"/repos/{owner}/{repo}/git/trees",
            json={"base_tree": base_tree_sha, "tree": tree_items},
        )
        if tree_resp.status_code != 201:
            return {"error": "Failed to create tree", "detail": tree_resp.text}
        new_tree_sha = tree_resp.json()["sha"]

        # 5. Create commit object
        commit_create_resp = client.post(
            f"/repos/{owner}/{repo}/git/commits",
            json={"message": message, "tree": new_tree_sha, "parents": [head_sha]},
        )
        if commit_create_resp.status_code != 201:
            return {"error": "Failed to create commit", "detail": commit_create_resp.text}
        new_commit_sha = commit_create_resp.json()["sha"]

        # 6. Update branch ref to point to new commit
        ref_update_resp = client.patch(
            f"/repos/{owner}/{repo}/git/refs/heads/{branch}",
            json={"sha": new_commit_sha},
        )
        if ref_update_resp.status_code != 200:
            return {"error": "Failed to update ref", "detail": ref_update_resp.text}

        return {"commit_sha": new_commit_sha, "branch": branch, "files_changed": len(files)}

    def _compare_commits(self, config: dict, params: dict) -> dict:
        """GET /repos/{owner}/{repo}/compare/{base}...{head}"""
        client = self._build_client(config)
        owner, repo = params["owner"], params["repo"]
        base_ref, head_ref = params["base"], params["head"]
        resp = client.get(f"/repos/{owner}/{repo}/compare/{base_ref}...{head_ref}")
        if resp.status_code == 200:
            return resp.json()
        return {"error": resp.text, "status_code": resp.status_code}

    # ═══════════════════════════════════════════════════════════════════════
    # PUSH (REF UPDATE)
    # ═══════════════════════════════════════════════════════════════════════

    def _push(self, config: dict, params: dict) -> dict:
        """PATCH /repos/{owner}/{repo}/git/refs/heads/{branch} — update ref (force push supported)."""
        client = self._build_client(config)
        owner, repo = params["owner"], params["repo"]
        branch = params["branch"]
        sha = params["sha"]
        force = params.get("force", False)
        resp = client.patch(
            f"/repos/{owner}/{repo}/git/refs/heads/{branch}",
            json={"sha": sha, "force": force},
        )
        if resp.status_code == 200:
            return resp.json()
        return {"error": resp.text, "status_code": resp.status_code}

    # ═══════════════════════════════════════════════════════════════════════
    # PULL REQUEST OPERATIONS
    # ═══════════════════════════════════════════════════════════════════════

    def _list_pull_requests(self, config: dict, params: dict) -> dict:
        """GET /repos/{owner}/{repo}/pulls"""
        client = self._build_client(config)
        owner, repo = params["owner"], params["repo"]
        state = params.get("state", "open")
        per_page = params.get("per_page", 30)
        resp = client.get(f"/repos/{owner}/{repo}/pulls?state={state}&per_page={per_page}")
        prs = resp.json() if resp.status_code == 200 else []
        return {"pull_requests": prs}

    def _get_pull_request(self, config: dict, params: dict) -> dict:
        """GET /repos/{owner}/{repo}/pulls/{pull_number}"""
        client = self._build_client(config)
        owner, repo = params["owner"], params["repo"]
        pull_number = params["pull_number"]
        resp = client.get(f"/repos/{owner}/{repo}/pulls/{pull_number}")
        if resp.status_code == 200:
            return resp.json()
        return {"error": resp.text, "status_code": resp.status_code}

    def _create_pull_request(self, config: dict, params: dict) -> dict:
        """POST /repos/{owner}/{repo}/pulls"""
        client = self._build_client(config)
        owner, repo = params["owner"], params["repo"]
        body = {
            "title": params["title"],
            "head": params["head"],
            "base": params["base"],
            "body": params.get("body", ""),
            "draft": params.get("draft", False),
        }
        resp = client.post(f"/repos/{owner}/{repo}/pulls", json=body)
        return resp.json()

    def _update_pull_request(self, config: dict, params: dict) -> dict:
        """PATCH /repos/{owner}/{repo}/pulls/{pull_number}"""
        client = self._build_client(config)
        owner, repo = params["owner"], params["repo"]
        pull_number = params["pull_number"]
        body = {k: v for k, v in params.items() if k in ("title", "body", "state", "base")}
        resp = client.patch(f"/repos/{owner}/{repo}/pulls/{pull_number}", json=body)
        return resp.json()

    def _merge_pull_request(self, config: dict, params: dict) -> dict:
        """PUT /repos/{owner}/{repo}/pulls/{pull_number}/merge"""
        client = self._build_client(config)
        owner, repo = params["owner"], params["repo"]
        pull_number = params["pull_number"]
        body = {
            "merge_method": params.get("merge_method", "merge"),
        }
        if params.get("commit_title"):
            body["commit_title"] = params["commit_title"]
        if params.get("commit_message"):
            body["commit_message"] = params["commit_message"]
        resp = client.put(f"/repos/{owner}/{repo}/pulls/{pull_number}/merge", json=body)
        return resp.json()

    def _list_pr_files(self, config: dict, params: dict) -> dict:
        """GET /repos/{owner}/{repo}/pulls/{pull_number}/files"""
        client = self._build_client(config)
        owner, repo = params["owner"], params["repo"]
        pull_number = params["pull_number"]
        resp = client.get(f"/repos/{owner}/{repo}/pulls/{pull_number}/files")
        files = resp.json() if resp.status_code == 200 else []
        return {"files": files}

    def _list_pr_reviews(self, config: dict, params: dict) -> dict:
        """GET /repos/{owner}/{repo}/pulls/{pull_number}/reviews"""
        client = self._build_client(config)
        owner, repo = params["owner"], params["repo"]
        pull_number = params["pull_number"]
        resp = client.get(f"/repos/{owner}/{repo}/pulls/{pull_number}/reviews")
        reviews = resp.json() if resp.status_code == 200 else []
        return {"reviews": reviews}

    # ═══════════════════════════════════════════════════════════════════════
    # TAG / RELEASE OPERATIONS
    # ═══════════════════════════════════════════════════════════════════════

    def _list_tags(self, config: dict, params: dict) -> dict:
        """GET /repos/{owner}/{repo}/tags"""
        client = self._build_client(config)
        owner, repo = params["owner"], params["repo"]
        resp = client.get(f"/repos/{owner}/{repo}/tags")
        tags = resp.json() if resp.status_code == 200 else []
        return {"tags": tags}

    def _create_tag(self, config: dict, params: dict) -> dict:
        """POST /repos/{owner}/{repo}/git/tags — create annotated tag + ref."""
        client = self._build_client(config)
        owner, repo = params["owner"], params["repo"]
        tag_name = params["tag"]
        sha = params["sha"]
        message = params.get("message", "")

        # Create annotated tag object
        tag_body = {
            "tag": tag_name,
            "message": message,
            "object": sha,
            "type": "commit",
        }
        tag_resp = client.post(f"/repos/{owner}/{repo}/git/tags", json=tag_body)
        tag_data = tag_resp.json()

        # Create the ref pointing to the tag
        tag_sha = tag_data.get("sha", sha)
        client.post(
            f"/repos/{owner}/{repo}/git/refs",
            json={"ref": f"refs/tags/{tag_name}", "sha": tag_sha},
        )
        return tag_data

    def _list_releases(self, config: dict, params: dict) -> dict:
        """GET /repos/{owner}/{repo}/releases"""
        client = self._build_client(config)
        owner, repo = params["owner"], params["repo"]
        per_page = params.get("per_page", 30)
        resp = client.get(f"/repos/{owner}/{repo}/releases?per_page={per_page}")
        releases = resp.json() if resp.status_code == 200 else []
        return {"releases": releases}

    def _create_release(self, config: dict, params: dict) -> dict:
        """POST /repos/{owner}/{repo}/releases"""
        client = self._build_client(config)
        owner, repo = params["owner"], params["repo"]
        body = {
            "tag_name": params["tag_name"],
            "name": params.get("name", params["tag_name"]),
            "body": params.get("body", ""),
            "draft": params.get("draft", False),
            "prerelease": params.get("prerelease", False),
            "target_commitish": params.get("target", "main"),
        }
        resp = client.post(f"/repos/{owner}/{repo}/releases", json=body)
        return resp.json()

    # ═══════════════════════════════════════════════════════════════════════
    # WEBHOOK OPERATIONS
    # ═══════════════════════════════════════════════════════════════════════

    def _list_webhooks(self, config: dict, params: dict) -> dict:
        """GET /repos/{owner}/{repo}/hooks"""
        client = self._build_client(config)
        owner, repo = params["owner"], params["repo"]
        resp = client.get(f"/repos/{owner}/{repo}/hooks")
        webhooks = resp.json() if resp.status_code == 200 else []
        return {"webhooks": webhooks}

    def _create_webhook(self, config: dict, params: dict) -> dict:
        """POST /repos/{owner}/{repo}/hooks"""
        client = self._build_client(config)
        owner, repo = params["owner"], params["repo"]
        body = {
            "name": "web",
            "active": params.get("active", True),
            "events": params.get("events", ["push", "pull_request"]),
            "config": {
                "url": params["url"],
                "content_type": params.get("content_type", "json"),
                "insecure_ssl": "0",
            },
        }
        if params.get("secret"):
            body["config"]["secret"] = params["secret"]
        resp = client.post(f"/repos/{owner}/{repo}/hooks", json=body)
        return resp.json()

    def _delete_webhook(self, config: dict, params: dict) -> dict:
        """DELETE /repos/{owner}/{repo}/hooks/{hook_id}"""
        client = self._build_client(config)
        owner, repo = params["owner"], params["repo"]
        hook_id = params["hook_id"]
        resp = client.delete(f"/repos/{owner}/{repo}/hooks/{hook_id}")
        return {"deleted": resp.status_code == 204}

    def _ping_webhook(self, config: dict, params: dict) -> dict:
        """POST /repos/{owner}/{repo}/hooks/{hook_id}/pings"""
        client = self._build_client(config)
        owner, repo = params["owner"], params["repo"]
        hook_id = params["hook_id"]
        resp = client.post(f"/repos/{owner}/{repo}/hooks/{hook_id}/pings")
        return {"pinged": resp.status_code == 204}

    # ═══════════════════════════════════════════════════════════════════════
    # USER / ORG OPERATIONS
    # ═══════════════════════════════════════════════════════════════════════

    def _get_authenticated_user(self, config: dict, params: dict) -> dict:
        """GET /user — get the authenticated user's profile."""
        client = self._build_client(config)
        resp = client.get("/user")
        if resp.status_code == 200:
            return resp.json()
        return {"error": resp.text, "status_code": resp.status_code}

    def _list_orgs(self, config: dict, params: dict) -> dict:
        """GET /user/orgs — list organizations for the authenticated user."""
        client = self._build_client(config)
        per_page = params.get("per_page", 30)
        resp = client.get(f"/user/orgs?per_page={per_page}")
        orgs = resp.json() if resp.status_code == 200 else []
        return {"organizations": orgs}

    def _list_org_repos(self, config: dict, params: dict) -> dict:
        """GET /orgs/{org}/repos — list repositories for an organization."""
        client = self._build_client(config)
        org = params["org"]
        per_page = params.get("per_page", 30)
        sort = params.get("sort", "updated")
        resp = client.get(f"/orgs/{org}/repos?per_page={per_page}&sort={sort}")
        repos = resp.json() if resp.status_code == 200 else []
        return {"repositories": repos}

    # ═══════════════════════════════════════════════════════════════════════
    # SEARCH OPERATIONS
    # ═══════════════════════════════════════════════════════════════════════

    def _search_repos(self, config: dict, params: dict) -> dict:
        """GET /search/repositories?q={query}"""
        client = self._build_client(config)
        query = params["query"]
        per_page = params.get("per_page", 30)
        page = params.get("page", 1)
        resp = client.get(f"/search/repositories?q={query}&per_page={per_page}&page={page}")
        if resp.status_code == 200:
            data = resp.json()
            return {"total_count": data.get("total_count", 0), "repositories": data.get("items", [])}
        return {"total_count": 0, "repositories": [], "error": resp.text}

    def _search_code(self, config: dict, params: dict) -> dict:
        """GET /search/code?q={query}"""
        client = self._build_client(config)
        query = params["query"]
        per_page = params.get("per_page", 30)
        page = params.get("page", 1)
        resp = client.get(f"/search/code?q={query}&per_page={per_page}&page={page}")
        if resp.status_code == 200:
            data = resp.json()
            return {"total_count": data.get("total_count", 0), "items": data.get("items", [])}
        return {"total_count": 0, "items": [], "error": resp.text}
    # ═══════════════════════════════════════════════════════════════════════
    # WEBHOOK OPERATIONS
    # ═══════════════════════════════════════════════════════════════════════

    def _list_webhooks(self, config: dict, params: dict) -> dict:
        """GET /repos/{owner}/{repo}/hooks"""
        client = self._build_client(config)
        owner, repo = params["owner"], params["repo"]
        resp = client.get(f"/repos/{owner}/{repo}/hooks")
        webhooks = resp.json() if resp.status_code == 200 else []
        return {"webhooks": webhooks}

    def _create_webhook(self, config: dict, params: dict) -> dict:
        """POST /repos/{owner}/{repo}/hooks"""
        client = self._build_client(config)
        owner, repo = params["owner"], params["repo"]
        body = {
            "name": "web",
            "active": params.get("active", True),
            "events": params.get("events", ["push", "pull_request"]),
            "config": {
                "url": params["url"],
                "content_type": params.get("content_type", "json"),
                "insecure_ssl": "0",
            },
        }
        if params.get("secret"):
            body["config"]["secret"] = params["secret"]
        resp = client.post(f"/repos/{owner}/{repo}/hooks", json=body)
        return resp.json()

    def _delete_webhook(self, config: dict, params: dict) -> dict:
        """DELETE /repos/{owner}/{repo}/hooks/{hook_id}"""
        client = self._build_client(config)
        owner, repo = params["owner"], params["repo"]
        hook_id = params["hook_id"]
        resp = client.delete(f"/repos/{owner}/{repo}/hooks/{hook_id}")
        return {"deleted": resp.status_code == 204}

    def _ping_webhook(self, config: dict, params: dict) -> dict:
        """POST /repos/{owner}/{repo}/hooks/{hook_id}/pings"""
        client = self._build_client(config)
        owner, repo = params["owner"], params["repo"]
        hook_id = params["hook_id"]
        resp = client.post(f"/repos/{owner}/{repo}/hooks/{hook_id}/pings")
        return {"pinged": resp.status_code == 204}

    # ═══════════════════════════════════════════════════════════════════════
    # USER / ORG OPERATIONS
    # ═══════════════════════════════════════════════════════════════════════

    def _get_authenticated_user(self, config: dict, params: dict) -> dict:
        """GET /user — get the authenticated user's profile."""
        client = self._build_client(config)
        resp = client.get("/user")
        if resp.status_code == 200:
            return resp.json()
        return {"error": resp.text, "status_code": resp.status_code}

    def _list_orgs(self, config: dict, params: dict) -> dict:
        """GET /user/orgs — list organizations for authenticated user."""
        client = self._build_client(config)
        per_page = params.get("per_page", 30)
        resp = client.get(f"/user/orgs?per_page={per_page}")
        orgs = resp.json() if resp.status_code == 200 else []
        return {"organizations": orgs}

    def _list_org_repos(self, config: dict, params: dict) -> dict:
        """GET /orgs/{org}/repos — list repos for an organization."""
        client = self._build_client(config)
        org = params["org"]
        per_page = params.get("per_page", 30)
        sort = params.get("sort", "updated")
        resp = client.get(f"/orgs/{org}/repos?per_page={per_page}&sort={sort}")
        repos = resp.json() if resp.status_code == 200 else []
        return {"repositories": repos}

    # ═══════════════════════════════════════════════════════════════════════
    # SEARCH OPERATIONS
    # ═══════════════════════════════════════════════════════════════════════

    def _search_repos(self, config: dict, params: dict) -> dict:
        """GET /search/repositories?q={query}"""
        client = self._build_client(config)
        query = params["query"]
        per_page = params.get("per_page", 30)
        resp = client.get(f"/search/repositories?q={query}&per_page={per_page}")
        if resp.status_code == 200:
            data = resp.json()
            return {"total_count": data.get("total_count", 0), "repositories": data.get("items", [])}
        return {"total_count": 0, "repositories": [], "error": resp.text}

    def _search_code(self, config: dict, params: dict) -> dict:
        """GET /search/code?q={query}"""
        client = self._build_client(config)
        query = params["query"]
        per_page = params.get("per_page", 30)
        resp = client.get(f"/search/code?q={query}&per_page={per_page}")
        if resp.status_code == 200:
            data = resp.json()
            return {"total_count": data.get("total_count", 0), "items": data.get("items", [])}
        return {"total_count": 0, "items": [], "error": resp.text}
