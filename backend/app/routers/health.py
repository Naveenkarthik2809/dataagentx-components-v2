from fastapi import APIRouter
from fastapi.responses import JSONResponse

from app.config.settings import settings
from app.core.auth.keycloak import KeycloakAuthProvider

router = APIRouter(tags=["health"])


@router.get("/health/live")
def health_live():
    return JSONResponse(
        content={
            "success": True,
            "data": {"status": "alive"},
            "message": "Service is running",
            "metadata": None,
        }
    )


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

    status_code = 200 if all_healthy else 503
    return JSONResponse(
        status_code=status_code,
        content={
            "success": all_healthy,
            "data": {"providers": provider_health},
            "message": "All providers healthy" if all_healthy else "Some providers unhealthy",
            "metadata": None,
        },
    )
