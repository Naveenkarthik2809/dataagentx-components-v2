#!/bin/bash
set -e

# Create the keycloak database if it doesn't exist.
# The default database (POSTGRES_DB=dataagentx) is created automatically.
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
    SELECT 'CREATE DATABASE keycloak'
    WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'keycloak')\gexec
EOSQL

# Create gen_uuid_v7() function for time-sortable UUIDs in the main database.
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-'EOSQL'
    CREATE OR REPLACE FUNCTION gen_uuid_v7() RETURNS uuid AS $$
    DECLARE
        unix_ts_ms bytea;
        uuid_bytes bytea;
    BEGIN
        unix_ts_ms = substring(int8send(floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint) FROM 3);
        uuid_bytes = unix_ts_ms || gen_random_bytes(10);
        -- Set version 7
        uuid_bytes = set_byte(uuid_bytes, 6, (b'0111' || get_byte(uuid_bytes, 6)::bit(4))::bit(8)::int);
        -- Set variant 2
        uuid_bytes = set_byte(uuid_bytes, 8, (b'10' || get_byte(uuid_bytes, 8)::bit(6))::bit(8)::int);
        RETURN encode(uuid_bytes, 'hex')::uuid;
    END
    $$ LANGUAGE plpgsql VOLATILE;
EOSQL
