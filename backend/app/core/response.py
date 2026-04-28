from typing import Any, Optional
from fastapi.responses import JSONResponse


def success_response(
    data: Any = None,
    message: str = "Success",
    metadata: Optional[dict] = None,
    status_code: int = 200,
) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={
            "success": True,
            "data": data,
            "message": message,
            "metadata": metadata,
        },
    )


def error_response(
    message: str = "Error",
    data: Any = None,
    metadata: Optional[dict] = None,
    status_code: int = 400,
) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={
            "success": False,
            "data": data,
            "message": message,
            "metadata": metadata,
        },
    )
