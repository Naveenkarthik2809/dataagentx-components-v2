# Pipeline Validators

Static pre-run validation framework for pipeline nodes and graphs.

## API Endpoints

### Validate Entire Pipeline

```
POST /pipelines/{id}/validate
```

Validates all nodes + graph structure. Returns all issues found.

**Response:**
```json
{
  "data": {
    "valid": false,
    "error_count": 2,
    "warning_count": 1,
    "info_count": 0,
    "nodes_validated": 5,
    "results": [
      {
        "passed": false,
        "rule_id": "config_complete",
        "severity": "error",
        "message": "Source node has no connection configured.",
        "node_id": "abc123",
        "node_name": "PostgreSQL",
        "node_type": "source-table:postgresql",
        "details": {"missing_field": "connectionId"}
      },
      {
        "passed": false,
        "rule_id": "graph_no_cycles",
        "severity": "error",
        "message": "Pipeline contains a cycle involving 3 node(s).",
        "node_id": null,
        "details": {"cycle_node_ids": ["n1", "n2", "n3"]}
      }
    ]
  }
}
```

### Validate Single Node

```
POST /pipelines/{id}/validate/node
Body: {"node_id": "abc123"}
```

Validates one node. Useful for real-time validation in the UI as the user configures.

## Registered Validators

### Node-Scope (per node)

| Rule ID | Severity | Applies To | What It Checks |
|---------|----------|------------|----------------|
| `config_complete` | error | All nodes | Required config fields present |
| `node_label` | info | All nodes | Node has a meaningful name |
| `sql_syntax` | error | SQL nodes | Balanced parens, unclosed strings, unresolved placeholders |
| `sql_dangerous_operations` | warning | SQL/DDL | DROP without IF EXISTS, DELETE without WHERE |
| `connection_exists` | error | source-table | connection_id resolves in DB |

### Pipeline-Scope (full graph)

| Rule ID | Severity | What It Checks |
|---------|----------|----------------|
| `graph_no_cycles` | error | No cycles in the DAG |
| `graph_connected` | warning | All nodes reachable (no orphans) |
| `graph_has_output` | warning | Pipeline has at least one output node |

## Adding a New Validator

### Step 1: Create or add to an existing validator file

```python
# In backend/app/pipeline/validators/my_validators.py

from app.pipeline.validators import (
    BaseValidator,
    ValidationContext,
    ValidationResult,
    ValidationScope,
    Severity,
    register_validator,
)


@register_validator("my_custom_rule")
class MyCustomValidator(BaseValidator):
    """Description of what this validates."""

    rule_id = "my_custom_rule"
    severity = Severity.ERROR          # or WARNING, INFO
    scope = ValidationScope.NODE       # or PIPELINE
    applicable_node_types = ["*"]      # or ["source-table", "transform"]

    def validate(self, context: ValidationContext) -> list[ValidationResult]:
        results = []
        node = context.node
        if not node:
            return results

        # Your validation logic here
        if some_condition_fails:
            results.append(ValidationResult(
                passed=False,
                rule_id=self.rule_id,
                severity=self.severity,
                message="Human-readable error message",
                node_id=node.get("id", ""),
                details={"key": "value"},
            ))

        return results
```

### Step 2: Register the import

Add to `__init__.py`:
```python
from app.pipeline.validators.my_validators import *  # noqa: F401, F403, E402
```

### Step 3: Done

The validator is automatically included in both endpoints.

## ValidationContext Fields

| Field | Type | Available For | Description |
|-------|------|---------------|-------------|
| `node` | dict | Node scope | The node being validated |
| `component` | PipelineComponent | Node scope | Code + config for the node |
| `node_type` | str | Node scope | e.g., "source-table:postgresql" |
| `base_type` | str | Node scope | e.g., "source-table" |
| `nodes` | list[dict] | Both | All nodes in the pipeline |
| `connections` | list[dict] | Both | All edges in the pipeline |
| `components` | dict | Both | node_id → component map |
| `runtime_type` | str | Both | e.g., "snowflake" |
| `runtime_config` | dict | Both | Runtime connection config |
| `db` | Session | Both | Database session (for lookups) |
| `workspace_id` | UUID | Both | Current workspace |

## Severity Levels

| Level | Blocks Execution? | Use Case |
|-------|:-:|---|
| `error` | Yes | Missing required config, invalid SQL, cycles |
| `warning` | No | Dangerous operations, missing optional fields |
| `info` | No | Suggestions, best practices |

## Integration with Frontend

The frontend can call validation:
1. **On node configure** — `POST /validate/node` for real-time feedback
2. **Before run** — `POST /validate` to check entire pipeline
3. **On save** — optional, for background validation

The `valid` field in the response tells the frontend whether to allow execution.

## File Structure

```
backend/app/pipeline/validators/
├── __init__.py                  # Registry + BaseValidator + orchestration
├── config_validators.py         # Config completeness checks
├── sql_validators.py            # SQL syntax + dangerous operations
├── graph_validators.py          # DAG structure (cycles, connectivity)
├── connection_validators.py     # Connection/credential resolution
└── README.md                    # This file

backend/app/routers/
└── pipeline_validation.py       # API endpoints
```
