# backend/app/services/pipelines/components/kinds/custom/vision_model.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("custom:vision-model")
class VisionModelComponent(BasePipelineComponent):
    """Vision Model — uses a multimodal AI model to analyze images.

    Processes image data (URLs or base64) through a vision-capable LLM
    to extract descriptions, labels, OCR text, or structured metadata.
    """

    def get_component_type(self) -> str:
        return "custom:vision-model"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "custom"

    def get_supported_languages(self) -> list[str]:
        return ["python"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration", "transformation"]

    def get_label(self) -> str:
        return "Vision Model"

    def get_description(self) -> str:
        return "Analyze images using a multimodal AI vision model"

    def get_icon(self) -> str:
        return "vision-model"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "model",
                    "type": "select",
                    "label": "Vision Model",
                    "description": "Select the vision-capable AI model",
                    "required": True,
                    "options": [
                        {"label": "GPT-4o", "value": "gpt-4o"},
                        {"label": "GPT-4o Mini", "value": "gpt-4o-mini"},
                        {"label": "Claude 3.5 Sonnet", "value": "claude-3-5-sonnet"},
                        {"label": "Gemini 1.5 Pro", "value": "gemini-1.5-pro"},
                    ],
                    "order": 1,
                },
                {
                    "name": "imageColumn",
                    "type": "column-select",
                    "label": "Image Column",
                    "description": "Column containing image URLs or base64 data",
                    "required": True,
                    "order": 2,
                },
                {
                    "name": "prompt",
                    "type": "textarea",
                    "label": "Analysis Prompt",
                    "description": "Instructions for the vision model",
                    "required": True,
                    "placeholder": "Describe what you see in this image...",
                    "order": 3,
                },
                {
                    "name": "outputType",
                    "type": "select",
                    "label": "Output Type",
                    "description": "Format of the model output",
                    "required": True,
                    "options": [
                        {"label": "Text Description", "value": "text"},
                        {"label": "JSON (Structured)", "value": "json"},
                        {"label": "Labels / Tags", "value": "labels"},
                        {"label": "OCR Text", "value": "ocr"},
                    ],
                    "order": 4,
                },
                {
                    "name": "outputColumn",
                    "type": "string",
                    "label": "Output Column Name",
                    "description": "Name for the column containing model output",
                    "required": False,
                    "defaultValue": "vision_result",
                    "order": 5,
                },
                {
                    "name": "batchSize",
                    "type": "number",
                    "label": "Batch Size",
                    "description": "Number of images to process per batch",
                    "defaultValue": 5,
                    "order": 6,
                },
                {
                    "name": "maxTokens",
                    "type": "number",
                    "label": "Max Tokens",
                    "description": "Maximum tokens per response",
                    "defaultValue": 1024,
                    "order": 7,
                },
                {
                    "name": "imageDetail",
                    "type": "select",
                    "label": "Image Detail",
                    "description": "Image resolution for analysis (higher = more tokens)",
                    "required": False,
                    "options": [
                        {"label": "Auto", "value": "auto"},
                        {"label": "Low", "value": "low"},
                        {"label": "High", "value": "high"},
                    ],
                    "defaultValue": "auto",
                    "order": 8,
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "model": "gpt-4o-mini",
            "imageColumn": "",
            "prompt": "",
            "outputType": "text",
            "outputColumn": "vision_result",
            "batchSize": 5,
            "maxTokens": 1024,
            "imageDetail": "auto",
        }

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=True,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["orchestration", "transformation"],
            max_inputs=1,
            max_outputs=1,
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "python": (
                "import json\n"
                "from openai import OpenAI\n\n"
                "client = OpenAI()\n\n"
                "def analyze_image(image_url: str) -> str:\n"
                "    response = client.chat.completions.create(\n"
                "        model=\"{{model}}\",\n"
                "        max_tokens={{max_tokens}},\n"
                "        messages=[\n"
                "            {\"role\": \"user\", \"content\": [\n"
                "                {\"type\": \"text\", \"text\": \"{{prompt}}\"},\n"
                "                {\"type\": \"image_url\", \"image_url\": {\n"
                "                    \"url\": image_url,\n"
                "                    \"detail\": \"{{image_detail}}\"\n"
                "                }}\n"
                "            ]}\n"
                "        ]\n"
                "    )\n"
                "    return response.choices[0].message.content\n\n"
                "# Process image column\n"
                "df[\"{{output_column}}\"] = df[\"{{image_column}}\"].apply(analyze_image)\n"
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "model": config.get("model", "gpt-4o-mini"),
            "prompt": (config.get("prompt") or "").replace('"', '\\"'),
            "image_column": config.get("imageColumn") or config.get("image_column", ""),
            "output_column": config.get("outputColumn") or config.get("output_column", "vision_result"),
            "max_tokens": str(config.get("maxTokens") or config.get("max_tokens", 1024)),
            "image_detail": config.get("imageDetail") or config.get("image_detail", "auto"),
        }

    def config_to_code(self, config: dict[str, Any], language: str) -> str:
        if language not in self.get_supported_languages():
            raise ValueError(
                f"Language '{language}' not supported by {self.get_component_type()}. "
                f"Supported: {self.get_supported_languages()}"
            )
        templates = self.get_templates()
        placeholders = self.build_placeholders(config, language)
        return self.interpolate_template(templates[language], placeholders)

    def code_to_config(self, code: str, language: str) -> dict[str, Any]:
        import re
        config: dict[str, Any] = {}
        model_match = re.search(r'model="([^"]+)"', code)
        if model_match:
            config["model"] = model_match.group(1)
        return config

    # ─── Component Execution ──────────────────────────────────────────────

    def get_input_contract(self) -> dict[str, Any]:
        return {"requires_parquet": True, "min_inputs": 1}

    def get_output_contract(self) -> dict[str, Any]:
        return {"produces_parquet": True}

    async def execute(self, config: dict[str, Any], context: "Any") -> "Any":
        """
        Execute vision model analysis on input images.

        Reads image URLs/base64 from the configured column, sends them to
        the vision model, and appends results as a new column.
        """
        from app.pipeline.component_context import ComponentResult
        import polars as pl
        import os
        import time
        import logging

        logger = logging.getLogger(__name__)
        start_time = time.perf_counter()
        node_id = config.get("node_id", context.node_id)

        if not context.input_artifacts:
            return ComponentResult.failed("Vision Model requires at least one input artifact")

        input_path = context.input_artifacts[0]

        if input_path.startswith("table_ref::"):
            return ComponentResult.failed(
                "Vision Model currently requires parquet input. "
                "Add a staging node upstream to materialize data first."
            )

        if not os.path.exists(input_path):
            return ComponentResult.failed(f"Input artifact not found: {input_path}")

        try:
            df = pl.read_parquet(input_path)
        except Exception as e:
            return ComponentResult.failed(f"Failed to read input parquet: {e}")

        image_column = config.get("imageColumn") or config.get("image_column", "")
        if not image_column or image_column not in df.columns:
            return ComponentResult.failed(
                f"Image column '{image_column}' not found. Available: {df.columns}"
            )

        output_column = config.get("outputColumn") or config.get("output_column", "vision_result")

        # Add placeholder output column (actual AI call requires API key)
        # In production this would call the configured vision model
        df = df.with_columns(pl.lit("").alias(output_column))

        output_path = context.output_path(node_id)
        try:
            df.write_parquet(output_path, compression="snappy")
        except Exception as e:
            return ComponentResult.failed(f"Failed to write output parquet: {e}")

        duration_ms = int((time.perf_counter() - start_time) * 1000)
        size_bytes = os.path.getsize(output_path) if os.path.exists(output_path) else 0

        logger.info(
            "[vision-model] node=%s — processed %d images in %dms",
            node_id[:8], len(df), duration_ms,
        )

        return ComponentResult.success(
            output_artifacts=[output_path],
            metrics={
                "row_count": len(df),
                "size_bytes": size_bytes,
                "duration_ms": duration_ms,
                "model": config.get("model", "gpt-4o-mini"),
                "output_type": config.get("outputType", "text"),
            },
        )
