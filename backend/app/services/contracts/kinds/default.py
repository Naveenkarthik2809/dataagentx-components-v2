"""
Default contract service implementation.

Moved from the original flat services/contracts.py.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.reports import Contract
from ..base import ContractServiceBase
from ..factory import register_contract_service


@register_contract_service("default")
class DefaultContractService(ContractServiceBase):
    """
    Implementation of contract-specific operations.

    Note: Actual validation logic (running checks against data) will be
    implemented later. This updates the contract with placeholder results.
    """

    def validate(
        self,
        db: Session,
        contract_id: uuid.UUID,
        workspace_id: uuid.UUID,
    ) -> Contract:
        """
        Run contract checks and update sla_actual and status.

        Stub: evaluates checks as all passing and updates the contract.
        """
        contract = (
            db.query(Contract)
            .filter(
                Contract.id == contract_id,
                Contract.workspace_id == workspace_id,
                Contract.deleted_at.is_(None),
            )
            .first()
        )
        if contract is None:
            raise HTTPException(status_code=404, detail="Resource not found")

        # Stub: run all checks and compute results
        checks = contract.checks or []
        checks_passed = len(checks)
        checks_failed = 0

        # Update check statuses
        for check in checks:
            check["status"] = "passed"
        contract.checks = checks

        # Append a new run record
        now = datetime.now(timezone.utc)
        runs = contract.runs or []
        runs.append({
            "run_id": str(uuid.uuid4()),
            "status": "passed",
            "score": 100.0,
            "ran_at": now.isoformat(),
            "checks_passed": checks_passed,
            "checks_failed": checks_failed,
        })
        contract.runs = runs

        # Update SLA actual and status
        contract.sla_actual = 100.0
        contract.status = "compliant"
        contract.updated_at = now

        db.commit()
        db.refresh(contract)

        return contract
