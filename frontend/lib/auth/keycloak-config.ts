/**
 * Keycloak OIDC configuration.
 *
 * Reads connection details from NEXT_PUBLIC_KEYCLOAK_* environment variables
 * defined in .env.local (see .env.example for reference).
 */
export const keycloakConfig = {
  serverUrl: process.env.NEXT_PUBLIC_KEYCLOAK_URL!,
  realm: process.env.NEXT_PUBLIC_KEYCLOAK_REALM!,
  clientId: process.env.NEXT_PUBLIC_KEYCLOAK_CLIENT_ID!,
};
