from fastapi import APIRouter

from app.core.response import success_response

router = APIRouter(prefix="/api/v1/workflows", tags=["workflows"])


@router.post("/{workflow_id}/pause")
def pause_workflow(workflow_id: str):
    return success_response(
        data={"workflow_id": workflow_id, "status": "paused", "message": "Pause signal sent (stub)"}
    )


@router.post("/{workflow_id}/resume")
def resume_workflow(workflow_id: str):
    return success_response(
        data={"workflow_id": workflow_id, "status": "running", "message": "Resume signal sent (stub)"}
    )


@router.post("/{workflow_id}/cancel")
def cancel_workflow(workflow_id: str):
    return success_response(
        data={"workflow_id": workflow_id, "status": "cancelled", "message": "Cancellation requested (stub)"}
    )


@router.post("/{workflow_id}/terminate")
def terminate_workflow(workflow_id: str):
    return success_response(
        data={"workflow_id": workflow_id, "status": "terminated", "message": "Workflow terminated (stub)"}
    )


@router.post("/{workflow_id}/retry")
def retry_workflow(workflow_id: str):
    return success_response(
        data={"workflow_id": workflow_id, "status": "running", "message": "Retry initiated (stub)"}
    )


@router.get("/{workflow_id}/status")
def workflow_status(workflow_id: str):
    return success_response(
        data={
            "workflow_id": workflow_id,
            "status": "unknown",
            "start_time": None,
            "end_time": None,
            "error": None,
            "message": "Temporal integration pending (stub)",
        }
    )
