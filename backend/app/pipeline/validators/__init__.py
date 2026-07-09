"""
Pipeline Validation Framework — static pre-run validation for nodes and pipelines.

Validates pipeline configuration BEFORE execution to catch errors early:
- Missing required config fields
- Invalid connections
- SQL syntax errors
- Graph issues (cycles, disconnected nodes)
- Schema mismatches

Usage:
    from app.pipeline.validators import validate_node, validate_pipeline

    # Single node validation
    result = validate_node(node, component, pipeline_context)

    # Full pipeline validation (validates all nodes + graph)
    results = validate_pipeline(pipeline_id, db, workspace_id)

Registration:
    @register_validator("my_rule")
    class MyValidator(BaseValidator):
        ...
"""
from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Optional


# ── Enums ─────────────────────────────────────────────────────────────────────

class Severity(str, Enum):
    ERROR = "error"       # Blocks execution
    WARNING = "warning"   # Allows execution but flags issue
    INFO = "info"         # Informational only


class ValidationScope(str, Enum):
    NODE = "node"             # Validates a single node
    PIPELINE = "pipeline"     # Validates the full pipeline graph
    CONNECTION = "connection"  # Validates a connection/edge


# ── Data Classes ──────────────────────────────────────────────────────────────

@dataclass
class ValidationContext:
    """Context passed to validators."""
    # Node-level (populated for node-scope validators)
    node: Optional[dict] = None
    component: Any = None
    node_type: str = ""
    base_type: str = ""

    # Pipeline-level (always populated)
    nodes: list = field(default_factory=list)
    connections: list = field(default_factory=list)
    components: dict = field(default_factory=dict)  # node_id → component

    # Runtime context
    runtime_type: str = ""
    runtime_config: dict = field(default_factory=dict)

    # Database session (for connection validation)
    db: Any = None
    workspace_id: Any = None


@dataclass
class ValidationResult:
    """Result from a single validation rule."""
    passed: bool
    rule_id: str
    severity: str  # "error" | "warning" | "info"
    message: str
    node_id: Optional[str] = None
    node_name: Optional[str] = None
    node_type: Optional[str] = None
    details: dict = field(default_factory=dict)


@dataclass
class ValidationReport:
    """Aggregated validation results for a node or pipeline."""
    valid: bool  # True if no errors (warnings allowed)
    results: list[ValidationResult] = field(default_factory=list)
    error_count: int = 0
    warning_count: int = 0
    info_count: int = 0
    nodes_validated: int = 0

    def add(self, result: ValidationResult) -> None:
        self.results.append(result)
        if result.severity == "error":
            self.error_count += 1
            self.valid = False
        elif result.severity == "warning":
            self.warning_count += 1
        else:
            self.info_count += 1


# ── Base Validator ────────────────────────────────────────────────────────────

class BaseValidator(ABC):
    """
    Base class for all validation rules.

    Subclasses define:
    - rule_id: unique identifier for this rule
    - severity: default severity level
    - scope: "node" | "pipeline" | "connection"
    - applicable_node_types: which node types this rule applies to
      Use ["*"] for all node types.
    """

    rule_id: str = ""
    severity: str = Severity.ERROR
    scope: str = ValidationScope.NODE
    applicable_node_types: list[str] = ["*"]

    @abstractmethod
    def validate(self, context: ValidationContext) -> list[ValidationResult]:
        """
        Run this validation rule.

        Args:
            context: ValidationContext with node/pipeline data.

        Returns:
            List of ValidationResult (empty list = passed, no issues).
        """
        ...

    def applies_to(self, node_type: str, base_type: str) -> bool:
        """Check if this validator applies to the given node type."""
        if "*" in self.applicable_node_types:
            return True
        return (
            node_type in self.applicable_node_types
            or base_type in self.applicable_node_types
        )


# ── Registry ─────────────────────────────────────────────────────────────────

VALIDATOR_REGISTRY: dict[str, type[BaseValidator]] = {}


def register_validator(rule_id: str):
    """Decorator for auto-registration of validators."""
    def wrapper(cls: type[BaseValidator]):
        cls.rule_id = rule_id
        VALIDATOR_REGISTRY[rule_id] = cls
        return cls
    return wrapper


def get_validator(rule_id: str) -> BaseValidator:
    """Get a validator instance by rule_id."""
    cls = VALIDATOR_REGISTRY.get(rule_id)
    if not cls:
        raise ValueError(f"Validator '{rule_id}' not registered.")
    return cls()


def get_all_validators() -> list[BaseValidator]:
    """Get instances of all registered validators."""
    return [cls() for cls in VALIDATOR_REGISTRY.values()]


def get_node_validators(node_type: str, base_type: str) -> list[BaseValidator]:
    """Get all validators applicable to a specific node type."""
    return [
        cls()
        for cls in VALIDATOR_REGISTRY.values()
        if cls.scope in (ValidationScope.NODE, "node")
        and cls().applies_to(node_type, base_type)
    ]


