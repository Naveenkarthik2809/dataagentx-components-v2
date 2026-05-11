"""
Backward-compatibility shim — re-exports from the new crud module.

All routers that import `from app.services.base import GenericCRUDService`
will continue to work without modification.

Canonical location: app.services.crud.base
"""

from app.services.crud.base import BaseServiceProtocol, GenericCRUDService  # noqa: F401

__all__ = ["BaseServiceProtocol", "GenericCRUDService"]
