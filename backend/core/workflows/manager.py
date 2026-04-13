# core/workflows/manager.py
from core.providers.base import ProviderRegistry
from core.workflows.provider import WorkflowProvider


class WorkflowManager:
    """Facade that delegates to the active WorkflowProvider."""

    def __init__(self, provider: WorkflowProvider):
        self._provider = provider

    @classmethod
    def from_config(cls, config: dict) -> "WorkflowManager":
        provider = ProviderRegistry.resolve("workflow", config)
        return cls(provider)

    async def start_workflow(self, config): return await self._provider.start_workflow(config)
    async def cancel_workflow(self, wf_id): await self._provider.cancel_workflow(wf_id)
    async def get_workflow_status(self, wf_id): return await self._provider.get_workflow_status(wf_id)
    async def signal_workflow(self, wf_id, signal, data): await self._provider.signal_workflow(wf_id, signal, data)
    async def schedule_workflow(self, config, cron): return await self._provider.schedule_workflow(config, cron)
    def health_check(self) -> bool: return self._provider.health_check()
