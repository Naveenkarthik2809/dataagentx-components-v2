"""
Services package — managerial pattern (plug in / plug out).
Each domain service has: base.py (contract) + factory.py (registry) + kinds/ (implementations).
"""
from app.services.crud.base import BaseServiceProtocol, GenericCRUDService
from app.services.connectors.factory import build_connector, ConnectorType
from app.services.connectors.service import test_connection, discover_schema
from app.services.pipelines.factory import build_pipeline_service
from app.services.agents.factory import build_agent_service
from app.services.data_endpoints.factory import build_data_endpoint_service
from app.services.reports.factory import build_report_service
from app.services.contracts.factory import build_contract_service
from app.services.notifications.factory import build_notification_service
from app.services.encryption.factory import build_encryption_service

__all__ = [
    "BaseServiceProtocol",
    "GenericCRUDService",
    "build_connector",
    "ConnectorType",
    "test_connection",
    "discover_schema",
    "build_pipeline_service",
    "build_agent_service",
    "build_data_endpoint_service",
    "build_report_service",
    "build_contract_service",
    "build_notification_service",
    "build_encryption_service",
]
