# DataAgentX -- Kubernetes Deployment Guide

## Architecture

```
                    Internet
                       |
              [Nginx Ingress + TLS]
              /        |         \
     dev.dataagentx.ai  api-dev.dataagentx.ai  auth-dev.dataagentx.ai
          |                |                       |
    [Frontend]        [Django API]           [Keycloak]
     Next.js           Gunicorn              OIDC Auth
     :3000              :8000                 :8080
                          \                    /
                       [Managed PostgreSQL - DO]
                        dataagentx-dev (django)
                        dataagentx-keycloak-dev (keycloak)
```

## Environments

| Env   | Namespace          | Frontend              | API                       | Auth                       |
|-------|--------------------|-----------------------|---------------------------|----------------------------|
| dev   | dataagentx-dev     | dev.dataagentx.ai     | api-dev.dataagentx.ai     | auth-dev.dataagentx.ai     |
| stage | dataagentx-stage   | stage.dataagentx.ai   | api-stage.dataagentx.ai   | auth-stage.dataagentx.ai   |
| prod  | dataagentx         | dataagentx.ai         | api.dataagentx.ai         | auth.dataagentx.ai         |

## Container Registry

- Registry: `registry.digitalocean.com/msquare-container-registry`
- Backend image: `dataagentx-backend:<env>`
- Frontend image: `dataagentx-frontend:<env>`
- Tags: `:dev`, `:stage`, `:prod`

---

## Pre-Checks

Before deploying, verify the following:

### 1. CLI Tools Installed

```powershell
doctl version
kubectl version --client
docker --version
```

### 2. Authenticated to DigitalOcean

```powershell
doctl auth init
doctl account get
```

### 3. Kubeconfig Saved

```powershell
doctl kubernetes cluster kubeconfig save dataagentx-k8s
kubectl cluster-info
kubectl get nodes
```

### 4. Docker Registry Login

```powershell
doctl registry login
```

### 5. Managed PostgreSQL Ready

Verify databases exist:

```powershell
doctl databases db list <your-db-cluster-id>
```

Required databases per environment:
- `dataagentx-dev` + `dataagentx-keycloak-dev`
- `dataagentx-stage` + `dataagentx-keycloak-stage`
- `dataagentx-prod` + `dataagentx-keycloak-prod`

Create if missing:

```powershell
doctl databases db create <db-cluster-id> dataagentx-dev
doctl databases db create <db-cluster-id> dataagentx-keycloak-dev
```

### 6. DB User Permissions

Connect as `doadmin` and grant permissions on each database:

```sql
\c dataagentx-dev
GRANT ALL ON SCHEMA public TO doadmin;

\c dataagentx-keycloak-dev
GRANT ALL ON SCHEMA public TO doadmin;
```

### 7. DNS Records

Point all 3 subdomains to the ingress controller external IP:

```powershell
kubectl -n ingress-nginx get svc ingress-nginx-controller -o jsonpath='{.status.loadBalancer.ingress[0].ip}'
```

Create A records:
- `dev.dataagentx.ai` -> <EXTERNAL-IP>
- `api-dev.dataagentx.ai` -> <EXTERNAL-IP>
- `auth-dev.dataagentx.ai` -> <EXTERNAL-IP>

### 8. Nginx Ingress Controller Installed

```powershell
kubectl get pods -n ingress-nginx
```

If not installed:

```powershell
kubectl apply -f https://raw.githubusercontent.com/kubernetes/ingress-nginx/controller-v1.12.1/deploy/static/provider/do/deploy.yaml
```

### 9. cert-manager Installed

```powershell
kubectl get pods -n cert-manager
```

If not installed:

```powershell
kubectl apply -f https://github.com/cert-manager/cert-manager/releases/download/v1.17.2/cert-manager.yaml
kubectl -n cert-manager rollout status deployment cert-manager
```

### 10. ClusterIssuer Created

```powershell
kubectl get clusterissuer letsencrypt-nginx
```