def get_pipeline_validators() -> list[BaseValidator]:
    """Get all pipeline-scope validators."""
    return [
        cls()
        for cls in VALIDATOR_REGISTRY.values()
        if cls.scope in (ValidationScope.PIPELINE, "pipeline")
    ]


# ── Orchestration Functions ───────────────────────────────────────────────────

def validate_node(
    node: dict,
    component: Any = None,
    pipeline_context: Optional[dict] = None,
) -> ValidationReport:
    """
    Validate a single node.

    Args:
        node: The node dict (id, type, config, data, etc.)
        component: The PipelineComponent for this node (code, config, language)
        pipeline_context: Optional dict with nodes, connections, runtime info

    Returns:
        ValidationReport with all results for this node.
    """
    pipeline_context = pipeline_context or {}
    node_type = node.get("type", "")
    base_type = node_type.split(":")[0] if ":" in node_type else node_type

    context = ValidationContext(
        node=node,
        component=component,
        node_type=node_type,
        base_type=base_type,
        nodes=pipeline_context.get("nodes", []),
        connections=pipeline_context.get("connections", []),
        components=pipeline_context.get("components", {}),
        runtime_type=pipeline_context.get("runtime_type", ""),
        runtime_config=pipeline_context.get("runtime_config", {}),
        db=pipeline_context.get("db"),
        workspace_id=pipeline_context.get("workspace_id"),
    )

    report = ValidationReport(valid=True, nodes_validated=1)
    validators = get_node_validators(node_type, base_type)

    for validator in validators:
        try:
            results = validator.validate(context)
            for r in results:
                r.node_id = r.node_id or node.get("id", "")
                r.node_name = r.node_name or node.get("label", "") or node.get("data", {}).get("label", "")
                r.node_type = r.node_type or node_type
                report.add(r)
        except Exception as e:
            report.add(ValidationResult(
                passed=False,
                rule_id=validator.rule_id,
                severity="warning",
                message=f"Validator '{validator.rule_id}' raised an exception: {e}",
                node_id=node.get("id", ""),
            ))

    return report


def validate_pipeline(
    nodes: list[dict],
    connections: list[dict],
    components: dict[str, Any] = None,
    runtime_type: str = "",
    runtime_config: dict = None,
    db: Any = None,
    workspace_id: Any = None,
) -> ValidationReport:
    """
    Validate an entire pipeline (all nodes + graph-level checks).

    Args:
        nodes: List of node dicts from the pipeline draft.
        connections: List of connection/edge dicts.
        components: Dict of node_id → component data.
        runtime_type: The pipeline's runtime type.
        runtime_config: Runtime connection config.
        db: Database session (for connection lookups).
        workspace_id: Workspace UUID.

    Returns:
        ValidationReport with results for all nodes + pipeline-level checks.
    """
    components = components or {}
    runtime_config = runtime_config or {}

    report = ValidationReport(valid=True)

    # 1. Run pipeline-level validators (graph checks)
    pipeline_context = ValidationContext(
        nodes=nodes,
        connections=connections,
        components=components,
        runtime_type=runtime_type,
        runtime_config=runtime_config,
        db=db,
        workspace_id=workspace_id,
    )

    for validator in get_pipeline_validators():
        try:
            results = validator.validate(pipeline_context)
            for r in results:
                report.add(r)
        except Exception as e:
            report.add(ValidationResult(
                passed=False,
                rule_id=validator.rule_id,
                severity="warning",
                message=f"Pipeline validator '{validator.rule_id}' raised: {e}",
            ))

    # 2. Run node-level validators for each node
    for node in nodes:
        node_type = node.get("type", "")
        if node_type == "start":
            continue  # Skip start nodes

        base_type = node_type.split(":")[0] if ":" in node_type else node_type
        component = components.get(node.get("id", ""))

        context = ValidationContext(
            node=node,
            component=component,
            node_type=node_type,
            base_type=base_type,
            nodes=nodes,
            connections=connections,
            components=components,
            runtime_type=runtime_type,
            runtime_config=runtime_config,
            db=db,
            workspace_id=workspace_id,
        )

        validators = get_node_validators(node_type, base_type)
        for validator in validators:
            try:
                results = validator.validate(context)
                for r in results:
                    r.node_id = r.node_id or node.get("id", "")
                    r.node_name = r.node_name or node.get("label", "") or node.get("data", {}).get("label", "")
                    r.node_type = r.node_type or node_type
                    report.add(r)
            except Exception as e:
                report.add(ValidationResult(
                    passed=False,
                    rule_id=validator.rule_id,
                    severity="warning",
                    message=f"Validator '{validator.rule_id}' raised: {e}",
                    node_id=node.get("id", ""),
                ))

        report.nodes_validated += 1

    return report


# Import validator modules to trigger registration
from app.pipeline.validators.config_validators import *  # noqa: F401, F403, E402
from app.pipeline.validators.sql_validators import *  # noqa: F401, F403, E402
from app.pipeline.validators.graph_validators import *  # noqa: F401, F403, E402
from app.pipeline.validators.connection_validators import *  # noqa: F401, F403, E402
from app.pipeline.validators.reroute_validators import *  # noqa: F401, F403, E402
