# core/compute/provider.py
from abc import abstractmethod
from dataclasses import dataclass
from uuid import UUID
from core.providers.base import BaseProvider


@dataclass
class ComputeResource:
    resource_id: str
    provider_type: str
    status: str  # provisioning, running, stopped, terminated
    metadata: dict[str, str]


class ComputeProvider(BaseProvider):
    @abstractmethod
    def provision(self, job_id: UUID, resource_spec: dict) -> ComputeResource: ...
    @abstractmethod
    def execute(self, resource: ComputeResource, task: dict) -> dict: ...
    @abstractmethod
    def get_status(self, resource_id: str) -> ComputeResource: ...
    @abstractmethod
    def release(self, resource_id: str) -> None: ...
    @abstractmethod
    def list_resources(self, job_id: UUID | None = None) -> list[ComputeResource]: ...
