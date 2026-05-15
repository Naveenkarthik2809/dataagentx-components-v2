"""
Reports domain schemas — Create/Update/Response for Report and Contract.
"""

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Any, Optional

from pydantic import ConfigDict

from app.schemas.base import (
    ContractCheck,
    ContractRun,
    Dashboard,
    ReportColumn,
    ReportFilter,
    ReportQuery,
    SchemaBase,
)


# ─── Report Schemas ───────────────────────────────────────────────────────────


class ReportCreate(SchemaBase):
    """Schema for creating a report."""

    project_id: Optional[uuid.UUID] = None
    owner_id: uuid.UUID
    name: str
    type: str
    dataset: Optional[str] = None
    schedule: Optional[str] = None
    query: ReportQuery = ReportQuery()
    filters: ReportFilter = ReportFilter()
    columns: list[ReportColumn] = []
    data_cache: list[dict[str, Any]] = []
    dashboards: list[Dashboard] = []


class ReportUpdate(SchemaBase):
    """Schema for updating a report (all fields optional)."""

    project_id: Optional[uuid.UUID] = None
    owner_id: Optional[uuid.UUID] = None
    name: Optional[str] = None
    type: Optional[str] = None
    dataset: Optional[str] = None
    schedule: Optional[str] = None
    query: Optional[ReportQuery] = None
    filters: Optional[ReportFilter] = None
    columns: Optional[list[ReportColumn]] = None
    data_cache: Optional[list[dict[str, Any]]] = None
    last_run_at: Optional[datetime] = None
    dashboards: Optional[list[Dashboard]] = None


class ReportResponse(SchemaBase):
    """Full report representation returned from API."""

    id: uuid.UUID
    workspace_id: uuid.UUID
    project_id: Optional[uuid.UUID] = None
    owner_id: uuid.UUID
    name: str
    type: str
    dataset: Optional[str] = None
    schedule: Optional[str] = None
    query: ReportQuery
    filters: ReportFilter
    columns: list[ReportColumn]
    data_cache: list[dict[str, Any]]
    last_run_at: Optional[datetime] = None
    dashboards: list[Dashboard]
    created_at: datetime
    updated_at: datetime
    created_by: Optional[uuid.UUID] = None
    updated_by: Optional[uuid.UUID] = None
    deleted_at: Optional[datetime] = None


# ─── Contract Schemas ─────────────────────────────────────────────────────────


class ContractCreate(SchemaBase):
    """Schema for creating a contract."""

    datasource_id: uuid.UUID
    owner_id: uuid.UUID
    name: str
    status: str = "compliant"
    sla_target: Decimal
    sla_actual: Decimal = Decimal("0")
    checks: list[ContractCheck] = []
    runs: list[ContractRun] = []


class ContractUpdate(SchemaBase):
    """Schema for updating a contract (all fields optional)."""

    datasource_id: Optional[uuid.UUID] = None
    owner_id: Optional[uuid.UUID] = None
    name: Optional[str] = None
    status: Optional[str] = None
    sla_target: Optional[Decimal] = None
    sla_actual: Optional[Decimal] = None
    checks: Optional[list[ContractCheck]] = None
    runs: Optional[list[ContractRun]] = None


class ContractResponse(SchemaBase):
    """Full contract representation returned from API."""

    id: uuid.UUID
    workspace_id: uuid.UUID
    datasource_id: uuid.UUID
    owner_id: uuid.UUID
    name: str
    status: str
    sla_target: Decimal
    sla_actual: Decimal
    checks: list[ContractCheck]
    runs: list[ContractRun]
    created_at: datetime
    updated_at: datetime
    created_by: Optional[uuid.UUID] = None
    updated_by: Optional[uuid.UUID] = None
    deleted_at: Optional[datetime] = None
