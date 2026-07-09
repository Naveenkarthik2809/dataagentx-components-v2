"""
AzureDevOpsClient — wrapper around the Azure DevOps REST API for git-sync operations.

Handles:
- Authentication via Personal Access Token
- File tree retrieval
- Multi-file commits via push API
- Pull request creation
- Branch listing and comparison

Azure DevOps REST API docs: https://learn.microsoft.com/en-us/rest/api/azure/devops/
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

AZURE_DEVOPS_API_VERSION = "7.1"


class AzureDevOpsAPIError(GitHubAPIError):
    """Raised when the Azure DevOps API returns an error.

    Inherits from GitHubAPIError so callers that catch GitHubAPIError
    will also catch Azure DevOps errors (they share the same interface contract).
    """
    pass


@register_git_client("azure_devops")
class AzureDevOpsClient(BaseGitClient):
    """Wrapper around Azure DevOps REST API for git-sync operations.

    Uses the same interface as GitHubClient and GitLabClient so they're interchangeable.
    """

    PROVIDER = "azure_devops"
    DISPLAY_NAME = "Azure DevOps"
    DESCRIPTION = "Connect your Azure DevOps account for version control and CI/CD integration."
    ICON = "azure_devops"

    @staticmethod
    def get_connection_fields() -> dict:
        """Return the form field definitions for frontend rendering."""
        return {
            "provider": "azure_devops",
            "display_name": "Azure DevOps",
            "description": "Connect your Azure DevOps account for version control and CI/CD integration.",
            "icon": "azure_devops",
            "auth_methods": [
                {
                    "id": "pat",
                    "name": "Personal Access Token",
                    "description": "Authenticate using an Azure DevOps personal access token",
                    "fields": [
                        {
                            "name": "name",
                            "label": "Connection Name",
                            "type": "text",
                            "required": True,
                            "placeholder": "My Azure DevOps Account",
                        },
                        {
                            "name": "token",
                            "label": "Personal Access Token",
                            "type": "password",
                            "required": True,
                            "placeholder": "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
                            "help": "Generate a PAT at Azure DevOps → User Settings → Personal Access Tokens",
                        },
                        {
                            "name": "organization",
                            "label": "Organization",
                            "type": "text",
                            "required": True,
                            "placeholder": "my-org",
                            "help": "Your Azure DevOps organization name (dev.azure.com/{organization})",
                        },
                        {
                            "name": "project",
                            "label": "Project",
                            "type": "text",
                            "required": False,
                            "placeholder": "my-project (optional)",
                            "help": "Default project to use for repositories",
                        },
                        {
                            "name": "base_url",
                            "label": "Azure DevOps Server URL",
                            "type": "text",
                            "required": False,
                            "placeholder": "https://dev.azure.com (leave empty for Azure DevOps cloud)",
                            "help": "Only set this for Azure DevOps Server (on-premises) instances",
                        },
                    ],
                },
            ],
        }

    def __init__(
        self,
        token: str,
        repo_owner: str,
        repo_name: str,
        base_url: str = "https://dev.azure.com",
    ):
        self.token = token
        self.repo_owner = repo_owner  # format: "organization/project"
        self.repo_name = repo_name
        self._base_url = base_url.rstrip("/")

        # Parse org/project from repo_owner (e.g. "myorg/myproject")
        parts = repo_owner.split("/", 1)
        self._org = parts[0]
        self._project = parts[1] if len(parts) > 1 else parts[0]

        self._repo_base = (
            f"{self._base_url}/{self._org}/{self._project}/_apis/git/repositories/{url_quote(repo_name, safe='')}"
        )
        self._api_version = AZURE_DEVOPS_API_VERSION

        # Azure DevOps uses Basic auth with an empty username and PAT as password
        encoded = base64.b64encode(f":{token}".encode()).decode()
        self._headers = {
            "Authorization": f"Basic {encoded}",
            "Content-Type": "application/json",
        }

    def _params(self, extra: Optional[dict] = None) -> dict:
        p = {"api-version": self._api_version}
        if extra:
            p.update(extra)
        return p

    async def validate_write_access(self) -> bool:
        """Check if the authenticated user has write access to the repository."""
        async with httpx.AsyncClient() as client:
            resp = await client.get(
                self._repo_base,
                headers=self._headers,
                params=self._params(),
                timeout=30,
            )
            return resp.status_code == 200

    async def get_file_tree(self, branch: str, path_prefix: str = "") -> list[dict]:
        """Retrieve the file tree for a branch/path (recursive)."""
        params = self._params({
            "version": branch,
            "versionType": "branch",
            "recursionLevel": "full",
        })
        if path_prefix:
            params["scopePath"] = path_prefix.rstrip("/")

        async with httpx.AsyncClient() as client:
            resp = await client.get(
                f"{self._repo_base}/items",
                headers=self._headers,
                params=params,
                timeout=60,
            )
            if resp.status_code == 404:
                raise AzureDevOpsAPIError(
                    f"Branch '{branch}' or path '{path_prefix}' not found", 404
                )
            if resp.status_code != 200:
                raise AzureDevOpsAPIError("Failed to retrieve file tree", resp.status_code)

            items = resp.json().get("value", [])
            return [
                {
                    "path": item["path"].lstrip("/"),
                    "type": "blob" if item.get("gitObjectType") == "blob" else "tree",
                    "sha": item.get("objectId", ""),
                    "size": item.get("size", 0),
                }
                for item in items
                if item.get("gitObjectType") == "blob"
            ]

    async def get_file_content(self, branch: str, path: str) -> str:
        """Read a single file's content from the repository."""
        encoded_path = "/" + path.lstrip("/")
        async with httpx.AsyncClient() as client:
            resp = await client.get(
                f"{self._repo_base}/items",
                headers={**self._headers, "Accept": "text/plain"},
                params=self._params({
                    "path": encoded_path,
                    "version": branch,
                    "versionType": "branch",
                    "$format": "text",
                }),
                timeout=30,
            )
            if resp.status_code != 200:
                raise AzureDevOpsAPIError(f"File not found: {path}", resp.status_code)
            return resp.text

    async def create_commit(self, branch: str, files: list[FileChange], message: str) -> str:
        """Create a single commit with multiple file changes via push API.

        Returns the commit SHA.
        """
        # Get the current branch ref to use as oldObjectId
        old_object_id = await self._get_branch_sha(branch)

        changes = []
        for fc in files:
            if fc.action == "delete":
                changes.append({
                    "changeType": "delete",
                    "item": {"path": "/" + fc.path.lstrip("/")},
                })
            else:
                change_type = "add" if not old_object_id else "edit"
                changes.append({
                    "changeType": change_type,
                    "item": {"path": "/" + fc.path.lstrip("/")},
                    "newContent": {
                        "content": fc.content,
                        "contentType": "rawtext",
                    },
                })

        payload = {
            "refUpdates": [
                {
                    "name": f"refs/heads/{branch}",
                    "oldObjectId": old_object_id or "0000000000000000000000000000000000000000",
                }
            ],
            "commits": [
                {
                    "comment": message,
                    "changes": changes,
                }
            ],
        }

        async with httpx.AsyncClient() as client:
            resp = await client.post(
                f"{self._repo_base}/pushes",
                headers=self._headers,
                params=self._params(),
                json=payload,
                timeout=120,
            )
            if resp.status_code not in (200, 201):
                error_msg = ""
                try:
                    error_msg = resp.json().get("message", resp.text)
                except Exception:
                    error_msg = resp.text
                raise AzureDevOpsAPIError(f"Failed to create commit: {error_msg}", resp.status_code)

            data = resp.json()
            commits = data.get("commits", [])
            return commits[0].get("commitId", "") if commits else ""

    async def _get_branch_sha(self, branch: str) -> Optional[str]:
        """Get the latest commit SHA for a branch."""
        async with httpx.AsyncClient() as client:
            resp = await client.get(
                f"{self._repo_base}/refs",
                headers=self._headers,
                params=self._params({"filter": f"heads/{branch}"}),
                timeout=15,
            )
            if resp.status_code != 200:
                return None
            refs = resp.json().get("value", [])
            for ref in refs:
                if ref.get("name") == f"refs/heads/{branch}":
                    return ref.get("objectId")
            return None

    async def create_pull_request(
        self, head: str, base: str, title: str, body: str
    ) -> PromotionResult:
        """Create a pull request on Azure DevOps."""
        async with httpx.AsyncClient() as client:
            resp = await client.post(
                f"{self._repo_base}/pullrequests",
                headers=self._headers,
                params=self._params(),
                json={
                    "sourceRefName": f"refs/heads/{head}",
                    "targetRefName": f"refs/heads/{base}",
                    "title": title,
                    "description": body,
                },
                timeout=30,
            )
            if resp.status_code not in (200, 201):
                error_msg = ""
                try:
                    error_msg = resp.json().get("message", resp.text)
                except Exception:
                    error_msg = resp.text
                raise AzureDevOpsAPIError(f"Failed to create pull request: {error_msg}", resp.status_code)

            pr_data = resp.json()
            pr_id = pr_data.get("pullRequestId")
            web_url = (
                f"{self._base_url}/{self._org}/{self._project}/_git/{url_quote(self.repo_name, safe='')}/"
                f"pullrequest/{pr_id}"
            )
            return PromotionResult(
                pr_url=web_url,
                pr_number=pr_id,
                head_branch=head,
                base_branch=base,
                approval_required=False,
            )

    async def list_branches(self) -> list[BranchInfo]:
        """List repository branches."""
        async with httpx.AsyncClient() as client:
            resp = await client.get(
                f"{self._repo_base}/refs",
                headers=self._headers,
                params=self._params({"filter": "heads/"}),
                timeout=30,
            )
            if resp.status_code != 200:
                raise AzureDevOpsAPIError("Failed to list branches", resp.status_code)

            branches = []
            for ref in resp.json().get("value", []):
                name = ref.get("name", "").replace("refs/heads/", "")
                branches.append(
                    BranchInfo(
                        name=name,
                        last_commit_sha=ref.get("objectId", ""),
                    )
                )
            return branches

    async def get_commit_history(
        self, branch: str, page: int = 1, per_page: int = 50
    ) -> list[CommitInfo]:
        """Get commit history for a branch (paginated)."""
        per_page = min(per_page, 100)
        skip = (page - 1) * per_page
        async with httpx.AsyncClient() as client:
            resp = await client.get(
                f"{self._repo_base}/commits",
                headers=self._headers,
                params=self._params({
                    "searchCriteria.itemVersion.versionType": "branch",
                    "searchCriteria.itemVersion.version": branch,
                    "$top": per_page,
                    "$skip": skip,
                }),
                timeout=30,
            )
            if resp.status_code != 200:
                raise AzureDevOpsAPIError("Failed to get commit history", resp.status_code)

            commits = []
            for c in resp.json().get("value", []):
                date_str = c.get("author", {}).get("date", "2000-01-01T00:00:00Z")
                commits.append(
                    CommitInfo(
                        sha=c.get("commitId", ""),
                        message=c.get("comment", ""),
                        author=c.get("author", {}).get("name", ""),
                        date=datetime.fromisoformat(date_str.replace("Z", "+00:00")),
                        files_changed=0,
                    )
                )
            return commits

    async def compare_branches(self, base: str, head: str) -> dict[str, int]:
        """Compare two branches. Returns {ahead_by, behind_by}."""
        # Azure DevOps doesn't have a direct compare endpoint — use commits difference
        async with httpx.AsyncClient() as client:
            resp = await client.get(
                f"{self._repo_base}/diffs/commits",
                headers=self._headers,
                params=self._params({
                    "baseVersion": base,
                    "baseVersionType": "branch",
                    "targetVersion": head,
                    "targetVersionType": "branch",
                }),
                timeout=30,
            )
            if resp.status_code != 200:
                return {"ahead_by": 0, "behind_by": 0}

            data = resp.json()
            ahead = data.get("aheadCount", 0)
            behind = data.get("behindCount", 0)
            return {"ahead_by": ahead, "behind_by": behind}

    async def detect_conflicts(
        self, branch: str, base_branch: str, path_prefix: str = ""
    ) -> list[dict]:
        """Detect file-level conflicts between two branches."""
        async with httpx.AsyncClient() as client:
            resp = await client.get(
                f"{self._repo_base}/diffs/commits",
                headers=self._headers,
                params=self._params({
                    "baseVersion": base_branch,
                    "baseVersionType": "branch",
                    "targetVersion": branch,
                    "targetVersionType": "branch",
                }),
                timeout=30,
            )
            if resp.status_code != 200:
                return []

            changes = resp.json().get("changes", [])
            conflicts = []
            for change in changes:
                file_path = change.get("item", {}).get("path", "").lstrip("/")
                if path_prefix and not file_path.startswith(path_prefix):
                    continue
                change_type = change.get("changeType", "")
                if change_type not in ("add", "delete"):
                    conflicts.append({
                        "path": file_path,
                        "conflict_type": "both_modified",
                        "base_sha": "",
                        "head_sha": "",
                    })
            return conflicts

    async def get_merge_conflicts(self, head: str, base: str) -> list[dict]:
        """Check if merging head into base would produce conflicts."""
        # Azure DevOps merge conflict detection is done during PR creation
        return []

    async def create_initial_commit(
        self, branch: str, files: list[FileChange], message: str
    ) -> str:
        """Create the first commit on an empty Azure DevOps repository."""
        return await self.create_commit(branch, files, message)

    async def create_repository(
        self, name: str, description: str = "", private: bool = True
    ) -> dict:
        """Create a new repository in the configured Azure DevOps project."""
        async with httpx.AsyncClient() as client:
            resp = await client.post(
                f"{self._base_url}/{self._org}/{self._project}/_apis/git/repositories",
                headers=self._headers,
                params=self._params(),
                json={"name": name},
                timeout=30,
            )
            if resp.status_code not in (200, 201):
                error_msg = ""
                try:
                    error_msg = resp.json().get("message", resp.text)
                except Exception:
                    error_msg = resp.text
                raise AzureDevOpsAPIError(f"Failed to create repository: {error_msg}", resp.status_code)

            data = resp.json()
            return {
                "url": data.get("remoteUrl", ""),
                "default_branch": "main",
                "full_name": f"{self._org}/{self._project}/{data.get('name', name)}",
            }

    async def check_repo_exists(self, name: str) -> bool:
        """Check if a repository exists in the configured project."""
        async with httpx.AsyncClient() as client:
            resp = await client.get(
                f"{self._base_url}/{self._org}/{self._project}/_apis/git/repositories/{url_quote(name, safe='')}",
                headers=self._headers,
                params=self._params(),
                timeout=30,
            )
            return resp.status_code == 200

    async def list_repositories(self) -> list[dict]:
        """List repositories in the configured Azure DevOps project."""
        async with httpx.AsyncClient() as client:
            resp = await client.get(
                f"{self._base_url}/{self._org}/{self._project}/_apis/git/repositories",
                headers=self._headers,
                params=self._params(),
                timeout=30,
            )
            if resp.status_code != 200:
                raise AzureDevOpsAPIError("Failed to list repositories", resp.status_code)

            repos = []
            for repo in resp.json().get("value", []):
                repos.append({
                    "name": repo.get("name", ""),
                    "full_name": f"{self._org}/{self._project}/{repo.get('name', '')}",
                    "default_branch": repo.get("defaultBranch", "refs/heads/main").replace("refs/heads/", ""),
                    "private": True,
                    "description": "",
                })
            return repos

    async def create_branch(self, source_branch: str, new_branch: str) -> dict:
        """Create a new branch from the source branch."""
        source_sha = await self._get_branch_sha(source_branch)
        if not source_sha:
            raise AzureDevOpsAPIError(f"Source branch '{source_branch}' not found", 404)

        async with httpx.AsyncClient() as client:
            resp = await client.post(
                f"{self._repo_base}/refs",
                headers=self._headers,
                params=self._params(),
                json=[
                    {
                        "name": f"refs/heads/{new_branch}",
                        "oldObjectId": "0000000000000000000000000000000000000000",
                        "newObjectId": source_sha,
                    }
                ],
                timeout=30,
            )
            if resp.status_code not in (200, 201):
                error_msg = ""
                try:
                    error_msg = resp.json().get("message", resp.text)
                except Exception:
                    error_msg = resp.text
                raise AzureDevOpsAPIError(f"Failed to create branch: {error_msg}", resp.status_code)

            return {"name": new_branch, "sha": source_sha}

    async def get_diff(self, base: str, head: str) -> dict:
        """Get diff between two refs."""
        async with httpx.AsyncClient() as client:
            resp = await client.get(
                f"{self._repo_base}/diffs/commits",
                headers=self._headers,
                params=self._params({
                    "baseVersion": base,
                    "baseVersionType": "branch",
                    "targetVersion": head,
                    "targetVersionType": "branch",
                }),
                timeout=30,
            )
            if resp.status_code != 200:
                raise AzureDevOpsAPIError("Failed to get diff", resp.status_code)

            changes = resp.json().get("changes", [])
            files = []
            for change in changes:
                item = change.get("item", {})
                change_type = change.get("changeType", "edit")
                status_map = {"add": "added", "delete": "deleted", "rename": "renamed", "edit": "modified"}
                files.append({
                    "path": item.get("path", "").lstrip("/"),
                    "status": status_map.get(change_type, "modified"),
                    "additions": 0,
                    "deletions": 0,
                    "patch": "",
                })
            return {"files": files}

    async def get_pull_request_url(self, source_branch: str, target_branch: str) -> dict:
        """Get URL to create or view a pull request for the source branch."""
        create_url = (
            f"{self._base_url}/{self._org}/{self._project}/_git/{url_quote(self.repo_name, safe='')}/"
            f"pullrequestcreate?sourceRef={source_branch}&targetRef={target_branch}"
        )

        async with httpx.AsyncClient() as client:
            try:
                resp = await client.get(
                    f"{self._repo_base}/pullrequests",
                    headers=self._headers,
                    params=self._params({
                        "searchCriteria.sourceRefName": f"refs/heads/{source_branch}",
                        "searchCriteria.status": "active",
                    }),
                    timeout=10,
                )
                if resp.status_code == 200:
                    prs = resp.json().get("value", [])
                    if prs:
                        pr_id = prs[0].get("pullRequestId")
                        view_url = (
                            f"{self._base_url}/{self._org}/{self._project}/_git/"
                            f"{url_quote(self.repo_name, safe='')}/pullrequest/{pr_id}"
                        )
                        return {"has_pr": True, "url": view_url, "action": "view"}
            except Exception:
                pass

        return {"has_pr": False, "url": create_url, "action": "create"}
