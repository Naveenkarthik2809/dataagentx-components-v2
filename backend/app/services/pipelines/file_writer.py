"""
BatchFileWriter — utility for batch file management during pipeline extraction.

Primary extraction now uses connector.extract_to_parquet() (ConnectorX + Polars)
which writes Parquet directly without this class. This writer is retained for:
- File cleanup operations (cleanup_file, cleanup_all)
- Legacy fallback path (write method for cursor-based extraction)
- The streaming write_from_cursor method for non-ConnectorX connectors

Performance notes:
- Uses columnar transpose via zip(*rows) instead of row-by-row Python loop
- Polars handles Parquet writing in Rust (zero-copy where possible)
"""

from __future__ import annotations

import logging
import os
from typing import Any

import polars as pl

logger = logging.getLogger(__name__)


class BatchFileWriter:
    """Utility for batch file management and legacy write operations."""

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
        raw_rows: list[tuple],
        column_names: list[str],
        batch_num: int,
        pipeline_id: str,
    ) -> dict[str, Any]:
        """
        Write a batch of raw tuples to a Parquet file via Polars.

        Legacy method — used by the fallback cursor-based extraction path.
        Primary extraction uses connector.extract_to_parquet() instead.

        Args:
            raw_rows: List of tuples from cursor.fetchmany().
            column_names: Column names from cursor.description.
            batch_num: Sequential batch number (used in filename).
            pipeline_id: Pipeline identifier (used in filename for isolation).

        Returns:
            dict with: path, file_name, size_bytes, row_count
        """
        if not raw_rows:
            raise ValueError("Cannot write empty batch")

        file_name = f"batch_{pipeline_id}_{batch_num:05d}.parquet"
        file_path = os.path.join(self.output_dir, file_name)

        # Columnar transpose via zip — single C-level pass, no Python loop
        columns = list(zip(*raw_rows))
        col_data = {column_names[i]: list(columns[i]) for i in range(len(column_names))}

        # Polars DataFrame + Rust Parquet writer
        df = pl.DataFrame(col_data)
        df.write_parquet(file_path, compression="snappy", use_pyarrow=False)

        size_bytes = os.path.getsize(file_path)
        logger.debug(
            "Wrote batch %d: %d rows, %d bytes → %s",
            batch_num, len(raw_rows), size_bytes, file_path,
        )

        return {
            "path": file_path,
            "file_name": file_name,
            "size_bytes": size_bytes,
            "row_count": len(raw_rows),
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
        """Remove all batch files for a pipeline (safety cleanup on failure/retry)."""
        try:
            prefix = f"batch_{pipeline_id}_"
            removed = 0
            for fname in os.listdir(self.output_dir):
                if fname.startswith(prefix):
                    os.remove(os.path.join(self.output_dir, fname))
                    removed += 1
            if removed:
                logger.info("Cleaned %d batch files for pipeline %s", removed, pipeline_id)
        except OSError as e:
            logger.warning("Cleanup failed for pipeline %s: %s", pipeline_id, e)
