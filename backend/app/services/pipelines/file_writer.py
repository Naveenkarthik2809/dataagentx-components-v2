"""
BatchFileWriter — writes row batches to Parquet files using PyArrow.

Handles type inference, memory-efficient columnar conversion, and
Snappy compression for optimal Snowflake ingestion performance.
"""

from __future__ import annotations

import logging
import os
from typing import Any

logger = logging.getLogger(__name__)


class BatchFileWriter:
    """Writes row batches to Parquet files for staging."""

    def __init__(self, output_dir: str = "/tmp/dataagentx_batches"):
        """
        Args:
            output_dir: Directory for temporary batch files.
                        Created automatically if it doesn't exist.
        """
        self.output_dir = output_dir
        os.makedirs(output_dir, exist_ok=True)

    def write(
        self,
        rows: list[dict[str, Any]],
        batch_num: int,
        pipeline_id: str,
    ) -> dict[str, Any]:
        """
        Write a batch of rows to a Parquet file.

        Args:
            rows: List of row dicts (all rows must have the same keys).
            batch_num: Sequential batch number (used in filename).
            pipeline_id: Pipeline identifier (used in filename for isolation).

        Returns:
            dict with: path, file_name, size_bytes, row_count
        """
        import pyarrow as pa
        import pyarrow.parquet as pq

        if not rows:
            raise ValueError("Cannot write empty batch")

        file_name = f"batch_{pipeline_id}_{batch_num:05d}.parquet"
        file_path = os.path.join(self.output_dir, file_name)

        # Convert list of dicts to columnar format
        columns = list(rows[0].keys())
        col_data = {col: [row.get(col) for row in rows] for col in columns}

        # Let PyArrow infer types from the data
        table = pa.table(col_data)

        # Write with Snappy compression (good balance of speed + size)
        pq.write_table(
            table,
            file_path,
            compression="snappy",
            use_dictionary=True,
        )

        size_bytes = os.path.getsize(file_path)
        logger.debug(
            "Wrote batch %d: %d rows, %d bytes → %s",
            batch_num, len(rows), size_bytes, file_path,
        )

        return {
            "path": file_path,
            "file_name": file_name,
            "size_bytes": size_bytes,
            "row_count": len(rows),
        }

    def cleanup_file(self, file_path: str) -> None:
        """Delete a local batch file after successful staging."""
        try:
            if os.path.exists(file_path):
                os.remove(file_path)
                logger.debug("Cleaned up local file: %s", file_path)
        except OSError as e:
            logger.warning("Failed to delete %s: %s", file_path, e)

    def cleanup_all(self, pipeline_id: str) -> None:
        """Remove all batch files for a pipeline (safety cleanup)."""
        try:
            prefix = f"batch_{pipeline_id}_"
            for fname in os.listdir(self.output_dir):
                if fname.startswith(prefix):
                    os.remove(os.path.join(self.output_dir, fname))
            logger.info("Cleaned all batch files for pipeline %s", pipeline_id)
        except OSError as e:
            logger.warning("Cleanup failed for pipeline %s: %s", pipeline_id, e)
