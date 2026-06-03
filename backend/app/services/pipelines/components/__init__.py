"""
Pipeline Component Factory — Public API.

This module provides the unified factory pattern for pipeline components.
Each component is a self-contained class that owns its config schema,
code templates, placeholder resolution, condition building, and
config-to-code conversion.

Usage:
    from app.services.pipelines.components import build_component

    component = build_component("transform-pipeline:filter")
    code = component.config_to_code(config, "sql")
"""

from .base import BasePipelineComponent, ComponentCapabilities
from .factory import (
    build_component,
    register_component,
    get_node_palette,
    validate_coverage,
    get_components_by_category,
    get_all_registered_types,
)

__all__ = [
    "BasePipelineComponent",
    "ComponentCapabilities",
    "build_component",
    "register_component",
    "get_node_palette",
    "validate_coverage",
    "get_components_by_category",
    "get_all_registered_types",
]
