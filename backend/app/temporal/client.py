"""
Temporal client singleton — lazy-loaded, reusable across the FastAPI app.
"""

import os

from temporalio.client import Client

TEMPORAL_HOST = os.getenv("TEMPORAL_HOST", "temporal:7233")
TEMPORAL_NAMESPACE = os.getenv("TEMPORAL_NAMESPACE", "default")

_client_instance: Client | None = None


async def get_temporal_client() -> Client:
    """
    Lazy-loaded Temporal client. Safe to call multiple times.
    Returns the same client instance across the application.
    """
    global _client_instance

    if _client_instance is None:
        _client_instance = await Client.connect(
            TEMPORAL_HOST,
            namespace=TEMPORAL_NAMESPACE,
        )

    return _client_instance
