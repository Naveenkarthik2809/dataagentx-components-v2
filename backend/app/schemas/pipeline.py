from typing import Any, Optional
from pydantic import BaseModel


class PipelineValidateRequest(BaseModel):
    definition: dict[str, Any]


class PipelinePreviewRequest(BaseModel):
    definition: dict[str, Any]


class PipelineGenerateRequest(BaseModel):
    description: str
    workspace_id: Optional[str] = ""


class PipelineTriggerRequest(BaseModel):
    pipeline_id: str
    params: dict[str, Any] = {}
