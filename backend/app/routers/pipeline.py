from fastapi import APIRouter

from app.core.response import error_response, success_response
from app.schemas.pipeline import (
    PipelineGenerateRequest,
    PipelinePreviewRequest,
    PipelineTriggerRequest,
    PipelineValidateRequest,
)
from app.services.pipeline.service import PipelineService

router = APIRouter(prefix="/api/v1/pipeline", tags=["pipeline"])
_service = PipelineService()


@router.post("/validate")
def validate_pipeline(body: PipelineValidateRequest):
    result = _service.validate_dag(body.definition)
    data = {"valid": result.valid, "errors": result.errors, "cycle_nodes": result.cycle_nodes}
    if not result.valid:
        return error_response(message="DAG validation failed", data=data, status_code=400)
    return success_response(data=data)


@router.post("/preview-dag")
def preview_dag(body: PipelinePreviewRequest):
    preview = _service.preview_dag(body.definition)
    if not preview.get("valid", False):
        return error_response(message="DAG preview failed — invalid DAG", data=preview, status_code=400)
    return success_response(data=preview)


@router.post("/generate-dag")
def generate_dag(body: PipelineGenerateRequest):
    if not body.description:
        return error_response(message="Missing 'description' in request body", status_code=400)
    dag = _service.generate_dag(body.description, body.workspace_id or "")
    return success_response(data=dag)


@router.post("/trigger")
def trigger_pipeline(body: PipelineTriggerRequest):
    if not body.pipeline_id:
        return error_response(message="Missing 'pipeline_id' in request body", status_code=400)
    workflow_run_id = _service.trigger_pipeline(body.pipeline_id, body.params)
    return success_response(data={"workflow_run_id": workflow_run_id})
