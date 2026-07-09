/**
 * Auth types for Keycloak OIDC integration.
 *
 * UserContext is extracted from the Keycloak JWT claims.
 * Permissions follow the format "{resource}:{action}" and are read
 * directly from `resource_access.{clientId}.roles` in the access token.
 */

export interface UserContext {
  userId: string;
  email: string;
  name: string;
  roles: string[]; // from realm_access.roles
  permissions: string[]; // from resource_access.{clientId}.roles — e.g., ["data.sources:view", "data.*:edit"]
  workspaceId: string;
}

export interface AuthState {
  user: UserContext | null;
  isAuthenticated: boolean;
  isLoading: boolean;
}

export type Action =
  | "view"
  | "create"
  | "edit"
  | "delete"
  | "execute"
  | "export";

/** Resource identifier in "{section}.{page}" format, e.g. "data.sources", "admin.users" */
export type Resource = string;
