from fastapi import APIRouter

from app.config.settings import settings
from app.core.auth.keycloak import KeycloakAuthProvider
from app.core.response import success_response, error_response

router = APIRouter(tags=["health"])


@router.get("/health/live")
def health_live():
    return success_response(data={"status": "alive"}, message="Service is running")


@router.get("/health/ready")
def health_ready():
    provider_health: dict = {}
    all_healthy = True

    try:
        auth_provider = KeycloakAuthProvider(
            server_url=settings.keycloak_server_url,
            realm=settings.keycloak_realm,
            client_id=settings.keycloak_client_id,
        )
        healthy = auth_provider.health_check()
        provider_health["auth"] = healthy
        if not healthy:
            all_healthy = False
    except Exception:
        provider_health["auth"] = False
        all_healthy = False

    if all_healthy:
        return success_response(
            data={"providers": provider_health},
            message="All providers healthy",
        )
    else:
        return error_response(
            data={"providers": provider_health},
            message="Some providers unhealthy",
            status_code=503,
        )
