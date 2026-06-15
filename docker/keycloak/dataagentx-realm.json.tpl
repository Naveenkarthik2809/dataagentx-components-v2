{
  "realm": "${KC_REALM_NAME}",
  "enabled": true,
  "registrationAllowed": true,
  "resetPasswordAllowed": true,
  "loginWithEmailAllowed": true,
  "duplicateEmailsAllowed": false,
  "sslRequired": "none",
  "loginTheme": "dataagentx",
  "smtpServer": {
    "host": "${KC_SMTP_HOST}",
    "port": "${KC_SMTP_PORT}",
    "from": "${KC_SMTP_FROM}",
    "fromDisplayName": "${KC_SMTP_FROM_DISPLAY_NAME}",
    "user": "${KC_SMTP_USER}",
    "password": "${KC_SMTP_PASSWORD}",
    "auth": "${KC_SMTP_AUTH}",
    "starttls": "${KC_SMTP_STARTTLS}",
    "ssl": "${KC_SMTP_SSL}"
  },
  "defaultGroups": ["/Superadmins"],
  "roles": {
    "realm": [
      { "name": "admin", "description": "Superadmin realm role" },
      { "name": "editor", "description": "Editor realm role" },
      { "name": "viewer", "description": "Read-only realm role" }
    ],
    "client": {
      "${KC_FRONTEND_CLIENT_ID}": [
        { "name": "*:*", "description": "Superadmin — full access to everything" },
        { "name": "overview.*:view", "description": "View all Overview pages" },
        { "name": "overview.*:edit", "description": "Edit Overview pages" },
        { "name": "data.*:view", "description": "View all Data pages" },
        { "name": "data.*:create", "description": "Create data resources" },
        { "name": "data.*:edit", "description": "Edit data resources" },
        { "name": "data.*:delete", "description": "Delete data resources" },
        { "name": "data.*:export", "description": "Export data" },
        { "name": "data.*:execute", "description": "Execute data operations (sync)" },
        { "name": "models.*:view", "description": "View all Models pages" },
        { "name": "models.*:create", "description": "Create model resources" },
        { "name": "models.*:edit", "description": "Edit model resources" },
        { "name": "pipelines.*:view", "description": "View all Pipelines pages" },
        { "name": "pipelines.*:create", "description": "Create pipelines" },
        { "name": "pipelines.*:edit", "description": "Edit pipelines" },
        { "name": "pipelines.*:execute", "description": "Execute pipelines" },
        { "name": "agents.*:view", "description": "View all Agents pages" },
        { "name": "agents.*:create", "description": "Create agents" },
        { "name": "agents.*:edit", "description": "Edit agents" },
        { "name": "ai-models.*:view", "description": "View all AI Models pages" },
        { "name": "ai-models.*:create", "description": "Register AI models" },
        { "name": "reports.*:view", "description": "View all Reports pages" },
        { "name": "reports.*:create", "description": "Create reports" },
        { "name": "reports.*:edit", "description": "Edit reports" },
        { "name": "reports.*:export", "description": "Export reports" },
        { "name": "rules.*:view", "description": "View all Rules pages" },
        { "name": "rules.*:create", "description": "Create rules" },
        { "name": "rules.*:edit", "description": "Edit rules" },
        { "name": "operations.*:view", "description": "View all Operations pages" },
        { "name": "admin.*:view", "description": "View all Admin pages" },
        { "name": "admin.*:edit", "description": "Edit admin settings" },
        { "name": "admin.*:delete", "description": "Delete admin resources" }
      ],
      "${KC_BACKEND_CLIENT_ID}": [
        { "name": "*:*", "description": "Superadmin — full backend access" },
        { "name": "data.sources:read", "description": "Read data sources" },
        { "name": "data.sources:write", "description": "Write data sources" },
        { "name": "data.sources:delete", "description": "Delete data sources" },
        { "name": "data.destinations:read", "description": "Read destinations" },
        { "name": "data.destinations:write", "description": "Write destinations" },
        { "name": "data.connectors:read", "description": "Read connectors" },
        { "name": "data.objects:read", "description": "Read data objects" },
        { "name": "data.objects:write", "description": "Write data objects" },
        { "name": "data.sync:execute", "description": "Execute sync jobs" },
        { "name": "data.export:execute", "description": "Execute exports" },
        { "name": "models.schemas:read", "description": "Read schemas" },
        { "name": "models.schemas:write", "description": "Write schemas" },
        { "name": "models.contracts:read", "description": "Read contracts" },
        { "name": "models.contracts:write", "description": "Write contracts" },
        { "name": "models.relationships:read", "description": "Read relationships" },
        { "name": "models.relationships:write", "description": "Write relationships" },
        { "name": "pipelines:read", "description": "Read pipelines" },
        { "name": "pipelines:write", "description": "Write pipelines" },
        { "name": "pipelines:execute", "description": "Execute pipelines" },
        { "name": "pipelines:delete", "description": "Delete pipelines" },
        { "name": "pipelines.runs:read", "description": "Read pipeline runs" },
        { "name": "agents:read", "description": "Read agents" },
        { "name": "agents:write", "description": "Write agents" },
        { "name": "agents:execute", "description": "Execute agents" },
        { "name": "agents:delete", "description": "Delete agents" },
        { "name": "agents.prompts:read", "description": "Read prompts" },
        { "name": "agents.prompts:write", "description": "Write prompts" },
        { "name": "agents.tools:read", "description": "Read agent tools" },
        { "name": "agents.tools:write", "description": "Write agent tools" },
        { "name": "ai-models:read", "description": "Read AI models" },
        { "name": "ai-models:write", "description": "Register AI models" },
        { "name": "ai-models:delete", "description": "Delete AI models" },
        { "name": "reports:read", "description": "Read reports" },
        { "name": "reports:write", "description": "Write reports" },
        { "name": "reports:delete", "description": "Delete reports" },
        { "name": "reports.dashboards:read", "description": "Read dashboards" },
        { "name": "reports.dashboards:write", "description": "Write dashboards" },
        { "name": "rules:read", "description": "Read rules" },
        { "name": "rules:write", "description": "Write rules" },
        { "name": "rules:delete", "description": "Delete rules" },
        { "name": "rules.policies:read", "description": "Read policies" },
        { "name": "rules.policies:write", "description": "Write policies" },
        { "name": "operations.alerts:read", "description": "Read alerts" },
        { "name": "operations.alerts:write", "description": "Manage alerts" },
        { "name": "operations.metrics:read", "description": "Read metrics" },
        { "name": "operations.health:read", "description": "Read health status" },
        { "name": "admin.users:read", "description": "Read users" },
        { "name": "admin.users:write", "description": "Manage users" },
        { "name": "admin.users:delete", "description": "Delete users" },
        { "name": "admin.workspaces:read", "description": "Read workspaces" },
        { "name": "admin.workspaces:write", "description": "Manage workspaces" },
        { "name": "admin.audit:read", "description": "Read audit logs" },
        { "name": "admin.billing:read", "description": "Read billing" }
      ]
    }
  },
  "groups": [
    {
      "name": "Superadmins",
      "realmRoles": ["admin"],
      "clientRoles": {
        "${KC_FRONTEND_CLIENT_ID}": ["*:*"],
        "${KC_BACKEND_CLIENT_ID}": ["*:*"]
      }
    },
    {
      "name": "Editors",
      "realmRoles": ["editor"],
      "clientRoles": {
        "${KC_FRONTEND_CLIENT_ID}": [
          "overview.*:view", "overview.*:edit",
          "data.*:view", "data.*:create", "data.*:edit", "data.*:export", "data.*:execute",
          "models.*:view", "models.*:create", "models.*:edit",
          "pipelines.*:view", "pipelines.*:create", "pipelines.*:edit", "pipelines.*:execute",
          "agents.*:view", "agents.*:create", "agents.*:edit",
          "ai-models.*:view",
          "reports.*:view", "reports.*:create", "reports.*:edit", "reports.*:export",
          "rules.*:view", "rules.*:create", "rules.*:edit",
          "operations.*:view"
        ],
        "${KC_BACKEND_CLIENT_ID}": [
          "data.sources:read", "data.sources:write",
          "data.destinations:read", "data.destinations:write",
          "data.connectors:read",
          "data.objects:read", "data.objects:write",
          "data.sync:execute", "data.export:execute",
          "models.schemas:read", "models.schemas:write",
          "models.contracts:read", "models.contracts:write",
          "models.relationships:read", "models.relationships:write",
          "pipelines:read", "pipelines:write", "pipelines:execute",
          "pipelines.runs:read",
          "agents:read", "agents:write", "agents:execute",
          "agents.prompts:read", "agents.prompts:write",
          "agents.tools:read",
          "ai-models:read",
          "reports:read", "reports:write",
          "reports.dashboards:read", "reports.dashboards:write",
          "rules:read", "rules:write",
          "rules.policies:read",
          "operations.alerts:read", "operations.metrics:read", "operations.health:read"
        ]
      }
    },
    {
      "name": "Viewers",
      "realmRoles": ["viewer"],
      "clientRoles": {
        "${KC_FRONTEND_CLIENT_ID}": [
          "overview.*:view",
          "data.*:view",
          "models.*:view",
          "pipelines.*:view",
          "agents.*:view",
          "ai-models.*:view",
          "reports.*:view", "reports.*:export",
          "rules.*:view",
          "operations.*:view"
        ],
        "${KC_BACKEND_CLIENT_ID}": [
          "data.sources:read", "data.destinations:read", "data.connectors:read",
          "data.objects:read",
          "models.schemas:read", "models.contracts:read", "models.relationships:read",
          "pipelines:read", "pipelines.runs:read",
          "agents:read", "agents.prompts:read", "agents.tools:read",
          "ai-models:read",
          "reports:read", "reports.dashboards:read",
          "rules:read", "rules.policies:read",
          "operations.alerts:read", "operations.metrics:read", "operations.health:read",
          "admin.audit:read"
        ]
      }
    }
  ],
  "clients": [
    {
      "clientId": "${KC_FRONTEND_CLIENT_ID}",
      "name": "DataAgentX Frontend",
      "enabled": true,
      "publicClient": true,
      "directAccessGrantsEnabled": true,
      "standardFlowEnabled": true,
      "rootUrl": "${KC_FRONTEND_URL}",
      "baseUrl": "${KC_FRONTEND_URL}",
      "redirectUris": [
        "${KC_FRONTEND_URL}/*"
      ],
      "webOrigins": [
        "${KC_FRONTEND_URL}"
      ],
      "protocol": "openid-connect",
      "defaultClientScopes": ["web-origins", "acr", "profile", "roles", "email"],
      "protocolMappers": [
        {
          "name": "client-roles-mapper",
          "protocol": "openid-connect",
          "protocolMapper": "oidc-usermodel-client-role-mapper",
          "consentRequired": false,
          "config": {
            "multivalued": "true",
            "userinfo.token.claim": "true",
            "id.token.claim": "true",
            "access.token.claim": "true",
            "claim.name": "resource_access.${KC_FRONTEND_CLIENT_ID}.roles",
            "jsonType.label": "String",
            "usermodel.clientRoleMapping.clientId": "${KC_FRONTEND_CLIENT_ID}"
          }
        }
      ]
    },
    {
      "clientId": "${KC_BACKEND_CLIENT_ID}",
      "name": "DataAgentX Backend",
      "enabled": true,
      "publicClient": false,
      "serviceAccountsEnabled": true,
      "authorizationServicesEnabled": false,
      "standardFlowEnabled": true,
      "directAccessGrantsEnabled": true,
      "secret": "${KC_BACKEND_CLIENT_SECRET}",
      "rootUrl": "${KC_BACKEND_URL}",
      "baseUrl": "${KC_BACKEND_URL}",
      "redirectUris": [
        "${KC_BACKEND_URL}/*",
        "${KC_BACKEND_INTERNAL_URL}/*"
      ],
      "webOrigins": [
        "${KC_BACKEND_URL}",
        "${KC_FRONTEND_URL}",
        "${KC_BACKEND_INTERNAL_URL}"
      ],
      "protocol": "openid-connect",
      "defaultClientScopes": ["web-origins", "acr", "profile", "roles", "email"],
      "protocolMappers": [
        {
          "name": "backend-client-roles-mapper",
          "protocol": "openid-connect",
          "protocolMapper": "oidc-usermodel-client-role-mapper",
          "consentRequired": false,
          "config": {
            "multivalued": "true",
            "userinfo.token.claim": "true",
            "id.token.claim": "true",
            "access.token.claim": "true",
            "claim.name": "resource_access.${KC_BACKEND_CLIENT_ID}.roles",
            "jsonType.label": "String",
            "usermodel.clientRoleMapping.clientId": "${KC_BACKEND_CLIENT_ID}"
          }
        }
      ]
    }
  ],
  "users": [
    {
      "username": "${KC_ADMIN_USER}",
      "email": "${KC_ADMIN_EMAIL}",
      "firstName": "Alex",
      "lastName": "Admin",
      "enabled": true,
      "emailVerified": true,
      "credentials": [
        {
          "type": "password",
          "value": "${KC_ADMIN_USER_PASSWORD}",
          "temporary": false
        }
      ],
      "realmRoles": ["admin"],
      "clientRoles": {
        "${KC_FRONTEND_CLIENT_ID}": ["*:*"],
        "${KC_BACKEND_CLIENT_ID}": ["*:*"]
      },
      "groups": ["Superadmins"]
    },
    {
      "username": "editor",
      "email": "editor@dataagentx.io",
      "firstName": "Emma",
      "lastName": "Editor",
      "enabled": true,
      "emailVerified": true,
      "credentials": [
        {
          "type": "password",
          "value": "editor",
          "temporary": false
        }
      ],
      "realmRoles": ["editor"],
      "groups": ["Editors"]
    },
    {
      "username": "viewer",
      "email": "viewer@dataagentx.io",
      "firstName": "Vince",
      "lastName": "Viewer",
      "enabled": true,
      "emailVerified": true,
      "credentials": [
        {
          "type": "password",
          "value": "viewer",
          "temporary": false
        }
      ],
      "realmRoles": ["viewer"],
      "groups": ["Viewers"]
    }
  ]
}
