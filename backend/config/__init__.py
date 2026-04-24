# config/__init__.py
"""Ensure the Celery app is imported when Django starts."""
from config.celery import app as celery_app

__all__ = ("celery_app",)
