#!/bin/bash
set -e

# Template the realm JSON from environment variables
envsubst < /opt/keycloak/data/import-template/dataagentx-realm.json.tpl \
         > /opt/keycloak/data/import/dataagentx-realm.json

echo "[entrypoint] Realm JSON templated with environment variables"

# Hand off to Keycloak
exec /opt/keycloak/bin/kc.sh "$@"
