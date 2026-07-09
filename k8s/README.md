# DataAgentX — Kubernetes Manifests

## Structure

```
k8s/
├── namespace.yaml              # 3 namespaces: dataagentx-dev, dataagentx-stage, dataagentx
├── secrets.yaml                # Default-value secret templates (or use --from-env-file)
├── ingress-dev.yaml            # Dev ingress with TLS (cert-manager)
├── ingress-stage.yaml          # Stage ingress with TLS
├── ingress-prod.yaml           # Prod ingress with TLS
├── kustomization.yaml          # Kustomize entrypoint
├── scripts/
│   └── apply-secrets.sh        # Upload secrets from env/ files
├── keycloak/
│   ├── deployment.yaml         # Keycloak 24.0 — production mode (start, not start-dev)
│   └── service.yaml            # ClusterIP on port 8080
├── django/
│   ├── deployment.yaml         # Django/Gunicorn (2 replicas, rolling update)
│   └── service.yaml            # ClusterIP on port 8000
└── frontend/
    ├── deployment.yaml         # Next.js (2 replicas, rolling update)
    └── service.yaml            # ClusterIP on port 3000
```

## Database

Uses a managed PostgreSQL instance (e.g. DigitalOcean, AWS RDS, etc.).
No self-hosted postgres in the cluster. Update these in your secrets:

- `django-secret`: `DB_HOST`, `DB_PORT`, `DB_PASSWORD`, `DB_SSLMODE`
- `keycloak-secret`: `KC_DB_URL` (full JDBC URL with `?sslmode=require`)

You must create two databases on your managed instance:
1. `dataagentx` — for Django
2. `keycloak` — for Keycloak

## Keycloak — Production Mode

Per the [official Keycloak production guide](https://www.keycloak.org/server/configuration-production):

- Uses `start` (not `start-dev`)
- `--proxy-headers=xforwarded` — trusts X-Forwarded headers from nginx ingress
- `--hostname-strict=false` — hostname set via `KC_HOSTNAME` env var
- `--health-enabled=true` / `--metrics-enabled=true`
- `--http-max-queued-requests=100` — load shedding
- Startup probe with generous timeout for DB migrations
- TLS is terminated at the ingress (cert-manager + letsencrypt)

## Deploy

```bash
# 1. Create namespaces
kubectl apply -f k8s/namespace.yaml

# 2. Upload secrets (edit env files first)
./k8s/scripts/apply-secrets.sh dev

# 3. Deploy everything
kubectl apply -k k8s/

# 4. Verify
kubectl -n dataagentx-dev get pods,svc,ingress
```

## CI/CD

GitHub Actions workflows in `.github/workflows/`:
- `deploy-backend.yml` — builds + deploys Django on push to dev/stage/main
- `deploy-frontend.yml` — builds + deploys Next.js on push to dev/stage/main

## Hostnames

| Env   | Frontend                          | API                                   | Auth                                   |
|-------|-----------------------------------|---------------------------------------|----------------------------------------|
| dev   | dataagentx-dev.your-domain.com    | api.dataagentx-dev.your-domain.com    | auth.dataagentx-dev.your-domain.com    |
| stage | dataagentx-stage.your-domain.com  | api.dataagentx-stage.your-domain.com  | auth.dataagentx-stage.your-domain.com  |
| prod  | dataagentx.your-domain.com        | api.dataagentx.your-domain.com        | auth.dataagentx.your-domain.com        |
