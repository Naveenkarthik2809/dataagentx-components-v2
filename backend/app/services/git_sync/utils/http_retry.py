"""
HTTP retry utility — exponential backoff for transient Git API failures.

Retries on:
- 429 Rate Limit (respects Retry-After header)
- 500, 502, 503 Server Errors
- Network timeouts and connection errors

Never retries on:
- 4xx client errors (400, 401, 403, 404, 409, 422)
- Successful responses
"""

import asyncio
import logging
from typing import Callable, TypeVar

import httpx

logger = logging.getLogger(__name__)

T = TypeVar("T")

RETRYABLE_STATUS_CODES = {429, 500, 502, 503}
MAX_RETRIES = 2
BASE_BACKOFF_SECONDS = 1.0


async def with_retry(
    request_fn: Callable[[], T],
    max_retries: int = MAX_RETRIES,
    base_backoff: float = BASE_BACKOFF_SECONDS,
) -> T:
    """Execute an async HTTP request with retry on transient failures.

    Args:
        request_fn: Async callable that makes the HTTP request and returns a response.
        max_retries: Maximum number of retry attempts (default 2 → up to 3 total attempts).
        base_backoff: Base backoff time in seconds (doubles each retry).

    Returns:
        The response from the successful request.

    Raises:
        The last exception if all retries are exhausted.
    """
    last_exception = None

    for attempt in range(max_retries + 1):
        try:
            result = await request_fn()

            # If result is an httpx.Response, check status
            if isinstance(result, httpx.Response):
                if result.status_code in RETRYABLE_STATUS_CODES:
                    if attempt < max_retries:
                        # Respect Retry-After header for 429
                        retry_after = result.headers.get("Retry-After")
                        wait_time = (
                            int(retry_after)
                            if retry_after and retry_after.isdigit()
                            else base_backoff * (2 ** attempt)
                        )
                        logger.warning(
                            f"Retryable status {result.status_code}, "
                            f"attempt {attempt + 1}/{max_retries + 1}, "
                            f"waiting {wait_time:.1f}s"
                        )
                        await asyncio.sleep(wait_time)
                        continue
                # Non-retryable status or last attempt — return as-is
                return result

            # Non-Response result (e.g., parsed data) — return directly
            return result

        except (httpx.TimeoutException, httpx.NetworkError, httpx.ConnectError) as e:
            last_exception = e
            if attempt < max_retries:
                wait_time = base_backoff * (2 ** attempt)
                logger.warning(
                    f"Network error: {type(e).__name__}, "
                    f"attempt {attempt + 1}/{max_retries + 1}, "
                    f"retrying in {wait_time:.1f}s"
                )
                await asyncio.sleep(wait_time)
            else:
                raise

    # Should not reach here, but just in case
    if last_exception:
        raise last_exception
