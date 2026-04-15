/**
 * Mock Keycloak JWT payloads for POC testing.
 *
 * These simulate what Keycloak would return for different user types.
 * In production, these come from Keycloak — NOT from frontend code.
 * Switch the active profile to test RBAC behavior with different permission sets.
 */

export interface MockJwtProfile {
  sub: string;
  email: string;
  name: string;
  preferred_username: string;
  workspace_id: string;
  realm_access: { roles: string[] };
  resource_access: Record<string, { roles: string[] }>;
}

const CLIENT_ID = "dataagentx-frontend";

export const mockProfiles: Record<string, MockJwtProfile> = {
  superadmin: {
    sub: "sa-001-uuid-0000-000000000001",
    email: "admin@dataagentx.io",
    name: "Alex Admin",
    preferred_username: "alex.admin",
    workspace_id: "ws-001-uuid-0000-000000000001",
    realm_access: { roles: ["admin", "default-roles-dataagentx"] },
    resource_access: {
      [CLIENT_ID]: {
        roles: ["*:*"],
      },
    },
  },

  editor: {
    sub: "ed-002-uuid-0000-000000000002",
    email: "editor@dataagentx.io",
    name: "Emma Editor",
    preferred_username: "emma.editor",
    workspace_id: "ws-001-uuid-0000-000000000001",
    realm_access: { roles: ["editor", "default-roles-dataagentx"] },
    resource_access: {
      [CLIENT_ID]: {
        roles: [
          "overview.*:view",
          "overview.*:edit",
          "data.*:view",
          "data.*:create",
          "data.*:edit",
          "data.*:export",
          "models.*:view",
          "models.*:create",
          "models.*:edit",
          "pipelines.*:view",
          "pipelines.*:create",
          "pipelines.*:edit",
          "pipelines.*:execute",
          "agents.*:view",
          "agents.*:create",
          "agents.*:edit",
          "ai-models.*:view",
          "reports.*:view",
          "reports.*:create",
          "reports.*:edit",
          "reports.*:export",
          "rules.*:view",
          "rules.*:create",
          "rules.*:edit",
          "operations.*:view",
        ],
      },
    },
  },

  viewer: {
    sub: "vw-003-uuid-0000-000000000003",
    email: "viewer@dataagentx.io",
    name: "Vince Viewer",
    preferred_username: "vince.viewer",
    workspace_id: "ws-001-uuid-0000-000000000001",
    realm_access: { roles: ["viewer", "default-roles-dataagentx"] },
    resource_access: {
      [CLIENT_ID]: {
        roles: [
          "overview.*:view",
          "data.*:view",
          "models.*:view",
          "pipelines.*:view",
          "agents.*:view",
          "ai-models.*:view",
          "reports.*:view",
          "reports.*:export",
          "rules.*:view",
          "operations.*:view",
        ],
      },
    },
  },
};

/** The currently active mock profile — change this to test different RBAC scenarios */
export const activeMockProfile = mockProfiles.superadmin;
