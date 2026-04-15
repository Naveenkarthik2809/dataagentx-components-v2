# core/workflows/provider.py
from abc import abstractmethod
from dataclasses import dataclass
from typing import Any
from core.providers.base import BaseProvider


@dataclass
class WorkflowConfig:
    workflow_type: str
    workflow_id: str
    task_queue: str
    args: dict[str, Any]
    retry_policy: "RetryPolicy | None" = None
    timeout_seconds: int = 3600


@dataclass
class RetryPolicy:
    max_attempts: int = 3
    initial_interval_seconds: int = 1
    backoff_coefficient: float = 2.0
    max_interval_seconds: int = 300


@dataclass
class WorkflowRun:
    workflow_id: str
    run_id: str
    status: str


class WorkflowProvider(BaseProvider):
    """Abstract interface for workflow orchestration backends."""

    @abstractmethod
    async def start_workflow(self, config: WorkflowConfig) -> WorkflowRun: ...

    @abstractmethod
    async def cancel_workflow(self, workflow_id: str) -> None: ...

    @abstractmethod
    async def get_workflow_status(self, workflow_id: str) -> WorkflowRun: ...

    @abstractmethod
    async def signal_workflow(self, workflow_id: str, signal: str, data: Any) -> None: ...

    @abstractmethod
    async def schedule_workflow(self, config: WorkflowConfig, cron: str) -> WorkflowRun: ...
