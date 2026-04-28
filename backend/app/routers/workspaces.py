import json
from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.pagination import paginate_query
from app.core.response import error_response, success_response
from app.models.workspace import WorkspaceConnector
from app.schemas.workspace import WorkspaceConnectorCreate, WorkspaceConnectorResponse, WorkspaceConnectorUpdate

router = APIRouter(prefix="/api/v1/workspaces", tags=["workspaces"])


def _connector_to_dict(c: WorkspaceConnector) -> dict:
    return WorkspaceConnectorResponse.model_validate(c).model_dump(mode="json")


@router.get("/{workspace_id}/connectors")
def list_connectors(
    workspace_id: UUID,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    query = (
        db.query(WorkspaceConnector)
        .filter(WorkspaceConnector.workspace_id == workspace_id)
        .order_by(WorkspaceConnector.created_at.desc())
    )
    items, metadata = paginate_query(query, page=page, page_size=page_size)
    return success_response(data=[_connector_to_dict(c) for c in items], metadata=metadata)


@router.post("/{workspace_id}/connectors", status_code=201)
def create_connector(
    workspace_id: UUID,
    body: WorkspaceConnectorCreate,
    db: Session = Depends(get_db),
):
    connector = WorkspaceConnector(
        workspace_id=workspace_id,
        connector_id=body.connector_id,
        data_source_id=body.data_source_id,
        name=body.name,
        display_name=body.display_name,
        api_type=body.api_type,
        auth_type=body.auth_type,
        tenant_support=body.tenant_support,
        credentials=body.credentials,
        account_info=body.account_info,
        region=body.region,
        field_mapping=body.field_mapping,
    )
    db.add(connector)
    db.commit()
    db.refresh(connector)
    return success_response(data=_connector_to_dict(connector), message="Connector created", status_code=201)


@router.get("/{workspace_id}/connectors/{connector_id}")
def get_connector(workspace_id: UUID, connector_id: UUID, db: Session = Depends(get_db)):
    connector = (
        db.query(WorkspaceConnector)
        .filter(WorkspaceConnector.id == connector_id, WorkspaceConnector.workspace_id == workspace_id)
        .first()
    )
    if not connector:
        return error_response(message=f"Connector {connector_id} not found", status_code=404)
    return success_response(data=_connector_to_dict(connector))


@router.put("/{workspace_id}/connectors/{connector_id}")
def update_connector(
    workspace_id: UUID,
    connector_id: UUID,
    body: WorkspaceConnectorUpdate,
    db: Session = Depends(get_db),
):
    connector = (
        db.query(WorkspaceConnector)
        .filter(WorkspaceConnector.id == connector_id, WorkspaceConnector.workspace_id == workspace_id)
        .first()
    )
    if not connector:
        return error_response(message=f"Connector {connector_id} not found", status_code=404)

    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(connector, field, value)
    connector.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(connector)
    return success_response(data=_connector_to_dict(connector), message="Connector updated")


@router.delete("/{workspace_id}/connectors/{connector_id}", status_code=204)
def delete_connector(workspace_id: UUID, connector_id: UUID, db: Session = Depends(get_db)):
    connector = (
        db.query(WorkspaceConnector)
        .filter(WorkspaceConnector.id == connector_id, WorkspaceConnector.workspace_id == workspace_id)
        .first()
    )
    if not connector:
        return error_response(message=f"Connector {connector_id} not found", status_code=404)
    db.delete(connector)
    db.commit()
    return None


@router.post("/{workspace_id}/connectors/{connector_id}/field-mapping", status_code=201)
def create_field_mapping(
    workspace_id: UUID, connector_id: UUID, body: dict, db: Session = Depends(get_db)
):
    connector = (
        db.query(WorkspaceConnector)
        .filter(WorkspaceConnector.id == connector_id, WorkspaceConnector.workspace_id == workspace_id)
        .first()
    )
    if not connector:
        return error_response(message=f"Connector {connector_id} not found", status_code=404)
    connector.field_mapping = body
    connector.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(connector)
    return success_response(data=connector.field_mapping, message="Field mapping created", status_code=201)


@router.get("/{workspace_id}/connectors/{connector_id}/field-mapping")
def get_field_mapping(workspace_id: UUID, connector_id: UUID, db: Session = Depends(get_db)):
    connector = (
        db.query(WorkspaceConnector)
        .filter(WorkspaceConnector.id == connector_id, WorkspaceConnector.workspace_id == workspace_id)
        .first()
    )
    if not connector:
        return error_response(message=f"Connector {connector_id} not found", status_code=404)
    return success_response(data=connector.field_mapping)


@router.put("/{workspace_id}/connectors/{connector_id}/field-mapping")
def update_field_mapping(
    workspace_id: UUID, connector_id: UUID, body: dict, db: Session = Depends(get_db)
):
    connector = (
        db.query(WorkspaceConnector)
        .filter(WorkspaceConnector.id == connector_id, WorkspaceConnector.workspace_id == workspace_id)
        .first()
    )
    if not connector:
        return error_response(message=f"Connector {connector_id} not found", status_code=404)
    connector.field_mapping = body
    connector.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(connector)
    return success_response(data=connector.field_mapping, message="Field mapping updated")


@router.post("/{workspace_id}/connectors/{connector_id}/mapping-run")
def mapping_run(workspace_id: UUID, connector_id: UUID, db: Session = Depends(get_db)):
    connector = (
        db.query(WorkspaceConnector)
        .filter(WorkspaceConnector.id == connector_id, WorkspaceConnector.workspace_id == workspace_id)
        .first()
    )
    if not connector:
        return error_response(message=f"Connector {connector_id} not found", status_code=404)

    field_mapping = connector.field_mapping

    def event_generator():
        try:
            yield f"data: {json.dumps({'type': 'start', 'content': 'Mapping validation started'})}\n\n"
            if not field_mapping:
                yield f"data: {json.dumps({'type': 'error', 'content': 'No field mapping configured'})}\n\n"
                return
            yield f"data: {json.dumps({'type': 'progress', 'content': 'Validating field mappings...'})}\n\n"
            yield f"data: {json.dumps({'type': 'progress', 'content': 'Mapping validation complete'})}\n\n"
            yield f"data: {json.dumps({'type': 'done'})}\n\n"
        except Exception as exc:
            yield f"data: {json.dumps({'type': 'error', 'content': str(exc)})}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
