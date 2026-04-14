#!/bin/bash
set -e

# Create the keycloak database if it doesn't exist.
# The default database (POSTGRES_DB=dataagentx) is created automatically.
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
    SELECT 'CREATE DATABASE keycloak'
    WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'keycloak')\gexec
EOSQL
