# core/health/views.py
from django.http import JsonResponse
from django.conf import settings


def health_live(request):
    """
    GET /health/live
    Returns 200 if Django process is running. No dependency checks.
    No authentication required.
    """
    return JsonResponse({
        "success": True,
        "data": {"status": "alive"},
        "message": "Service is running",
        "metadata": None,
    })


def health_ready(request):
    """
    GET /health/ready
    Aggregates health_check() from all initialized managers.
    Returns 200 if all healthy, 503 if any unhealthy.
    No authentication required.
    """
    provider_health = {}
    all_healthy = True

    # Check each manager that has been initialized
    manager_configs = {
        "auth": settings.PROVIDER_CONFIG.get("auth"),
    }

    for manager_name, config in manager_configs.items():
        if config is None:
            continue
        try:
            if manager_name == "auth":
                from core.auth.manager import AuthManager
                manager = AuthManager.from_config(config)
                healthy = manager.health_check()
            else:
                healthy = True  # Interface-only managers default to healthy
            provider_health[manager_name] = healthy
            if not healthy:
                all_healthy = False
        except Exception:
            provider_health[manager_name] = False
            all_healthy = False

    status_code = 200 if all_healthy else 503
    return JsonResponse(
        {
            "success": all_healthy,
            "data": {"providers": provider_health},
            "message": "All providers healthy" if all_healthy else "Some providers unhealthy",
            "metadata": None,
        },
        status=status_code,
    )
