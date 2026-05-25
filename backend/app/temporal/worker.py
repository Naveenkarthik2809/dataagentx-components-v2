"""
Temporal worker entrypoint for DataAgentX pipeline extraction.

Run as a separate process:
    python -m app.temporal.worker

The worker registers all workflows and activities, then listens
on the pipeline-extraction task queue for work.
"""

import asyncio
import logging
import sys
from concurrent.futures import ThreadPoolExecutor

from temporalio.client import Client
from temporalio.worker import Worker

# Import runtime providers to trigger @register_runtime_provider decorators
import app.services.runtimes.providers  # noqa: F401

# Import connector kinds to trigger @register_connector decorators
import app.services.connectors.kinds  # noqa: F401

from app.temporal.client import TEMPORAL_HOST, TEMPORAL_NAMESPACE
from app.temporal.task_queues import PIPELINE_EXTRACTION_QUEUE
from app.temporal.workflows.pipeline_extraction import PipelineExtractionWorkflow
from app.temporal.activities.extraction import (
    resolve_source_connection,
    ensure_stage,
    estimate_row_count,
    extract_and_stage_batch,
    load_to_target,
    cleanup_stage,
    execute_sql_node,
    update_transfer_run,
    execute_python_node,
    execute_python_snowpark,
)
# Import registry to trigger handler registration and collect handler activities
from app.pipeline.node_handlers._registry import handler_activities  # noqa: F401

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
    stream=sys.stdout,
)
logger = logging.getLogger(__name__)


async def main():
    """Start the Temporal worker."""
    logger.info("🚀 DataAgentX Temporal Worker starting...")
    logger.info("   Temporal host: %s", TEMPORAL_HOST)
    logger.info("   Namespace: %s", TEMPORAL_NAMESPACE)
    logger.info("   Task queue: %s", PIPELINE_EXTRACTION_QUEUE)

    # Connect to Temporal server
    client = await Client.connect(TEMPORAL_HOST, namespace=TEMPORAL_NAMESPACE)

    # Each activity (especially extract_and_stage_batch) runs synchronous blocking I/O
    # (psycopg2, file writes). A dedicated thread pool isolates them from the asyncio
    # event loop so workflow task processing is never starved.
    activity_thread_pool = ThreadPoolExecutor(max_workers=20)

    # Create worker with all workflows and activities
    worker = Worker(
        client,
        task_queue=PIPELINE_EXTRACTION_QUEUE,
        workflows=[PipelineExtractionWorkflow],
        activities=[
            resolve_source_connection,
            ensure_stage,
            estimate_row_count,
            extract_and_stage_batch,
            load_to_target,
            cleanup_stage,
            execute_sql_node,
            update_transfer_run,
            execute_python_node,
            execute_python_snowpark,
            # Handler-based activities (auto-registered via NodeHandlerRegistry)
            *handler_activities,
        ],
        # Limit concurrent activities so the event loop is never fully consumed
        # by blocking I/O, leaving capacity for workflow task processing.
        max_concurrent_activities=10,
        max_concurrent_workflow_tasks=20,
        max_concurrent_activity_task_pollers=5,
        max_concurrent_workflow_task_pollers=5,
        activity_executor=activity_thread_pool,
    )

    logger.info("✨ Worker ready. Listening for pipeline extraction jobs...")
    await worker.run()


if __name__ == "__main__":
    asyncio.run(main())
