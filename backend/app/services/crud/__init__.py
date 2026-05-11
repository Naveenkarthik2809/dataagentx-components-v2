"""
Generic CRUD service module — provides reusable CRUD operations for any SQLAlchemy model.
"""

from app.services.crud.base import BaseServiceProtocol, GenericCRUDService

__all__ = ["BaseServiceProtocol", "GenericCRUDService"]
