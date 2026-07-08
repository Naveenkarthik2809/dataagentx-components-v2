# Requirements Document

## Introduction

This feature implements workspace member management, enabling workspace owners to add existing platform users to their workspaces with role-based access via a dedicated members management page. It also modifies pipeline project visibility so workspace owners see all projects in their workspace (by workspace_id), while non-owner members see only projects they have resource_permission records for within that workspace. When a user is added as a member to another user's workspace, that workspace appears in their workspace switcher. Additionally, it adds access control validation during repository import operations.

## Glossary

- **System**: The DataAgentX platform backend (FastAPI) and frontend (Next.js) application
- **Workspace_Owner**: The user whose `user_id` matches the `owner_id` field on the Workspace record
- **Workspace_Member**: A user linked to a workspace via the `workspace_members` table with an assigned role
- **Members_API**: The backend REST API endpoints responsible for workspace member CRUD operations
- **Workspaces_API**: The backend REST API endpoint (`GET /workspaces/me`) responsible for returning workspaces accessible to a user
- **Pipeline_Project_Service**: The backend service (`PipelineProjectService`) responsible for listing and retrieving pipeline projects
- **Import_Service**: The backend service handling repository import operations via the `/pipeline-git/import-repo` endpoint
- **Members_Page**: The dedicated frontend page/section for managing workspace members, accessible below the workspace name area in the application layout
- **Workspace_Switcher**: The frontend dropdown component (`workspace-switcher.tsx`) that lists workspaces a user can switch between
- **Resource_Permission**: A record in the `resource_permissions` table granting a user a role on a specific resource (pipeline_project or pipeline) within a workspace
- **Role**: A string value assigned to a workspace member, one of: admin, editor, or viewer

## Requirements

### Requirement 1: List Workspace Members

**User Story:** As a workspace owner, I want to see all members of my workspace, so that I can manage who has access.

#### Acceptance Criteria

1. WHEN a GET request is made to the members endpoint with a valid workspace context, THE Members_API SHALL return a list of all workspace members including each member's user ID, email, name, and role.
2. THE Members_API SHALL scope the members list to the workspace identified by the X-Workspace-Id header.
3. IF the requesting user is not authenticated, THEN THE Members_API SHALL return a 401 unauthorized response.

### Requirement 2: Add Workspace Member

**User Story:** As a workspace owner, I want to add existing platform users to my workspace by email, so that they can collaborate on projects.

#### Acceptance Criteria

1. WHEN a POST request is made to the members endpoint with a valid email address, THE Members_API SHALL look up the user in the users table by email.
2. IF the provided email does not match any existing user in the users table, THEN THE Members_API SHALL return a 404 error response with a message indicating the user was not found.
3. WHEN a valid user is found by email, THE Members_API SHALL create a workspace_members record linking that user to the current workspace with the role set to "editor".
4. IF the user is already a member of the workspace, THEN THE Members_API SHALL return a 409 conflict response indicating the user is already a member.
5. THE Members_API SHALL restrict add-member operations to the Workspace_Owner of the current workspace.
6. IF a non-owner user attempts to add a member, THEN THE Members_API SHALL return a 403 forbidden response.

### Requirement 3: Remove Workspace Member

**User Story:** As a workspace owner, I want to remove members from my workspace, so that I can revoke access when needed.

#### Acceptance Criteria

1. WHEN a DELETE request is made to the members endpoint with a valid member ID, THE Members_API SHALL remove the workspace_members record for that user and workspace.
2. THE Members_API SHALL restrict remove-member operations to the Workspace_Owner of the current workspace.
3. IF a non-owner user attempts to remove a member, THEN THE Members_API SHALL return a 403 forbidden response.
4. IF the specified member ID does not exist in the workspace, THEN THE Members_API SHALL return a 404 error response.
5. THE Members_API SHALL prevent the Workspace_Owner from removing themselves from the workspace.

### Requirement 4: Dedicated Members Management Page

**User Story:** As a workspace owner, I want a dedicated members management section below the workspace name area, so that I can view, add, and remove members without cluttering the workspace switcher dropdown.

