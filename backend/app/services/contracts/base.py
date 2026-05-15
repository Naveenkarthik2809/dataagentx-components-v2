"""
ContractServiceBase — abstract base class for contract service implementations.

Defines the contract for validating data contracts.
Plug in / plug out.
"""

from abc import ABC, abstractmethod
from typing import Any
import uuid

from sqlalchemy.orm import Session


class ContractServiceBase(ABC):
    """Abstract base for contract service implementations. Plug in / plug out."""

    @abstractmethod
    def validate(
        self,
        db: Session,
        contract_id: uuid.UUID,
        workspace_id: uuid.UUID,
    ) -> Any:
        """Run contract checks and update sla_actual and status."""
        raise NotImplementedError
