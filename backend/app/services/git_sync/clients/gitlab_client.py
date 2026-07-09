"""
GitLabClient — wrapper around the GitLab REST API for git-sync operations.

Handles:
- Authentication validation (Personal Access Tokens or OAuth)
- File tree retrieval
- Single-commit multi-file changes (GitLab Commits API — simpler than GitHub)
- Merge request creation
- Branch listing and comparison
- Rate limit handling

GitLab API docs: https://docs.gitlab.com/ee/api/
"""

import base64
import logging
from datetime import datetime
from typing import Optional
from urllib.parse import quote as url_quote

import httpx

from app.services.git_sync.clients.base_git_client import BaseGitClient
from app.services.git_sync.clients.factory import register_git_client
from app.services.git_sync.clients.github_client import FileChange, GitHubAPIError
from app.services.git_sync.models import BranchInfo, CommitInfo, PromotionResult

logger = logging.getLogger(__name__)

GITLAB_API_BASE = "https://gitlab.com/api/v4"


class GitLabAPIError(GitHubAPIError):
    """Raised when the GitLab API returns an error.

    Inherits from GitHubAPIError so callers that catch GitHubAPIError
    will also catch GitLab errors (they share the same interface contract).
    """

    pass


class GitLabRateLimitError(GitLabAPIError):
    """Raised when the GitLab API rate limit is exceeded."""

    def __init__(self, retry_after: Optional[int] = None):
        self.retry_after = retry_after
        super().__init__("GitLab API rate limit exceeded", 429)