If not created:

```powershell
kubectl apply -f - <<EOF
apiVersion: cert-manager.io/v1
kind: ClusterIssuer
metadata:
  name: letsencrypt-nginx
spec:
  acme:
    server: https://acme-v02.api.letsencrypt.org/directory
    email: admin@dataagentx.ai
    privateKeySecretRef:
      name: letsencrypt-nginx-key
    solvers:
      - http01:
          ingress:
            class: nginx
EOF
```

---

## DEV Deployment -- Step by Step

### Step 1: Create Namespace

```powershell
kubectl apply -f k8s/namespace.yaml
```

### Step 2: Update env/dev.env

Edit `env/dev.env` with real values:
- DB_HOST, DB_PASSWORD (from `doctl databases connection <db-id>`)
- KC_DB_URL, KC_DB_PASSWORD
- KEYCLOAK_ADMIN_PASSWORD
- KEYCLOAK_CLIENT_SECRET, KC_BACKEND_CLIENT_SECRET
- DJANGO_SECRET_KEY

### Step 3: Upload Secret

```powershell
kubectl create secret generic dataagentx-secret --from-env-file=env/dev.env --namespace=dataagentx-dev --dry-run=client -o yaml | kubectl apply -f -
```

Verify:

```powershell
kubectl get secret dataagentx-secret -n dataagentx-dev
```

### Step 4: Create Docker Registry Secret

```powershell
kubectl create secret docker-registry dataagentx-do-registry-secret --docker-server=registry.digitalocean.com --docker-username=<DO_API_TOKEN> --docker-password=<DO_API_TOKEN> --docker-email=your-email@example.com -n dataagentx-dev
```

### Step 5: Create Keycloak Realm ConfigMap

```powershell
kubectl create configmap keycloak-realm-template --from-file=dataagentx-realm.json.tpl=docker\keycloak\dataagentx-realm.json.tpl -n dataagentx-dev
```

### Step 6: Build and Push Backend Image

```powershell
docker build -t registry.digitalocean.com/msquare-container-registry/dataagentx-backend:dev ./backend

docker push registry.digitalocean.com/msquare-container-registry/dataagentx-backend:dev
```

### Step 7: Build and Push Frontend Image

Frontend requires build args (NEXT_PUBLIC_* vars are baked at build time):

```powershell
docker build -f frontend/Dockerfile.prod --build-arg NEXT_PUBLIC_KEYCLOAK_URL=https://auth-dev.dataagentx.ai --build-arg NEXT_PUBLIC_KEYCLOAK_REALM=dataagentx --build-arg NEXT_PUBLIC_KEYCLOAK_CLIENT_ID=dataagentx-frontend --build-arg NEXT_PUBLIC_APP_URL=https://dev.dataagentx.ai -t registry.digitalocean.com/msquare-container-registry/dataagentx-frontend:dev ./frontend

docker push registry.digitalocean.com/msquare-container-registry/dataagentx-frontend:dev
```

### Step 8: Deploy All Manifests

```powershell
kubectl apply -f k8s/dev/
```

This applies all 7 files: 3 services, 3 deployments, 1 ingress.

### Step 9: Watch Pods

```powershell
kubectl get pods -n dataagentx-dev -w
```

Expected startup order:
1. Keycloak starts (connects to managed DB, runs migrations)
2. Django starts (wait-for-keycloak init container waits, then gunicorn boots)
3. Frontend starts

### Step 10: Verify Everything

```powershell
# Pods
kubectl get pods -n dataagentx-dev

# Services
kubectl get svc -n dataagentx-dev

# Ingress + TLS certs
kubectl get ingress -n dataagentx-dev
kubectl get certificates -n dataagentx-dev

# Logs (if needed)
kubectl logs deployment/keycloak-deployment -n dataagentx-dev
kubectl logs deployment/django-deployment -n dataagentx-dev
kubectl logs deployment/frontend-deployment -n dataagentx-dev
```

