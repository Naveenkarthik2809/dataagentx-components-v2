# temporal_worker/worker.py
"""
Temporal worker runner for DataAgentX.

Connects to the Temporal server, registers ETL workflow and activity
definitions, and polls the ``dataagentx`` task queue.
"""

import asyncio
import logging
import os

from temporalio.client import Client
from temporalio.worker import Worker

from temporal_worker.workflows import ETLWorkflow, compensate_step, execute_step

logger = logging.getLogger(__name__)

TASK_QUEUE = "dataagentx"
MAX_RETRIES = 10
INITIAL_BACKOFF_SECONDS = 1
MAX_BACKOFF_SECONDS = 60


async def _connect_with_backoff() -> Client:
    """
    Connect to the Temporal server with exponential backoff.

    Reads ``TEMPORAL_HOST`` and ``TEMPORAL_PORT`` from Django settings
    (falling back to environment variables for standalone execution).
    """
    try:
        from django.conf import settings

        temporal_cfg = settings.PROVIDER_CONFIG.get("workflow", {}).get("temporal", {})
        host = temporal_cfg.get("host", os.environ.get("TEMPORAL_HOST", "temporal"))
        port = temporal_cfg.get("port", int(os.environ.get("TEMPORAL_PORT", "7233")))
    except Exception:
        host = os.environ.get("TEMPORAL_HOST", "temporal")
        port = int(os.environ.get("TEMPORAL_PORT", "7233"))

    target = f"{host}:{port}"
    backoff = INITIAL_BACKOFF_SECONDS

    for attempt in range(1, MAX_RETRIES + 1):
        try:
            logger.info(
                "Connecting to Temporal at %s (attempt %d/%d)",
                target,
                attempt,
                MAX_RETRIES,
            )
            client = await Client.connect(target)
            logger.info("Connected to Temporal server at %s", target)
            return client
        except Exception as exc:
            if attempt == MAX_RETRIES:
                logger.error(
                    "Failed to connect to Temporal after %d attempts: %s",
                    MAX_RETRIES,
                    exc,
                )
                raise
            logger.warning(
                "Temporal connection attempt %d failed (%s), retrying in %ds…",
                attempt,
                exc,
                backoff,
            )
            await asyncio.sleep(backoff)
            backoff = min(backoff * 2, MAX_BACKOFF_SECONDS)

    # Should not be reached, but satisfies type checkers
    raise RuntimeError("Exhausted retries connecting to Temporal")


async def run_worker() -> None:
    """
    Main entry point: connect to Temporal and start polling the task queue.

    Registers :class:`ETLWorkflow` and the ``execute_step`` /
    ``compensate_step`` activities.
    """
    client = await _connect_with_backoff()

    logger.info(
        "Starting Temporal worker — task queue: %s, workflows: [ETLWorkflow], "
        "activities: [execute_step, compensate_step]",
        TASK_QUEUE,
    )

    worker = Worker(
        client,
        task_queue=TASK_QUEUE,
        workflows=[ETLWorkflow],
        activities=[execute_step, compensate_step],
    )

    logger.info("Temporal worker registered and polling task queue '%s'", TASK_QUEUE)
    await worker.run()


def main() -> None:
    """CLI entry point — sets up Django and runs the async worker loop."""
    import django

    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
    django.setup()

    asyncio.run(run_worker())


if __name__ == "__main__":
    main()