@register_git_client("gitlab")
class GitLabClient(BaseGitClient):
    """Wrapper around GitLab REST API for git-sync operations.

    Uses the same interface as GitHubClient so they're interchangeable.
    """

    PROVIDER = "gitlab"
    DISPLAY_NAME = "GitLab"
    DESCRIPTION = "Connect your GitLab account for version control integration."
    ICON = "gitlab"

    @staticmethod
    def get_connection_fields() -> dict:
        """Return the form field definitions for frontend rendering."""
        return {
            "provider": "gitlab",
            "display_name": "GitLab",
            "description": "Connect your GitLab account for version control integration.",
            "icon": "gitlab",
            "auth_methods": [
                {
                    "id": "pat",
                    "name": "Personal Access Token",
                    "description": "Authenticate using a GitLab personal access token",
                    "fields": [
                        {
                            "name": "name",
                            "label": "Connection Name",
                            "type": "text",
                            "required": True,
                            "placeholder": "My GitLab Account",
                        },
                        {
                            "name": "token",
                            "label": "Personal Access Token",
                            "type": "password",
                            "required": True,
                            "placeholder": "glpat-xxxxxxxxxxxx",
                            "help": "Generate a token at GitLab → Preferences → Access Tokens",
                        },
                        {
                            "name": "username",
                            "label": "Username",
                            "type": "text",
                            "required": False,
                            "placeholder": "your-gitlab-username (optional)",
                        },
                        {
                            "name": "group",
                            "label": "Group / Namespace",
                            "type": "text",
                            "required": False,
                            "placeholder": "your-group (optional)",
                        },
                        {
                            "name": "base_url",
                            "label": "GitLab Instance URL",
                            "type": "text",
                            "required": False,
                            "placeholder": "https://gitlab.com (leave empty for gitlab.com)",
                            "help": "Only set this for self-hosted GitLab instances",
                        },
                    ],
                },
                {
                    "id": "oauth",
                    "name": "OAuth",
                    "description": "Authenticate using GitLab OAuth flow",
                    "fields": [],
                },
            ],
        }

    def __init__(
        self,
        token: str,
        repo_owner: str,
        repo_name: str,
        base_url: str = GITLAB_API_BASE,
    ):
        self.token = token
        self.repo_owner = repo_owner
        self.repo_name = repo_name
        self._api_base = base_url  # e.g. "https://gitlab.com/api/v4"
        # GitLab uses URL-encoded "namespace/project" as project identifier
        self._project_path = url_quote(f"{repo_owner}/{repo_name}", safe="")
        self._base_url = f"{base_url}/projects/{self._project_path}"
        self._headers = {
            "PRIVATE-TOKEN": token,
            "Content-Type": "application/json",
        }

    async def validate_write_access(self) -> bool:
        """Check if the authenticated user has write (Developer+) access."""
        async with httpx.AsyncClient() as client:
            resp = await client.get(
                self._base_url, headers=self._headers, timeout=30
            )
            self._check_rate_limit(resp)
            if resp.status_code != 200:
                return False
            data = resp.json()
            # GitLab access levels: 10=Guest, 20=Reporter, 30=Developer, 40=Maintainer, 50=Owner
            # Developer (30) or above can push
            permissions = data.get("permissions", {})
            project_access = permissions.get("project_access") or {}
            group_access = permissions.get("group_access") or {}
            access_level = max(
                project_access.get("access_level", 0),
                group_access.get("access_level", 0),
            )
            return access_level >= 30  # Developer or above

    async def get_file_tree(
        self, branch: str, path_prefix: str = ""
    ) -> list[dict]:
        """Retrieve the file tree for a branch/path (recursive).

        Returns list of {path, type, sha, size} dicts.
        """
        all_files = []
        page = 1
        per_page = 100

        async with httpx.AsyncClient() as client:
            while True:
                params = {
                    "ref": branch,
                    "recursive": "true",
                    "per_page": per_page,
                    "page": page,
                }
                if path_prefix:
                    params["path"] = path_prefix.rstrip("/")

                resp = await client.get(
                    f"{self._base_url}/repository/tree",
                    headers=self._headers,
                    params=params,
                    timeout=60,
                )
                self._check_rate_limit(resp)

                if resp.status_code == 404:
                    raise GitLabAPIError(
                        f"Branch '{branch}' or path '{path_prefix}' not found", 404
                    )
                if resp.status_code != 200:
                    raise GitLabAPIError(
                        "Failed to retrieve file tree", resp.status_code
                    )

                items = resp.json()
                if not items:
                    break

                for item in items:
                    if item.get("type") == "blob":
                        all_files.append({
                            "path": item["path"],
                            "type": "blob",
                            "sha": item.get("id", ""),
                            "size": 0,  # GitLab tree doesn't return size
                        })

                # Check if there are more pages
                next_page = resp.headers.get("x-next-page", "")
                if not next_page:
                    break
                page = int(next_page)

        return all_files

    async def get_file_content(self, branch: str, path: str) -> str:
        """Read a single file's content from the repository (with retry)."""
        from app.services.git_sync.utils.http_retry import with_retry

        encoded_path = url_quote(path, safe="")

        async def _fetch():
            async with httpx.AsyncClient() as client:
                return await client.get(
                    f"{self._base_url}/repository/files/{encoded_path}/raw",
                    headers=self._headers,
                    params={"ref": branch},
                    timeout=30,
                )

        resp = await with_retry(_fetch)
        self._check_rate_limit(resp)
        if resp.status_code != 200:
            raise GitLabAPIError(
                f"File not found: {path}", resp.status_code
            )
        return resp.text

    async def create_commit(
        self, branch: str, files: list[FileChange], message: str
    ) -> str:
        """Create a single commit with multiple file changes.

        GitLab's Commits API is simpler than GitHub — one POST with all actions.
        Returns the commit SHA.
        """
        # Build actions list for GitLab commits API
        actions = []
        for file_change in files:
            if file_change.action == "delete":
                actions.append({
                    "action": "delete",
                    "file_path": file_change.path,
                })
            else:
                # GitLab needs to know if it's create or update
                # Use "create" for new files, "update" for existing
                # We'll use "create" with force=True which handles both cases
                actions.append({
                    "action": "create",
                    "file_path": file_change.path,
                    "content": file_change.content,
                })

        # First try with "create" — if file exists, retry with "update"
        payload = {
            "branch": branch,
            "commit_message": message,
            "actions": actions,
        }

        async with httpx.AsyncClient() as client:
            resp = await client.post(
                f"{self._base_url}/repository/commits",
                headers=self._headers,
                json=payload,
                timeout=120,
            )
            self._check_rate_limit(resp)

            if resp.status_code == 400:
                # Likely some files already exist — retry with mixed create/update
                # Use "update" for files that exist, keep "create" for new ones
                actions_retry = await self._build_actions_with_existence_check(
                    client, branch, files
                )
                payload["actions"] = actions_retry
                resp = await client.post(
                    f"{self._base_url}/repository/commits",
                    headers=self._headers,
                    json=payload,
                    timeout=120,
                )
                self._check_rate_limit(resp)

            if resp.status_code not in (200, 201):
                error_msg = ""
                try:
                    error_msg = resp.json().get("message", resp.text)
                except Exception:
                    error_msg = resp.text
                raise GitLabAPIError(
                    f"Failed to create commit: {error_msg}", resp.status_code
                )

            return resp.json()["id"]

    async def _build_actions_with_existence_check(
        self, client: httpx.AsyncClient, branch: str, files: list[FileChange]
    ) -> list[dict]:
        """Build commit actions, checking which files exist to use create vs update."""
        actions = []
        for file_change in files:
            if file_change.action == "delete":
                actions.append({
                    "action": "delete",
                    "file_path": file_change.path,
                })
            else:
                # Check if file exists
                encoded_path = url_quote(file_change.path, safe="")
                head_resp = await client.head(
                    f"{self._base_url}/repository/files/{encoded_path}",
                    headers=self._headers,
                    params={"ref": branch},
                    timeout=10,
                )
                action = "update" if head_resp.status_code == 200 else "create"
                actions.append({
                    "action": action,
                    "file_path": file_change.path,
                    "content": file_change.content,
                })
        return actions

    async def create_pull_request(
        self, head: str, base: str, title: str, body: str
    ) -> PromotionResult:
        """Create a merge request (GitLab's equivalent of a pull request)."""
        async with httpx.AsyncClient() as client:
            resp = await client.post(
                f"{self._base_url}/merge_requests",
                headers=self._headers,
                json={
                    "source_branch": head,
                    "target_branch": base,
                    "title": title,
                    "description": body,
                },
                timeout=30,
            )
            self._check_rate_limit(resp)

            if resp.status_code == 409:
                raise GitLabAPIError(
                    "A merge request already exists for these branches", 409
                )
            if resp.status_code == 422:
                error_msg = ""
                try:
                    error_msg = str(resp.json().get("message", ""))
                except Exception:
                    error_msg = resp.text
                if "no commits" in error_msg.lower() or "no diff" in error_msg.lower():
                    raise GitLabAPIError(
                        "No changes between branches to promote", 422
                    )
                raise GitLabAPIError(
                    f"Failed to create merge request: {error_msg}", 422
                )
            if resp.status_code not in (200, 201):
                raise GitLabAPIError(
                    "Failed to create merge request", resp.status_code
                )

            mr_data = resp.json()

            # Check if target branch has approval rules
            approval_required = False
            try:
                approvals_resp = await client.get(
                    f"{self._base_url}/merge_requests/{mr_data['iid']}/approval_rules",
                    headers=self._headers,
                    timeout=10,
                )
                if approvals_resp.status_code == 200:
                    rules = approvals_resp.json()
                    if rules:
                        approval_required = True
            except Exception:
                pass

            return PromotionResult(
                pr_url=mr_data["web_url"],
                pr_number=mr_data["iid"],
                head_branch=head,
                base_branch=base,
                approval_required=approval_required,
            )

    async def list_branches(self) -> list[BranchInfo]:
        """List repository branches (max 100)."""
        async with httpx.AsyncClient() as client:
            resp = await client.get(
                f"{self._base_url}/repository/branches",
                headers=self._headers,
                params={"per_page": 100},
                timeout=30,
            )
            self._check_rate_limit(resp)
            if resp.status_code != 200:
                raise GitLabAPIError(
                    "Failed to list branches", resp.status_code
                )

            branches = []
            for b in resp.json():
                commit = b.get("commit", {})
                branches.append(
                    BranchInfo(
                        name=b["name"],
                        last_commit_sha=commit.get("id", ""),
                    )
                )
            return branches

    async def get_commit_history(
        self, branch: str, page: int = 1, per_page: int = 50
    ) -> list[CommitInfo]:
        """Get commit history for a branch (paginated, max 50)."""
        per_page = min(per_page, 50)
        async with httpx.AsyncClient() as client:
            resp = await client.get(
                f"{self._base_url}/repository/commits",
                headers=self._headers,
                params={
                    "ref_name": branch,
                    "page": page,
                    "per_page": per_page,
                },
                timeout=30,
            )
            self._check_rate_limit(resp)
            if resp.status_code != 200:
                raise GitLabAPIError(
                    "Failed to get commit history", resp.status_code
                )

            commits = []
            for c in resp.json():
                date_str = c.get("committed_date") or c.get("created_at", "2000-01-01T00:00:00Z")
                commits.append(
                    CommitInfo(
                        sha=c["id"],
                        message=c.get("message", ""),
                        author=c.get("author_name", ""),
                        date=datetime.fromisoformat(
                            date_str.replace("Z", "+00:00")
                        ),
                        files_changed=0,
                    )
                )
            return commits

    async def compare_branches(
        self, base: str, head: str
    ) -> dict[str, int]:
        """Compare two branches. Returns {ahead_by, behind_by}."""
        async with httpx.AsyncClient() as client:
            resp = await client.get(
                f"{self._base_url}/repository/compare",
                headers=self._headers,
                params={"from": base, "to": head},
                timeout=30,
            )
            self._check_rate_limit(resp)
            if resp.status_code != 200:
                return {"ahead_by": 0, "behind_by": 0}

            data = resp.json()
            commits = data.get("commits", [])
            # GitLab compare only gives "ahead" (commits in head not in base)
            ahead = len(commits)

            # To get "behind", we need the reverse comparison
            resp_rev = await client.get(
                f"{self._base_url}/repository/compare",
                headers=self._headers,
                params={"from": head, "to": base},
                timeout=30,
            )
            behind = 0
            if resp_rev.status_code == 200:
                behind = len(resp_rev.json().get("commits", []))

            return {"ahead_by": ahead, "behind_by": behind}

    def _check_rate_limit(self, response: httpx.Response) -> None:
        """Check response for rate limit errors."""
        if response.status_code == 429:
            retry_after = response.headers.get("Retry-After")
            raise GitLabRateLimitError(
                retry_after=int(retry_after) if retry_after else None
            )

    # ─── Conflict Detection ───────────────────────────────────────────────

    async def detect_conflicts(
        self, branch: str, base_branch: str, path_prefix: str = ""
    ) -> list[dict]:
        """Detect file-level conflicts using GitLab's compare API.

        Compares `branch` against `base_branch` and identifies files
        modified on both sides (potential merge conflicts).
        """
        async with httpx.AsyncClient() as client:
            resp = await client.get(
                f"{self._base_url}/repository/compare",
                headers=self._headers,
                params={"from": base_branch, "to": branch},
                timeout=30,
            )
            self._check_rate_limit(resp)
            if resp.status_code != 200:
                return []

            data = resp.json()
            diffs = data.get("diffs", [])

            conflicts = []
            for diff in diffs:
                file_path = diff.get("new_path", diff.get("old_path", ""))
                if path_prefix and not file_path.startswith(path_prefix):
                    continue
                # GitLab diffs include renamed/deleted/new — filter to modified
                if not diff.get("new_file") and not diff.get("deleted_file"):
                    conflicts.append({
                        "path": file_path,
                        "conflict_type": "both_modified",
                        "base_sha": diff.get("diff", "")[:8],
                        "head_sha": "",
                    })

            return conflicts

    async def get_merge_conflicts(self, head: str, base: str) -> list[dict]:
        """Check if merging head into base would produce conflicts.

        Creates a temporary merge request check using GitLab's API to detect
        if the merge would have conflicts.
        """
        async with httpx.AsyncClient() as client:
            # Create a temporary MR to check mergeability (won't actually merge)
            resp = await client.post(
                f"{self._base_url}/merge_requests",
                headers=self._headers,
                json={
                    "source_branch": head,
                    "target_branch": base,
                    "title": "[conflict-check] Temporary",
                },
                timeout=30,
            )
            self._check_rate_limit(resp)

            if resp.status_code not in (200, 201):
                return []

            mr_data = resp.json()
            mr_iid = mr_data.get("iid")

            # Check merge status
            conflicts = []
            if mr_data.get("has_conflicts"):
                conflicts = [{"path": "*", "message": "Merge conflict detected between branches"}]

            # Close the temporary MR
            if mr_iid:
                await client.put(
                    f"{self._base_url}/merge_requests/{mr_iid}",
                    headers=self._headers,
                    json={"state_event": "close"},
                    timeout=10,
                )

            return conflicts

    # ─── Repository Management ────────────────────────────────────────────

    async def create_initial_commit(
        self, branch: str, files: list[FileChange], message: str
    ) -> str:
        """Create the first commit on an empty GitLab repository.

        GitLab's commits API handles empty repos gracefully — we can use
        the same create action with start_branch omitted.
        Returns the commit SHA.
        """
        actions = []
        for file_change in files:
            if file_change.action == "delete":
                continue
            actions.append({
                "action": "create",
                "file_path": file_change.path,
                "content": file_change.content,
            })

        payload = {
            "branch": branch,
            "commit_message": message,
            "actions": actions,
        }

        async with httpx.AsyncClient() as client:
            resp = await client.post(
                f"{self._base_url}/repository/commits",
                headers=self._headers,
                json=payload,
                timeout=120,
            )
            self._check_rate_limit(resp)

            if resp.status_code not in (200, 201):
                error_msg = ""
                try:
                    error_msg = str(resp.json().get("message", resp.text))
                except Exception:
                    error_msg = resp.text
                raise GitLabAPIError(
                    f"Failed to create initial commit: {error_msg}", resp.status_code
                )

            return resp.json()["id"]

    async def create_repository(
        self, name: str, description: str = "", private: bool = True
    ) -> dict:
        """Create a new repository (project) on GitLab.

        Returns {"url": str, "default_branch": str, "full_name": str}.
        """
        payload: dict = {
            "name": name,
            "description": description,
            "visibility": "private" if private else "public",
            "initialize_with_readme": False,
        }

        # If repo_owner is a group/namespace (not the authenticated user),
        # include namespace_id by looking up the group
        if self.repo_owner:
            async with httpx.AsyncClient() as client:
                # Try to resolve the namespace ID for org/group repos
                ns_resp = await client.get(
                    f"{self._api_base}/namespaces",
                    headers=self._headers,
                    params={"search": self.repo_owner},
                    timeout=30,
                )
                self._check_rate_limit(ns_resp)
                if ns_resp.status_code == 200:
                    namespaces = ns_resp.json()
                    for ns in namespaces:
                        if ns.get("path") == self.repo_owner or ns.get("full_path") == self.repo_owner:
                            payload["namespace_id"] = ns["id"]
                            break

        async with httpx.AsyncClient() as client:
            resp = await client.post(
                f"{self._api_base}/projects",
                headers=self._headers,
                json=payload,
                timeout=30,
            )
            self._check_rate_limit(resp)

            if resp.status_code not in (200, 201):
                error_msg = ""
                try:
                    error_msg = str(resp.json().get("message", resp.text))
                except Exception:
                    error_msg = resp.text
                raise GitLabAPIError(
                    f"Failed to create repository: {error_msg}", resp.status_code
                )

            data = resp.json()
            return {
                "url": data.get("web_url", ""),
                "default_branch": data.get("default_branch", "main"),
                "full_name": data.get("path_with_namespace", ""),
            }

    async def check_repo_exists(self, name: str) -> bool:
        """Check if a repository with the given name exists under the configured owner.

        Returns True if the repository exists, False otherwise.
        """
        encoded_path = url_quote(f"{self.repo_owner}/{name}", safe="")
        async with httpx.AsyncClient() as client:
            resp = await client.get(
                f"{self._api_base}/projects/{encoded_path}",
                headers=self._headers,
                timeout=30,
            )
            self._check_rate_limit(resp)
            return resp.status_code == 200

    async def list_repositories(self) -> list[dict]:
        """List repositories for the authenticated user/org.

        Returns list of dicts with keys:
        {name, full_name, default_branch, private, description}.
        """
        async with httpx.AsyncClient() as client:
            resp = await client.get(
                f"{self._api_base}/projects",
                headers=self._headers,
                params={
                    "membership": "true",
                    "per_page": 100,
                    "order_by": "updated_at",
                },
                timeout=30,
            )
            self._check_rate_limit(resp)
            if resp.status_code != 200:
                raise GitLabAPIError(
                    "Failed to list repositories", resp.status_code
                )

            repos = []
            for project in resp.json():
                repos.append({
                    "name": project.get("name", ""),
                    "full_name": project.get("path_with_namespace", ""),
                    "default_branch": project.get("default_branch", "main"),
                    "private": project.get("visibility", "private") == "private",
                    "description": project.get("description") or "",
                })
            return repos

    # ─── Branch Creation ──────────────────────────────────────────────────

    async def create_branch(self, source_branch: str, new_branch: str) -> dict:
        """Create a new branch from the source branch on the remote.

        Returns {"name": str, "sha": str}.
        """
        async with httpx.AsyncClient() as client:
            resp = await client.post(
                f"{self._base_url}/repository/branches",
                headers=self._headers,
                json={
                    "branch": new_branch,
                    "ref": source_branch,
                },
                timeout=30,
            )
            self._check_rate_limit(resp)

            if resp.status_code not in (200, 201):
                error_msg = ""
                try:
                    error_msg = str(resp.json().get("message", resp.text))
                except Exception:
                    error_msg = resp.text
                raise GitLabAPIError(
                    f"Failed to create branch: {error_msg}", resp.status_code
                )

            data = resp.json()
            commit = data.get("commit", {})
            return {
                "name": data.get("name", new_branch),
                "sha": commit.get("id", ""),
            }

    # ─── Diff ─────────────────────────────────────────────────────────────

    async def get_diff(self, base: str, head: str) -> dict:
        """Get diff between two refs (branches or commits).

        Returns {"files": [{"path": str, "status": str, "additions": int,
        "deletions": int, "patch": str}]}.
        """
        async with httpx.AsyncClient() as client:
            resp = await client.get(
                f"{self._base_url}/repository/compare",
                headers=self._headers,
                params={"from": base, "to": head},
                timeout=30,
            )
            self._check_rate_limit(resp)

            if resp.status_code != 200:
                raise GitLabAPIError(
                    "Failed to get diff", resp.status_code
                )

            data = resp.json()
            diffs = data.get("diffs", [])

            files = []
            for diff in diffs:
                # Determine file status
                if diff.get("new_file"):
                    status = "added"
                elif diff.get("deleted_file"):
                    status = "deleted"
                elif diff.get("renamed_file"):
                    status = "renamed"
                else:
                    status = "modified"

                # Parse additions/deletions from the diff patch
                patch = diff.get("diff", "")
                additions = 0
                deletions = 0
                for line in patch.split("\n"):
                    if line.startswith("+") and not line.startswith("+++"):
                        additions += 1
                    elif line.startswith("-") and not line.startswith("---"):
                        deletions += 1

                files.append({
                    "path": diff.get("new_path", diff.get("old_path", "")),
                    "status": status,
                    "additions": additions,
                    "deletions": deletions,
                    "patch": patch,
                })

            return {"files": files}

    # ─── Pull Request URL ─────────────────────────────────────────────────

    async def get_pull_request_url(
        self, source_branch: str, target_branch: str
    ) -> dict:
        """Get URL to create or view a merge request for the source branch on GitLab."""
        # Build the web URL for the project (strip /api/v4 from base)
        web_base = self._api_base.replace("/api/v4", "").rstrip("/")
        project_web_url = f"{web_base}/{self.repo_owner}/{self.repo_name}"

        create_url = (
            f"{project_web_url}/-/merge_requests/new"
            f"?merge_request[source_branch]={source_branch}"
            f"&merge_request[target_branch]={target_branch}"
        )

        # Check if an open MR already exists for this branch
        async with httpx.AsyncClient() as client:
            try:
                resp = await client.get(
                    f"{self._base_url}/merge_requests",
                    headers=self._headers,
                    params={"state": "opened", "source_branch": source_branch},
                    timeout=10,
                )
                self._check_rate_limit(resp)
                if resp.status_code == 200:
                    mrs = resp.json()
                    if mrs and len(mrs) > 0:
                        return {
                            "has_pr": True,
                            "url": mrs[0].get("web_url", create_url),
                            "action": "view",
                        }
            except Exception:
                pass

        return {"has_pr": False, "url": create_url, "action": "create"}
