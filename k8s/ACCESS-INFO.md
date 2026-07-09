# DataAgentX -- Environment Access Info

## DEV Environment

### URLs

| Service          | URL                                    |
|------------------|----------------------------------------|
| Frontend App     | https://dev.dataagentx.ai              |
| Backend API      | https://api-dev.dataagentx.ai          |
| API Docs         | https://api-dev.dataagentx.ai/api/docs/|
| API Health Check | https://api-dev.dataagentx.ai/health/live |
| Keycloak Admin   | https://auth-dev.dataagentx.ai/admin/  |

### Keycloak Server Admin (master realm)

| Field    | Value                          |
|----------|--------------------------------|
| Username | admin-dev                      |
| Password | *(set in env/dev.env)*         |
| Console  | https://auth-dev.dataagentx.ai/admin/ |

### Application Users (dataagentx realm)

| Role       | Username   | Email                      | Password     |
|------------|------------|----------------------------|--------------|
| Superadmin | admin-dev  | admin-dev@dataagentx.ai    | *(set in env/dev.env as KC_ADMIN_USER_PASSWORD)* |
| Editor     | editor     | editor@dataagentx.io       | editor       |
| Viewer     | viewer     | viewer@dataagentx.io       | viewer       |

### Login

Go to https://dev.dataagentx.ai -- it will redirect to Keycloak login.
Use any of the above application users to sign in.

---

## STAGE Environment

### URLs

| Service          | URL                                      |
|------------------|------------------------------------------|
| Frontend App     | https://stage.dataagentx.ai              |
| Backend API      | https://api-stage.dataagentx.ai          |
| API Docs         | https://api-stage.dataagentx.ai/api/docs/|
| API Health Check | https://api-stage.dataagentx.ai/health/live |
| Keycloak Admin   | https://auth-stage.dataagentx.ai/admin/  |

### Keycloak Server Admin (master realm)

| Field    | Value                            |
|----------|----------------------------------|
| Username | admin-stage                      |
| Password | *(set in env/stage.env)*         |
| Console  | https://auth-stage.dataagentx.ai/admin/ |

### Application Users (dataagentx realm)

| Role       | Username    | Email                       | Password     |
|------------|-------------|-----------------------------|--------------|
| Superadmin | admin-stage | admin-stage@dataagentx.ai   | *(set in env/stage.env as KC_ADMIN_USER_PASSWORD)* |
| Editor     | editor      | editor@dataagentx.io        | editor       |
| Viewer     | viewer      | viewer@dataagentx.io        | viewer       |

### Login

Go to https://stage.dataagentx.ai -- it will redirect to Keycloak login.
Use any of the above application users to sign in.

---

## PROD Environment

### URLs

| Service          | URL                                    |
|------------------|----------------------------------------|
| Frontend App     | https://dataagentx.ai                  |
| Backend API      | https://api.dataagentx.ai              |
| API Docs         | https://api.dataagentx.ai/api/docs/    |
| API Health Check | https://api.dataagentx.ai/health/live  |
| Keycloak Admin   | https://auth.dataagentx.ai/admin/      |

### Keycloak Server Admin (master realm)

| Field    | Value                          |
|----------|--------------------------------|
| Username | admin-prod                     |
| Password | *(set in env/prod.env)*        |
| Console  | https://auth.dataagentx.ai/admin/ |

### Application Users (dataagentx realm)

| Role       | Username   | Email                      | Password     |
|------------|------------|----------------------------|--------------|
| Superadmin | admin-prod | admin-prod@dataagentx.ai   | *(set in env/prod.env as KC_ADMIN_USER_PASSWORD)* |
| Editor     | editor     | editor@dataagentx.io       | editor       |
| Viewer     | viewer     | viewer@dataagentx.io       | viewer       |

### Login

Go to https://dataagentx.ai -- it will redirect to Keycloak login.
Use any of the above application users to sign in.

---

## Notes

- Editor and Viewer users have the same username/password across all environments (seeded from the Keycloak realm template).
- Superadmin passwords are environment-specific -- set via `KC_ADMIN_USER_PASSWORD` in each env file.
- Keycloak Server Admin (master realm) is separate from the Application Superadmin (dataagentx realm). The server admin manages Keycloak itself; the app admin uses the application.
- Change default passwords (especially editor/viewer) before sharing production access with real users.