### Step 11: Test URLs

- Frontend: https://dev.dataagentx.ai
- API docs: https://api-dev.dataagentx.ai/api/docs/
- API health: https://api-dev.dataagentx.ai/health/live
- Keycloak admin: https://auth-dev.dataagentx.ai/admin/

---

## Updating an Existing Deployment

### Update Secret (after editing env/dev.env)

```powershell
kubectl create secret generic dataagentx-secret --from-env-file=env/dev.env --namespace=dataagentx-dev --dry-run=client -o yaml | kubectl apply -f -

kubectl rollout restart deployment/keycloak-deployment -n dataagentx-dev
kubectl rollout restart deployment/django-deployment -n dataagentx-dev
kubectl rollout restart deployment/frontend-deployment -n dataagentx-dev
```

### Redeploy Backend Only

```powershell
docker build -t registry.digitalocean.com/msquare-container-registry/dataagentx-backend:dev ./backend
docker push registry.digitalocean.com/msquare-container-registry/dataagentx-backend:dev
kubectl rollout restart deployment/django-deployment -n dataagentx-dev
```

### Redeploy Frontend Only

```powershell
docker build -f frontend/Dockerfile.prod --build-arg NEXT_PUBLIC_KEYCLOAK_URL=https://auth-dev.dataagentx.ai --build-arg NEXT_PUBLIC_KEYCLOAK_REALM=dataagentx --build-arg NEXT_PUBLIC_KEYCLOAK_CLIENT_ID=dataagentx-frontend --build-arg NEXT_PUBLIC_APP_URL=https://dev.dataagentx.ai -t registry.digitalocean.com/msquare-container-registry/dataagentx-frontend:dev ./frontend
docker push registry.digitalocean.com/msquare-container-registry/dataagentx-frontend:dev
kubectl rollout restart deployment/frontend-deployment -n dataagentx-dev
```

### Redeploy Manifests (after editing yaml files)

```powershell
kubectl apply -f k8s/dev/
```

---

## Troubleshooting

### Pod stuck in ImagePullBackOff

```powershell
kubectl describe pod <pod-name> -n dataagentx-dev
```

Usually means registry secret is wrong. Recreate it with your DO API token.

### Pod stuck in CrashLoopBackOff

```powershell
kubectl logs <pod-name> -n dataagentx-dev --previous
```

### Keycloak: "permission denied for schema public"

DB user needs schema permissions. Connect as doadmin:

```sql
\c dataagentx-keycloak-dev
GRANT ALL ON SCHEMA public TO doadmin;
```

### Django: "Invalid HTTP_HOST header"

Add the IP/hostname to DJANGO_ALLOWED_HOSTS in env/dev.env, or use `*`.

### TLS cert not issuing

```powershell
kubectl get certificates -n dataagentx-dev
kubectl describe certificate frontend-tls -n dataagentx-dev
kubectl get challenges -n dataagentx-dev
```

Check DNS is pointing to the ingress controller IP.

### Frontend: auth redirect broken

NEXT_PUBLIC_* vars must be passed as --build-arg at docker build time. Rebuild the image.

---

## File Reference

```
env/
  dev.env              # All env vars for dev (git ignored)
  stage.env            # All env vars for stage (git ignored)
  prod.env             # All env vars for prod (git ignored)
  local.env            # Docker-compose local dev (git ignored)
  example.env          # Template (git tracked)

k8s/
  namespace.yaml       # All 3 namespaces
  scripts/
    apply-secrets.sh   # Helper to upload secrets from env file
  dev/                 # namespace: dataagentx-dev
    keycloak-deployment.yaml
    keycloak-service.yaml
    django-deployment.yaml
    django-service.yaml
    frontend-deployment.yaml
    frontend-service.yaml
    ingress.yaml
  stage/               # namespace: dataagentx-stage (same structure)
  prod/                # namespace: dataagentx (same structure)
```
