"""
Temporal worker entrypoint for DataAgentX pipeline extraction.

Run as a separate process:
    python -m app.temporal.worker

The worker registers all workflows and activities, then listens
on the pipeline-extraction task queue for work.

Configuration via environment variables:
    WORKER_MAX_CONCURRENT_ACTIVITIES   — max parallel activities per worker (default: 20)
    WORKER_MAX_CONCURRENT_WORKFLOWS    — max parallel workflow tasks per worker (default: 50)
    WORKER_ACTIVITY_THREAD_POOL_SIZE   — thread pool size for blocking activities (default: 20)
    WORKER_MAX_CACHED_WORKFLOWS        — cached workflow state to reduce replays (default: 200)
"""

import asyncio
import logging
import os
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
from app.temporal.activities import ALL_ACTIVITIES

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
    stream=sys.stdout,
)
logger = logging.getLogger(__name__)

# ─── Worker configuration from environment ────────────────────────────────────
MAX_CONCURRENT_ACTIVITIES = int(os.getenv("WORKER_MAX_CONCURRENT_ACTIVITIES", "20"))
MAX_CONCURRENT_WORKFLOWS = int(os.getenv("WORKER_MAX_CONCURRENT_WORKFLOWS", "50"))
ACTIVITY_THREAD_POOL_SIZE = int(os.getenv("WORKER_ACTIVITY_THREAD_POOL_SIZE", "20"))
MAX_CACHED_WORKFLOWS = int(os.getenv("WORKER_MAX_CACHED_WORKFLOWS", "200"))


async def main():
    """Start the Temporal worker."""
    logger.info("🚀 DataAgentX Temporal Worker starting...")
    logger.info("   Temporal host: %s", TEMPORAL_HOST)
    logger.info("   Namespace: %s", TEMPORAL_NAMESPACE)
    logger.info("   Task queue: %s", PIPELINE_EXTRACTION_QUEUE)
    logger.info("   Max concurrent activities: %d", MAX_CONCURRENT_ACTIVITIES)
    logger.info("   Max concurrent workflow tasks: %d", MAX_CONCURRENT_WORKFLOWS)
    logger.info("   Activity thread pool size: %d", ACTIVITY_THREAD_POOL_SIZE)
    logger.info("   Max cached workflows: %d", MAX_CACHED_WORKFLOWS)

    # Connect to Temporal server
    client = await Client.connect(TEMPORAL_HOST, namespace=TEMPORAL_NAMESPACE)

    # Each activity (especially extract_batch_to_file) runs synchronous blocking I/O
    # (psycopg2, file writes). A dedicated thread pool isolates them from the asyncio
    # event loop so workflow task processing is never starved.
    activity_thread_pool = ThreadPoolExecutor(max_workers=ACTIVITY_THREAD_POOL_SIZE)

    # Create worker with all workflows and activities
    worker = Worker(
        client,
        task_queue=PIPELINE_EXTRACTION_QUEUE,
        workflows=[PipelineExtractionWorkflow],
        activities=ALL_ACTIVITIES,
        # Limit concurrent activities so the event loop is never fully consumed
        # by blocking I/O, leaving capacity for workflow task processing.
        max_concurrent_activities=MAX_CONCURRENT_ACTIVITIES,
        max_concurrent_workflow_tasks=MAX_CONCURRENT_WORKFLOWS,
        max_cached_workflows=MAX_CACHED_WORKFLOWS,
        activity_executor=activity_thread_pool,
    )

    logger.info("✨ Worker ready. Listening for pipeline extraction jobs...")
    logger.info("   Registered %d activities", len(ALL_ACTIVITIES))
    await worker.run()


if __name__ == "__main__":
    asyncio.run(main())
