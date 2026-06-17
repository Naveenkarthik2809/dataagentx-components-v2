# backend/app/services/pipelines/components/kinds/custom/files.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("custom:files")
class FilesComponent(BasePipelineComponent):
    """Files — read, write, and manage files from local or cloud storage.

    Supports reading files from various sources (local filesystem, S3, GCS, ADLS)
    and outputting their content as structured data for downstream processing.
    """

    def get_component_type(self) -> str:
        return "custom:files"

    def get_execution_role(self) -> str:
        return "source"

    def get_category(self) -> str:
        return "custom"

    def get_supported_languages(self) -> list[str]:
        return ["python"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration", "transformation"]

    def get_label(self) -> str:
        return "Files"

    def get_description(self) -> str:
        return "Read and process files from local or cloud storage"

    def get_icon(self) -> str:
        return "files"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "source",
                    "type": "select",
                    "label": "File Source",
                    "description": "Where to read files from",
                    "required": True,
                    "options": [
                        {"label": "Local Path", "value": "local"},
                        {"label": "S3", "value": "s3"},
                        {"label": "GCS", "value": "gcs"},
                        {"label": "Azure Blob", "value": "azure-blob"},
                        {"label": "SFTP", "value": "sftp"},
                        {"label": "HTTP/URL", "value": "http"},
                    ],
                    "order": 1,
                },
                {
                    "name": "path",
                    "type": "string",
                    "label": "File Path / URL",
                    "description": "Path, URI, or glob pattern for input files",
                    "required": True,
                    "placeholder": "s3://bucket/prefix/*.csv or /data/input/",
                    "order": 2,
                },
                {
                    "name": "fileType",
                    "type": "select",
                    "label": "File Type",
                    "description": "Format of the input files",
                    "required": True,
                    "options": [
                        {"label": "CSV", "value": "csv"},
                        {"label": "JSON", "value": "json"},
                        {"label": "Parquet", "value": "parquet"},
                        {"label": "Excel (.xlsx)", "value": "excel"},
                        {"label": "Text / Log", "value": "text"},
                        {"label": "PDF", "value": "pdf"},
                        {"label": "XML", "value": "xml"},
                        {"label": "AVRO", "value": "avro"},
                    ],
                    "order": 3,
                },
                {
                    "name": "pattern",
                    "type": "string",
                    "label": "File Pattern (glob)",
                    "description": "Glob pattern to filter files (e.g. *.csv)",
                    "required": False,
                    "placeholder": "*.csv",
                    "order": 4,
                },
                {
                    "name": "recursive",
                    "type": "boolean",
                    "label": "Recursive",
                    "description": "Scan subdirectories recursively",
                    "defaultValue": False,
                    "order": 5,
                },
                {
                    "name": "encoding",
                    "type": "select",
                    "label": "Encoding",
                    "description": "File character encoding",
                    "required": False,
                    "options": [
                        {"label": "UTF-8", "value": "utf-8"},
                        {"label": "Latin-1", "value": "latin-1"},
                        {"label": "ASCII", "value": "ascii"},
                        {"label": "UTF-16", "value": "utf-16"},
                    ],
                    "defaultValue": "utf-8",
                    "order": 6,
                },
                {
                    "name": "credentialId",
                    "type": "credential-select",
                    "label": "Credential",
                    "description": "Cloud credential for accessing remote files",
                    "required": False,
                    "order": 7,
                },
                {
                    "name": "maxFiles",
                    "type": "number",
                    "label": "Max Files",
                    "description": "Maximum number of files to process (0 = unlimited)",
                    "defaultValue": 0,
                    "order": 8,
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "source": "local",
            "path": "",
            "fileType": "csv",
            "pattern": "",
            "recursive": False,
            "encoding": "utf-8",
            "credentialId": "",
            "maxFiles": 0,
        }

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=True,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["orchestration", "transformation"],
            max_inputs=0,
            max_outputs=1,
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "python": (
                "import polars as pl\n"
                "from pathlib import Path\n\n"
                "# Read files from {{source}}\n"
                "path = \"{{path}}\"\n"
                "file_type = \"{{file_type}}\"\n\n"
                "if file_type == \"csv\":\n"
                "    df = pl.read_csv(path, encoding=\"{{encoding}}\")\n"
                "elif file_type == \"json\":\n"
                "    df = pl.read_json(path)\n"
                "elif file_type == \"parquet\":\n"
                "    df = pl.read_parquet(path)\n"
                "elif file_type == \"excel\":\n"
                "    df = pl.read_excel(path)\n"
                "else:\n"
                "    # Read as text lines\n"
                "    lines = Path(path).read_text(encoding=\"{{encoding}}\").splitlines()\n"
                "    df = pl.DataFrame({\"line\": lines})\n"
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "source": config.get("source", "local"),
            "path": config.get("path", ""),
            "file_type": config.get("fileType") or config.get("file_type", "csv"),
            "encoding": config.get("encoding", "utf-8"),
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
        path_match = re.search(r'path\s*=\s*"([^"]+)"', code)
        if path_match:
            config["path"] = path_match.group(1)
        type_match = re.search(r'file_type\s*=\s*"([^"]+)"', code)
        if type_match:
            config["fileType"] = type_match.group(1)
        return config

    # ─── Component Execution ──────────────────────────────────────────────

    def get_input_contract(self) -> dict[str, Any]:
        return {"requires_parquet": False, "min_inputs": 0}

    def get_output_contract(self) -> dict[str, Any]:
        return {"produces_parquet": True}

    async def execute(self, config: dict[str, Any], context: "Any") -> "Any":
        """
        Execute file reading and produce a parquet output.

        Reads files from the configured source and writes them as parquet
        for downstream processing.
        """
        from app.pipeline.component_context import ComponentResult
        import polars as pl
        import os
        import time
        import logging

        logger = logging.getLogger(__name__)
        start_time = time.perf_counter()
        node_id = config.get("node_id", context.node_id)

        source = config.get("source", "local")
        path = config.get("path", "")
        file_type = (config.get("fileType") or config.get("file_type", "csv")).lower()
        encoding = config.get("encoding", "utf-8")

        if not path:
            return ComponentResult.failed("Files: path is required")

        # Read based on file type
        try:
            if file_type == "csv":
                df = pl.read_csv(path, encoding=encoding)
            elif file_type == "json":
                df = pl.read_json(path)
            elif file_type == "parquet":
                df = pl.read_parquet(path)
            elif file_type == "excel":
                df = pl.read_excel(path)
            else:
                # Read as raw text lines
                from pathlib import Path as Pth
                lines = Pth(path).read_text(encoding=encoding).splitlines()
                df = pl.DataFrame({"line": lines, "line_number": list(range(1, len(lines) + 1))})
        except Exception as e:
            return ComponentResult.failed(f"Failed to read file: {e}")

        # Write output parquet
        output_path = context.output_path(node_id)
        try:
            df.write_parquet(output_path, compression="snappy")
        except Exception as e:
            return ComponentResult.failed(f"Failed to write output parquet: {e}")

        duration_ms = int((time.perf_counter() - start_time) * 1000)
        size_bytes = os.path.getsize(output_path) if os.path.exists(output_path) else 0

        logger.info(
            "[files] node=%s — read %d rows from %s (%s) in %dms",
            node_id[:8], len(df), path, file_type, duration_ms,
        )

        return ComponentResult.success(
            output_artifacts=[output_path],
            metrics={
                "row_count": len(df),
                "size_bytes": size_bytes,
                "duration_ms": duration_ms,
                "source": source,
                "file_type": file_type,
            },
        )
