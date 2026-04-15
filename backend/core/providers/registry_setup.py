# core/providers/registry_setup.py


def register_all_providers():
    """Called during Django app startup (AppConfig.ready)."""
    from core.providers.base import ProviderRegistry

    # Auth providers
    from core.auth.providers.keycloak import KeycloakAuthProvider

    ProviderRegistry.register("auth", "keycloak", KeycloakAuthProvider)
