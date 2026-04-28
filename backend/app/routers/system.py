from fastapi import APIRouter

from app.core.response import success_response
from app.services.connectors.registry import connector_registry

router = APIRouter(prefix="/api/v1/system", tags=["system"])

PLATFORM_VERSION = "1.0.0"
API_VERSION = "v1"
FEATURE_FLAGS = {
    "pipeline_generation": True,
    "agent_execution": True,
    "cdc_subscriptions": True,
    "infrastructure_provisioning": False,
}


@router.get("/metadata")
def system_metadata():
    connector_types = [
        {"type": c.connector_type, "display_name": c.display_name, "category": c.category}
        for c in connector_registry.list_all()
    ]
    return success_response(
        data={
            "platform_version": PLATFORM_VERSION,
            "api_version": API_VERSION,
            "connector_types": connector_types,
            "feature_flags": FEATURE_FLAGS,
        }
    )
