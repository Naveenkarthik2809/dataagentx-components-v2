#!/bin/bash
# ──────────────────────────────────────────────
# Upload a single k8s secret from env/<environment>.env
#
# Usage:
#   ./k8s/scripts/apply-secrets.sh dev
#   ./k8s/scripts/apply-secrets.sh stage
#   ./k8s/scripts/apply-secrets.sh prod
# ──────────────────────────────────────────────
set -euo pipefail

if [ $# -eq 0 ]; then
  echo "Usage: $0 <dev|stage|prod>"
  exit 1
fi

ENV="$1"
ENV_FILE="env/${ENV}.env"

case "$ENV" in
  dev)   NAMESPACE="dataagentx-dev" ;;
  stage) NAMESPACE="dataagentx-stage" ;;
  prod)  NAMESPACE="dataagentx" ;;
  *)     echo "Error: unknown environment '$ENV'"; exit 1 ;;
esac

if [ ! -f "$ENV_FILE" ]; then
  echo "Error: $ENV_FILE not found"
  exit 1
fi

kubectl get namespace "$NAMESPACE" &>/dev/null || kubectl create namespace "$NAMESPACE"

echo "==> Creating 'dataagentx-secret' from $ENV_FILE → $NAMESPACE"

kubectl create secret generic dataagentx-secret \
  --from-env-file="$ENV_FILE" \
  --namespace="$NAMESPACE" \
  --dry-run=client -o yaml | kubectl apply -f -

echo "==> Done."
