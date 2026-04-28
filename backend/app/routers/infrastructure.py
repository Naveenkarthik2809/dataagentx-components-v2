from fastapi import APIRouter

from app.core.response import error_response

router = APIRouter(prefix="/api/v1/infrastructure", tags=["infrastructure"])

_STUB = "Feature planned for future release"


@router.post("/provision")
def provision():
    return error_response(message=_STUB, status_code=501)


@router.post("/destroy")
def destroy():
    return error_response(message=_STUB, status_code=501)


@router.get("/status/{provision_id}")
def provision_status(provision_id: str):
    return error_response(message=_STUB, status_code=501)


@router.get("")
def list_provisions():
    return error_response(message=_STUB, status_code=501)
