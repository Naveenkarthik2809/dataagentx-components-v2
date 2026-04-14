#!/bin/bash
set -e

TEMPLATE="/opt/keycloak/data/import-template/dataagentx-realm.json.tpl"
OUTPUT_DIR="/opt/keycloak/data/import"
OUTPUT="$OUTPUT_DIR/dataagentx-realm.json"

# Ensure import directory exists
mkdir -p "$OUTPUT_DIR"

# Replace ${VAR} placeholders with env var values using sed
# (envsubst is not available in the Keycloak UBI image)
cp "$TEMPLATE" "$OUTPUT"

sed -i "s|\${KC_REALM_NAME}|${KC_REALM_NAME}|g" "$OUTPUT"
sed -i "s|\${KC_FRONTEND_CLIENT_ID}|${KC_FRONTEND_CLIENT_ID}|g" "$OUTPUT"
sed -i "s|\${KC_FRONTEND_URL}|${KC_FRONTEND_URL}|g" "$OUTPUT"
sed -i "s|\${KC_BACKEND_CLIENT_ID}|${KC_BACKEND_CLIENT_ID}|g" "$OUTPUT"
sed -i "s|\${KC_BACKEND_CLIENT_SECRET}|${KC_BACKEND_CLIENT_SECRET}|g" "$OUTPUT"
sed -i "s|\${KC_BACKEND_URL}|${KC_BACKEND_URL}|g" "$OUTPUT"
sed -i "s|\${KC_BACKEND_INTERNAL_URL}|${KC_BACKEND_INTERNAL_URL}|g" "$OUTPUT"
sed -i "s|\${KC_ADMIN_USER}|${KC_ADMIN_USER}|g" "$OUTPUT"
sed -i "s|\${KC_ADMIN_EMAIL}|${KC_ADMIN_EMAIL}|g" "$OUTPUT"
sed -i "s|\${KC_ADMIN_USER_PASSWORD}|${KC_ADMIN_USER_PASSWORD}|g" "$OUTPUT"

echo "[entrypoint] Realm JSON templated with environment variables"

# Hand off to Keycloak
exec /opt/keycloak/bin/kc.sh "$@"
