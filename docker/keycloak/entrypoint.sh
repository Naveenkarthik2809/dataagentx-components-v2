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

# SMTP — required for Forgot Password emails
sed -i "s|\${KC_SMTP_HOST}|${KC_SMTP_HOST:-smtp.gmail.com}|g" "$OUTPUT"
sed -i "s|\${KC_SMTP_PORT}|${KC_SMTP_PORT:-587}|g" "$OUTPUT"
sed -i "s|\${KC_SMTP_FROM}|${KC_SMTP_FROM:-noreply@dataagentx.ai}|g" "$OUTPUT"
sed -i "s|\${KC_SMTP_FROM_DISPLAY_NAME}|${KC_SMTP_FROM_DISPLAY_NAME:-DataAgentX}|g" "$OUTPUT"
sed -i "s|\${KC_SMTP_USER}|${KC_SMTP_USER:-}|g" "$OUTPUT"
sed -i "s|\${KC_SMTP_PASSWORD}|${KC_SMTP_PASSWORD:-}|g" "$OUTPUT"
sed -i "s|\${KC_SMTP_AUTH}|${KC_SMTP_AUTH:-true}|g" "$OUTPUT"
sed -i "s|\${KC_SMTP_STARTTLS}|${KC_SMTP_STARTTLS:-true}|g" "$OUTPUT"
sed -i "s|\${KC_SMTP_SSL}|${KC_SMTP_SSL:-false}|g" "$OUTPUT"

echo "[entrypoint] Realm JSON templated with environment variables"

# Hand off to Keycloak
exec /opt/keycloak/bin/kc.sh "$@"
