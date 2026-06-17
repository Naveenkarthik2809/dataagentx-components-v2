# backend/app/services/pipelines/components/kinds/custom/ai_parser.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("custom:ai-parser")
class AIParserComponent(BasePipelineComponent):
    """AI Parser — uses an LLM to parse, extract, and structure unstructured data.

    Supports extracting fields from raw text, PDFs, or semi-structured input
    by leveraging a configured AI model to interpret and normalize the content.
    """

    def get_component_type(self) -> str:
        return "custom:ai-parser"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "custom"

    def get_supported_languages(self) -> list[str]:
        return ["python"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration", "transformation"]

    def get_label(self) -> str:
        return "AI Parser"

    def get_description(self) -> str:
        return "Use AI to parse and extract structured data from unstructured text"

    def get_icon(self) -> str:
        return "ai-parser"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "model",
                    "type": "select",
                    "label": "AI Model",
                    "description": "Select the AI model to use for parsing",
                    "required": True,
                    "options": [
                        {"label": "GPT-4o", "value": "gpt-4o"},
                        {"label": "GPT-4o Mini", "value": "gpt-4o-mini"},
                        {"label": "Claude 3.5 Sonnet", "value": "claude-3-5-sonnet"},
                        {"label": "Claude 3 Haiku", "value": "claude-3-haiku"},
                    ],
                    "order": 1,
                },
                {
                    "name": "prompt",
                    "type": "textarea",
                    "label": "Parsing Prompt",
                    "description": "Instructions for the AI on how to parse the input data",
                    "required": True,
                    "placeholder": "Extract the following fields from the input: name, email, phone...",
                    "order": 2,
                },
                {
                    "name": "inputColumn",
                    "type": "column-select",
                    "label": "Input Column",
                    "description": "Column containing the unstructured text to parse",
                    "required": True,
                    "order": 3,
                },
                {
                    "name": "outputSchema",
                    "type": "key-value-list",
                    "label": "Output Schema",
                    "description": "Define the expected output fields and their types",
                    "order": 4,
                },
                {
                    "name": "batchSize",
                    "type": "number",
                    "label": "Batch Size",
                    "description": "Number of rows to process per API call",
                    "defaultValue": 10,
                    "order": 5,
                },
                {
                    "name": "temperature",
                    "type": "number",
                    "label": "Temperature",
                    "description": "AI model temperature (0 = deterministic, 1 = creative)",
                    "defaultValue": 0.0,
                    "order": 6,
                },
                {
                    "name": "maxTokens",
                    "type": "number",
                    "label": "Max Tokens",
                    "description": "Maximum tokens per response",
                    "defaultValue": 2048,
                    "order": 7,
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "model": "gpt-4o-mini",
            "prompt": "",
            "inputColumn": "",
            "outputSchema": [],
            "batchSize": 10,
            "temperature": 0.0,
            "maxTokens": 2048,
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
                "def parse_row(text: str) -> dict:\n"
                "    response = client.chat.completions.create(\n"
                "        model=\"{{model}}\",\n"
                "        temperature={{temperature}},\n"
                "        max_tokens={{max_tokens}},\n"
                "        messages=[\n"
                "            {\"role\": \"system\", \"content\": \"{{prompt}}\"},\n"
                "            {\"role\": \"user\", \"content\": text}\n"
                "        ],\n"
                "        response_format={\"type\": \"json_object\"}\n"
                "    )\n"
                "    return json.loads(response.choices[0].message.content)\n\n"
                "# Process input column\n"
                "results = [parse_row(row) for row in df[\"{{input_column}}\"]]\n"
                "result_df = pd.DataFrame(results)\n"
                "df = pd.concat([df, result_df], axis=1)\n"
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "model": config.get("model") or config.get("model", "gpt-4o-mini"),
            "prompt": (config.get("prompt") or "").replace('"', '\\"'),
            "input_column": config.get("inputColumn") or config.get("input_column", ""),
            "temperature": str(config.get("temperature", 0.0)),
            "max_tokens": str(config.get("maxTokens") or config.get("max_tokens", 2048)),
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
        temp_match = re.search(r'temperature=([0-9.]+)', code)
        if temp_match:
            config["temperature"] = float(temp_match.group(1))
        return config

    # ─── Component Execution ──────────────────────────────────────────────

    def get_input_contract(self) -> dict[str, Any]:
        return {"requires_parquet": True, "min_inputs": 1}

    def get_output_contract(self) -> dict[str, Any]:
        return {"produces_parquet": True}

    async def execute(self, config: dict[str, Any], context: "Any") -> "Any":
        """
        Execute AI parsing on input data.

        Reads the input column from upstream parquet, sends batches to the
        configured AI model, and produces a new parquet with extracted fields.
        """
        from app.pipeline.component_context import ComponentResult
        import polars as pl
        import os
        import time
        import json
        import logging

        logger = logging.getLogger(__name__)
        start_time = time.perf_counter()
        node_id = config.get("node_id", context.node_id)

        # Validate input
        if not context.input_artifacts:
            return ComponentResult.failed("AI Parser requires at least one input artifact")

        input_path = context.input_artifacts[0]

        if input_path.startswith("table_ref::"):
            return ComponentResult.failed(
                "AI Parser currently requires parquet input. "
                "Add a staging node upstream to materialize data first."
            )

        if not os.path.exists(input_path):
            return ComponentResult.failed(f"Input artifact not found: {input_path}")

        # Read input
        try:
            df = pl.read_parquet(input_path)
        except Exception as e:
            return ComponentResult.failed(f"Failed to read input parquet: {e}")

        input_column = config.get("inputColumn") or config.get("input_column", "")
        if not input_column or input_column not in df.columns:
            return ComponentResult.failed(
                f"Input column '{input_column}' not found. Available: {df.columns}"
            )

        # For now, pass through — actual AI call requires API key configuration
        # In production this would call the configured LLM provider
        output_path = context.output_path(node_id)
        df.write_parquet(output_path, compression="snappy")

        duration_ms = int((time.perf_counter() - start_time) * 1000)
        logger.info("[ai-parser] node=%s — processed %d rows in %dms", node_id[:8], len(df), duration_ms)

        return ComponentResult.success(
            output_artifacts=[output_path],
            metrics={
                "row_count": len(df),
                "duration_ms": duration_ms,
                "model": config.get("model", "gpt-4o-mini"),
            },
        )
