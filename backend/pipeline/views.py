# pipeline/views.py
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from core.api.response import ResponseEnvelope
from pipeline.service import PipelineService


_pipeline_service = PipelineService()


class PipelineValidateView(APIView):
    """POST /pipeline/validate — validate a DAG definition."""

    permission_classes = [AllowAny]

    def post(self, request):
        definition = request.data.get("definition")
        if not definition:
            body, status_code = ResponseEnvelope.error(
                message="Missing 'definition' in request body",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
            return Response(body, status=status_code)

        result = _pipeline_service.validate_dag(definition)
        data = {
            "valid": result.valid,
            "errors": result.errors,
            "cycle_nodes": result.cycle_nodes,
        }

        if not result.valid:
            body, status_code = ResponseEnvelope.error(
                message="DAG validation failed",
                data=data,
                status_code=status.HTTP_400_BAD_REQUEST,
            )
            return Response(body, status=status_code)

        body, status_code = ResponseEnvelope.success(data=data)
        return Response(body, status=status_code)


class PipelinePreviewDAGView(APIView):
    """POST /pipeline/preview-dag — preview DAG structure."""

    permission_classes = [AllowAny]

    def post(self, request):
        definition = request.data.get("definition")
        if not definition:
            body, status_code = ResponseEnvelope.error(
                message="Missing 'definition' in request body",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
            return Response(body, status=status_code)

        preview = _pipeline_service.preview_dag(definition)

        if not preview.get("valid", False):
            body, status_code = ResponseEnvelope.error(
                message="DAG preview failed — invalid DAG",
                data=preview,
                status_code=status.HTTP_400_BAD_REQUEST,
            )
            return Response(body, status=status_code)

        body, status_code = ResponseEnvelope.success(data=preview)
        return Response(body, status=status_code)


class PipelineGenerateDAGView(APIView):
    """POST /pipeline/generate-dag — generate DAG from NL description (stub)."""

    permission_classes = [AllowAny]

    def post(self, request):
        description = request.data.get("description", "")
        workspace_id = request.data.get("workspace_id", "")

        if not description:
            body, status_code = ResponseEnvelope.error(
                message="Missing 'description' in request body",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
            return Response(body, status=status_code)

        dag = _pipeline_service.generate_dag(description, workspace_id)
        body, status_code = ResponseEnvelope.success(data=dag)
        return Response(body, status=status_code)


class PipelineTriggerView(APIView):
    """POST /pipeline/trigger — trigger pipeline execution (stub)."""

    permission_classes = [AllowAny]

    def post(self, request):
        pipeline_id = request.data.get("pipeline_id")
        params = request.data.get("params", {})

        if not pipeline_id:
            body, status_code = ResponseEnvelope.error(
                message="Missing 'pipeline_id' in request body",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
            return Response(body, status=status_code)

        workflow_run_id = _pipeline_service.trigger_pipeline(pipeline_id, params)
        body, status_code = ResponseEnvelope.success(
            data={"workflow_run_id": workflow_run_id},
        )
        return Response(body, status=status_code)