#### Acceptance Criteria

1. THE Members_Page SHALL be rendered as a dedicated section accessible from below the workspace name area in the application layout.
2. THE Members_Page SHALL NOT be displayed within the Workspace_Switcher dropdown.
3. WHEN the Members_Page is loaded, THE Members_Page SHALL display a list of all workspace members showing each member's name and assigned role.
4. WHEN the Workspace_Owner accesses the Members_Page, THE Members_Page SHALL display an option to add a new member by email.
5. WHEN the Workspace_Owner accesses the Members_Page, THE Members_Page SHALL display a remove action next to each member entry.
6. THE Members_Page SHALL display a role selector showing admin, editor, and viewer options for visual reference, with editor as the selected default.
7. WHEN a non-owner Workspace_Member accesses the Members_Page, THE Members_Page SHALL display the member list in read-only mode without add or remove actions.

### Requirement 5: Workspace Switching for Added Members

**User Story:** As a user who has been added as a member to another user's workspace, I want that workspace to appear in my workspace switcher, so that I can switch to it and access shared resources.

#### Acceptance Criteria

1. WHEN the Workspaces_API receives a GET request to `/workspaces/me`, THE Workspaces_API SHALL return all workspaces where the requesting user is the owner OR a member via the workspace_members table.
2. WHEN a user is added as a Workspace_Member to a workspace, THE Workspace_Switcher SHALL include that workspace in the user's workspace list upon next fetch.
3. WHEN a user is removed as a Workspace_Member from a workspace, THE Workspace_Switcher SHALL exclude that workspace from the user's workspace list upon next fetch.
4. THE Workspaces_API SHALL return workspaces where the user is a member with the same response shape as owned workspaces.

### Requirement 6: Pipeline Project Visibility by Workspace and Permissions

**User Story:** As a workspace owner, I want to see all pipeline projects in my workspace, while non-owner members see only projects they have explicit permissions for, so that access control is enforced per workspace context.

#### Acceptance Criteria

1. WHEN the Pipeline_Project_Service list method is called for a user who is the Workspace_Owner, THE Pipeline_Project_Service SHALL return all pipeline projects where the project workspace_id matches the current workspace.
2. WHEN the Pipeline_Project_Service list method is called for a user who is a Workspace_Member but not the Workspace_Owner, THE Pipeline_Project_Service SHALL return only pipeline projects for which the user has an active Resource_Permission record with a matching workspace_id.
3. THE Pipeline_Project_Service SHALL determine ownership by comparing the requesting user's ID against the workspace's owner_id field.
4. WHEN a pipeline project is created, THE System SHALL create a Resource_Permission record with the creator's user_id, the current workspace_id, resource_type of "pipeline_project", the project's resource_id, and role of "owner".
5. WHEN a repository is imported, THE System SHALL create a Resource_Permission record with the importing user's user_id, the current workspace_id, resource_type of "pipeline_project", the project's resource_id, and role of "editor".

### Requirement 7: Import Repository Access Control

**User Story:** As a workspace member, I want to receive a clear message when I lack access to import a repository, so that I know to contact the workspace owner.

#### Acceptance Criteria

1. WHEN a non-owner user attempts to import a repository via the import-repo endpoint, THE Import_Service SHALL verify that the user is a member of the target workspace by checking the workspace_members table.
2. IF the requesting user is not found in the workspace_members table for the target workspace, THEN THE Import_Service SHALL return a 403 error response with the message "You don't have access, ask the owner to give access".
3. WHEN the Workspace_Owner attempts to import a repository, THE Import_Service SHALL allow the operation without workspace_members membership validation.

### Requirement 8: Default Role Configuration

**User Story:** As a developer, I want the default role for new workspace members to be "editor", so that the system reflects the intended phase-1 access model.

#### Acceptance Criteria

1. THE System SHALL set the default value of the role field in the workspace_members model to "editor".
2. WHEN a new workspace member is created without an explicit role specified, THE Members_API SHALL assign the "editor" role.
3. THE System SHALL accept "admin", "editor", and "viewer" as valid role values in the workspace_members table for future extensibility.
