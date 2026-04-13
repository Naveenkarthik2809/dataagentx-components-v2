# core/compute/manager.py
from uuid import UUID
from core.providers.base import ProviderRegistry
from core.compute.provider import ComputeProvider


class ComputeManager:
    """Facade that delegates to the active ComputeProvider."""

    def __init__(self, provider: ComputeProvider):
        self._provider = provider

    @classmethod
    def from_config(cls, config: dict) -> "ComputeManager":
        provider = ProviderRegistry.resolve("compute", config)
        return cls(provider)

    def provision(self, job_id, resource_spec): return self._provider.provision(job_id, resource_spec)
    def execute(self, resource, task): return self._provider.execute(resource, task)
    def get_status(self, resource_id): return self._provider.get_status(resource_id)
    def release(self, resource_id): self._provider.release(resource_id)

    def release_resources(self, job_id: UUID) -> list[str]:
        resources = self._provider.list_resources(job_id)
        released = []
        for r in resources:
            self._provider.release(r.resource_id)
            released.append(r.resource_id)
        return released

    def health_check(self) -> bool: return self._provider.health_check()
