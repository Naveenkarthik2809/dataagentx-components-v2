from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.response import error_response, success_response
from app.schemas.subscription import SubscriptionActivateRequest
from app.services.subscriptions.service import subscription_service

router = APIRouter(prefix="/api/v1/subscriptions", tags=["subscriptions"])


@router.post("/{connector_id}/activate")
def activate_subscription(
    connector_id: UUID, body: SubscriptionActivateRequest, db: Session = Depends(get_db)
):
    result = subscription_service.activate(db, connector_id, body.config)
    return success_response(data=result)


@router.post("/{connector_id}/pause")
def pause_subscription(connector_id: UUID, db: Session = Depends(get_db)):
    result = subscription_service.pause(db, connector_id)
    if result is None:
        return error_response(
            message=f"Subscription for connector {connector_id} not found", status_code=404
        )
    return success_response(data=result)


@router.get("/{connector_id}/status")
def subscription_status(connector_id: UUID, db: Session = Depends(get_db)):
    result = subscription_service.get_status(db, connector_id)
    if result is None:
        return error_response(
            message=f"Subscription for connector {connector_id} not found", status_code=404
        )
    return success_response(data=result)
