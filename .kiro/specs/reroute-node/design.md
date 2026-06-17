# Design Document: Reroute Node

## Overview

This design adds a Reroute Node to the pipeline builder that evaluates multiple branch conditions against incoming data records and routes each record to all matching output branches simultaneously (inclusive routing). The node integrates into the existing pipeline architecture across four layers: node type registry (backend seed data), canvas rendering (ReactFlow multi-handle node), configuration UI (expression builder sidebar), and execution logic (Temporal workflow activity).

The Reroute Node differs from existing single-output nodes by rendering dynamic output ports — one per branch plus a permanent "Else" default. The `CanvasConnection.sourceHandle` field (currently always `"right"`) will carry branch-specific handle IDs (e.g., `"branch-0"`, `"branch-1"`, `"else"`) to distinguish which port a connection originates from.

## Architecture

```
┌────────────────────────────────────────────────────────────────────────────┐
│  Frontend                                                                   │
│                                                                             │
│  ┌─────────────────────┐     ┌──────────────────────────────────────────┐  │
│  │ AddNodeSidebar      │     │ DynamicConfigSidebar                     │  │
│  │ (Logic → Reroute)   │     │  ┌─────────────────────────────────────┐ │  │
│  └─────────┬───────────┘     │  │ RerouteBranchPanel                  │ │  │
│            │ addNode()       │  │  - branch list (add/remove/reorder) │ │  │
│            ▼                  │  │  - ExpressionBuilderRow per cond.   │ │  │
│  ┌─────────────────────────┐ │  └─────────────────────────────────────┘ │  │
│  │ Pipeline Canvas         │ │                                           │  │
│  │  ┌───────────────────┐  │ └──────────────┬───────────────────────────┘  │
│  │  │ RerouteNode       │  │                │ updateNodeConfig()            │
│  │  │  [input]──┐       │  │                ▼                               │
│  │  │           ├─[B0]──│──│──▶ downstream  ┌──────────────────────┐       │
│  │  │           ├─[B1]──│──│──▶ downstream  │ workspace-store      │       │
│  │  │           ├─[else]│──│──▶ downstream  │  nodes[], conns[]    │       │
│  │  │  └───────────────┘  │  │              └──────────┬───────────┘       │
│  │  └─────────────────────┘  │                         │ save pipeline     │
│  └───────────────────────────┘                         ▼                    │
└────────────────────────────────────────────────────────────────────────────┘
                                                         │ PUT /pipelines/{id}
┌────────────────────────────────────────────────────────┼───────────────────┐
│  Backend                                               ▼                    │
│                                                                             │
│  ┌───────────────────────────────────────────────────────────────────────┐ │
│  │ Node Type Registry (DB seed)                                          │ │
│  │  node_type: "reroute", category: "logic", icon: "alt_route"          │ │
│  │  default_config: { branches: [], default_branch_enabled: true,        │ │
│  │                    routing_mode: "inclusive" }                         │ │
│  └───────────────────────────────────────────────────────────────────────┘ │
│                                                                             │
│  ┌───────────────────────────────────────────────────────────────────────┐ │
│  │ PipelineComponent (JSONB config)                                      │ │
│  │  config: { routing_mode, branches: [{ id, label, conditions, ... }],  │ │
│  │           default_branch_enabled: true }                              │ │
│  └───────────────────────────┬───────────────────────────────────────────┘ │
│                              │ loaded by bridge_assembler                    │
│  ┌───────────────────────────▼───────────────────────────────────────────┐ │
│  │ Temporal Workflow — Reroute Activity                                   │ │
│  │  1. Load branch conditions from component config                      │ │
│  │  2. For each record in batch:                                         │ │
│  │     a. Evaluate all branch conditions independently                   │ │
│  │     b. Route to all matching branch output queues                     │ │
│  │     c. If no match → route to default branch queue                    │ │
│  │  3. Dispatch grouped records to downstream node activities            │ │
│  └───────────────────────────────────────────────────────────────────────┘ │
│                                                                             │
│  ┌───────────────────────────────────────────────────────────────────────┐ │
│  │ Pipeline Validators                                                   │ │
│  │  - reroute_empty_condition: ERROR if branch has 0 conditions          │ │
│  │  - reroute_no_branches: ERROR if 0 user branches                     │ │
│  │  - reroute_unconnected_port: WARNING if port has no connection        │ │
│  └───────────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Components and Interfaces

### 1. Node Type Registry Seed

**File:** `backend/app/seeds/node_types.py` (or equivalent seed/migration)

Add a new row to the node type definitions table:

```python
{
    "node_type": "reroute",
    "label": "Reroute",
    "description": "Route data to multiple branches based on conditions",
    "icon": "alt_route",
    "category": "logic",
    "base_type": "logic",
    "is_active": True,
    "sort_order": 20,
    "supported_pipeline_types": ["orchestration", "transformation"],
    "default_config": {
        "branches": [],
        "default_branch_enabled": True,
        "routing_mode": "inclusive",
    },
}
```

The frontend `usePipelineNodeTypesStore` fetches this via `GET /node-types` and groups it under the "Logic" category automatically.

### 2. Reroute Node Configuration Schema

**File:** `backend/app/seeds/node_config_schemas.py` (or config-schema endpoint)

The config schema returned by `GET /node-types/reroute/config-schema` defines the structure of the reroute node's configuration form. However, because the reroute node uses a custom panel (`RerouteBranchPanel`) rather than the generic field-by-field renderer, the schema serves primarily as a validation contract:

```python
{
    "node_type": "reroute",
    "fields": [
        {
            "name": "branches",
            "type": "custom",
            "label": "Branches",
            "description": "Routing branches with conditions",
            "order": 1,
            "custom_component": "reroute-branch-panel",
        },
        {
            "name": "routing_mode",
            "type": "select",
            "label": "Routing Mode",
            "options": [{"label": "Inclusive", "value": "inclusive"}],
            "defaultValue": "inclusive",
            "disabled": True,
            "order": 2,
        },
    ],
}
```

### 3. Reroute Node Data Model (PipelineComponent Config)

The JSONB `config` field in `PipelineComponent` for a reroute node follows this schema:

```typescript
interface RerouteNodeConfig {
  routing_mode: "inclusive";
  default_branch_enabled: true;
  branches: RerouteBranch[];
}

interface RerouteBranch {
  id: string;           // Unique branch ID, also used as handle ID (e.g. "branch-0")
  label: string;        // User-editable label (e.g. "High Priority")
  conditions: ConditionExpression[];
  combinator: "and" | "or";  // How conditions within this branch combine
}

interface ConditionExpression {
  id: string;
  left_operand: Operand;
  operator: ComparisonOperator;
  right_operand: Operand | null;  // null for unary operators (is_null, is_not_null)
}

type OperandType =
  | "column"
  | "value"
  | "function"
  | "cast"
  | "conditional"
  | "config_param"
  | "custom_code"
  | "ask_ai";

interface Operand {
  type: OperandType;
  value: string;            // column name, literal value, or expression text
  function_name?: string;   // for type "function"
  function_args?: string[]; // for type "function"
  cast_type?: string;       // for type "cast"
  source_operand?: Operand; // for type "cast" — nested operand to cast
}

type ComparisonOperator =
  | "eq" | "neq" | "gt" | "lt" | "gte" | "lte"
  | "contains" | "in" | "is_null" | "is_not_null";
```

### 4. Frontend Canvas Node — RerouteFlowNode

**File:** `frontend/components/pipeline-workspace/flow-nodes/reroute-flow-node.tsx`

A new ReactFlow custom node component that renders multiple output handles. Unlike the generic `PipelineRectNode` which renders a single `Handle id="right"`, this component dynamically renders one handle per branch:

```typescript
import { memo } from "react";
import { Handle, Position } from "@xyflow/react";
import { Icon } from "@/components/ui/icon";
import type { PipelineNodeProps } from "./types";

interface RerouteBranchHandle {
  id: string;
  label: string;
  isDefault: boolean;
}

function RerouteFlowNodeComponent({ data, selected }: PipelineNodeProps) {
  const { canvasNode } = data;
  const config = canvasNode.config as Record<string, unknown>;

  // Derive branch handles from config
  const branches = (config.branches as Array<{ id: string; label: string }>) ?? [];
  const handles: RerouteBranchHandle[] = [
    ...branches.map((b) => ({ id: b.id, label: b.label, isDefault: false })),
    { id: "else", label: "Else", isDefault: true },
  ];

  const nodeHeight = Math.max(72, 32 + handles.length * 28);
  const handleSpacing = nodeHeight / (handles.length + 1);

  return (
    <div style={{ position: "relative", width: 200, height: nodeHeight }}>
      {/* Single input handle on left */}
      <Handle
        id="left"
        type="target"
        position={Position.Left}
        style={{ top: "50%", /* standard handle styling */ }}
      />

      {/* Dynamic output handles on right — one per branch */}
      {handles.map((handle, idx) => (
        <Handle
          key={handle.id}
          id={handle.id}
          type="source"
          position={Position.Right}
          style={{ top: handleSpacing * (idx + 1) }}
        />
      ))}

      {/* Card body with icon strip, label, and branch labels */}
      <div className="reroute-node-card">
        <div className="icon-strip" style={{ background: "#1565c0" }}>
          <Icon name="alt_route" size={22} className="text-white" />
        </div>
        <div className="label-area">
          <span className="node-label">{canvasNode.label}</span>
          <div className="branch-labels">
            {handles.map((h, idx) => (
              <span
                key={h.id}
                className={h.isDefault ? "branch-label default" : "branch-label"}
                style={{ top: handleSpacing * (idx + 1) - 8 }}
              >
                {h.label}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export const RerouteFlowNode = memo(RerouteFlowNodeComponent);
```

Register this in the ReactFlow `nodeTypes` map:

```typescript
// In react-flow-adapter.ts or node type registry
const nodeTypes = {
  // ... existing types
  reroute: RerouteFlowNode,
};
```

### 5. Frontend — CanvasConnection sourceHandle Extension

**File:** `frontend/lib/pipeline-workspace/types.ts`

The existing `CanvasConnection` interface uses `sourceHandle: ConnectionSide` which is `"left" | "right"`. To support branch-specific handles, extend the type:

```typescript
export type ConnectionSide = "left" | "right";

export interface CanvasConnection {
  id: string;
  sourceNodeId: string;
  targetNodeId: string;
  sourceHandle: string;   // "right" for standard nodes, branch ID for reroute nodes
  targetHandle: string;   // "left" for standard nodes
}
```

This is backward-compatible since existing connections all use `"right"` / `"left"` string values.

### 6. Frontend — RerouteBranchPanel (Config Sidebar)

**File:** `frontend/components/pipeline-workspace/reroute-branch-panel.tsx`

A custom config panel rendered inside `DynamicConfigSidebar` when the selected node is of type "reroute". Manages branch CRUD and renders the expression builder for each branch's conditions:

```typescript
interface RerouteBranchPanelProps {
  nodeId: string;
  config: RerouteNodeConfig;
  upstreamColumns: string[];
  onConfigChange: (config: RerouteNodeConfig) => void;
}

export function RerouteBranchPanel({
  nodeId, config, upstreamColumns, onConfigChange,
}: RerouteBranchPanelProps) {
  // Branch management functions
  const addBranch = () => { /* append branch with auto-label, empty conditions */ };
  const removeBranch = (branchId: string) => { /* remove if not "else" */ };
  const reorderBranches = (fromIdx: number, toIdx: number) => { /* drag-drop reorder */ };
  const renameBranch = (branchId: string, newLabel: string) => { /* update label */ };

  // Renders: sortable branch list + "Add Branch" button + fixed "Else" row at bottom
}
```

**Auto-generated labels:** When a branch is added, the label is `"Branch N"` where N is one more than the current count of user branches.

**Branch ID generation:** `branch-${crypto.randomUUID().slice(0, 8)}` — short, unique, stable across reorders.

### 7. Frontend — ExpressionBuilderRow

**File:** `frontend/components/pipeline-workspace/expression-builder-row.tsx`

A row component for building a single condition expression. Renders:
1. Left operand selector (operand type dropdown → type-specific input)
2. Operator dropdown (eq, neq, gt, lt, gte, lte, contains, in, is_null, is_not_null)
3. Right operand selector (hidden for unary operators)
4. Remove button

```typescript
interface ExpressionBuilderRowProps {
  expression: ConditionExpression;
  upstreamColumns: string[];
  onChange: (updated: ConditionExpression) => void;
  onRemove: () => void;
}

const OPERAND_TYPES: { label: string; value: OperandType }[] = [
  { label: "Column", value: "column" },
  { label: "Value", value: "value" },
  { label: "Function", value: "function" },
  { label: "Data type cast", value: "cast" },
  { label: "Conditional", value: "conditional" },
  { label: "Configuration Parameter", value: "config_param" },
  { label: "Custom Code", value: "custom_code" },
  { label: "Ask AI", value: "ask_ai" },
];

const OPERATORS: { label: string; value: ComparisonOperator; unary?: boolean }[] = [
  { label: "Equals", value: "eq" },
  { label: "Not Equals", value: "neq" },
  { label: "Greater Than", value: "gt" },
  { label: "Less Than", value: "lt" },
  { label: "Greater Than or Equal", value: "gte" },
  { label: "Less Than or Equal", value: "lte" },
  { label: "Contains", value: "contains" },
  { label: "In", value: "in" },
  { label: "Is Null", value: "is_null", unary: true },
  { label: "Is Not Null", value: "is_not_null", unary: true },
];
```

### 8. Backend — Reroute Node Handler

**File:** `backend/app/pipeline/node_handlers/kinds/reroute_handler.py`

The execution handler loaded by the bridge assembler when it encounters a reroute node type. Responsible for evaluating branch conditions and partitioning records:

```python
from dataclasses import dataclass, field
from typing import Any

from app.pipeline.types import NodeConfig, NodeExecutionError


@dataclass
class RerouteNodeConfig(NodeConfig):
    """Configuration for the reroute node execution."""
    routing_mode: str = "inclusive"
    branches: list = field(default_factory=list)
    default_branch_enabled: bool = True


class RerouteHandler:
    """Evaluates records against branch conditions and routes to output ports."""

    def __init__(self, config: RerouteNodeConfig):
        self.config = config
        self._compiled_conditions: dict[str, Any] = {}
        self._compile_conditions()

    def _compile_conditions(self) -> None:
        """Pre-compile branch conditions into evaluable expressions."""
        for branch in self.config.branches:
            branch_id = branch.get("id", "")
            conditions = branch.get("conditions", [])
            combinator = branch.get("combinator", "and")
            try:
                self._compiled_conditions[branch_id] = {
                    "evaluator": self._build_evaluator(conditions, combinator),
                    "branch": branch,
                }
            except Exception as e:
                raise NodeExecutionError(
                    f"Syntax error in branch '{branch.get('label', branch_id)}': {e}"
                )

    def _build_evaluator(self, conditions: list, combinator: str):
        """Build a callable evaluator from condition expressions."""
        # Returns a function: (record: dict) -> bool
        # Implementation converts conditions to SQL WHERE clause fragments
        # or evaluates in-memory depending on runtime
        ...

    def route_batch(self, records: list[dict]) -> dict[str, list[dict]]:
        """
        Route a batch of records to output ports.
        
        Returns a dict mapping branch_id -> list of records routed to that branch.
        The "else" key contains records matching no user-defined branch.
        """
        result: dict[str, list[dict]] = {
            branch["id"]: [] for branch in self.config.branches
        }
        result["else"] = []

        for record in records:
            matched_any = False
            for branch_id, compiled in self._compiled_conditions.items():
                try:
                    if self._evaluate_record(record, compiled["evaluator"]):
                        result[branch_id].append(record)
                        matched_any = True
                except KeyError as e:
                    # Column not found in record — treat as not satisfied, log warning
                    import logging
                    logging.getLogger(__name__).warning(
                        "Branch '%s': column %s not found in record, treating as not satisfied",
                        compiled["branch"].get("label", branch_id),
                        e,
                    )

            if not matched_any:
                result["else"].append(record)

        return result

    def _evaluate_record(self, record: dict, evaluator) -> bool:
        """Evaluate a single record against a compiled condition evaluator."""
        ...
```

### 9. Backend — Reroute Validators

**File:** `backend/app/pipeline/validators/reroute_validators.py`

Three validators following the existing `BaseValidator` pattern:

```python
from app.pipeline.validators import (
    BaseValidator, ValidationContext, ValidationResult,
    ValidationScope, Severity, register_validator,
)


@register_validator("reroute_empty_condition")
class RerouteEmptyConditionValidator(BaseValidator):
    """Error if a user-defined branch has zero conditions."""

    rule_id = "reroute_empty_condition"
    severity = Severity.ERROR
    scope = ValidationScope.NODE
    applicable_node_types = ["reroute"]

    def validate(self, context: ValidationContext) -> list[ValidationResult]:
        results = []
        config = context.node_config or {}
        branches = config.get("branches", [])

        for branch in branches:
            conditions = branch.get("conditions", [])
            if len(conditions) == 0:
                results.append(ValidationResult(
                    passed=False,
                    rule_id=self.rule_id,
                    severity=Severity.ERROR,
                    message=f"Branch '{branch.get('label', branch.get('id', '?'))}' has no conditions defined.",
                    node_id=context.node_id,
                ))
        return results


@register_validator("reroute_no_branches")
class RerouteNoBranchesValidator(BaseValidator):
    """Error if reroute node has zero user-defined branches."""

    rule_id = "reroute_no_branches"
    severity = Severity.ERROR
    scope = ValidationScope.NODE
    applicable_node_types = ["reroute"]

    def validate(self, context: ValidationContext) -> list[ValidationResult]:
        config = context.node_config or {}
        branches = config.get("branches", [])

        if len(branches) == 0:
            return [ValidationResult(
                passed=False,
                rule_id=self.rule_id,
                severity=Severity.ERROR,
                message="Reroute node has no user-defined branches. It serves no routing purpose.",
                node_id=context.node_id,
            )]
        return []


@register_validator("reroute_unconnected_port")
class RerouteUnconnectedPortValidator(BaseValidator):
    """Warning if any output port on the reroute node has no downstream connection."""

    rule_id = "reroute_unconnected_port"
    severity = Severity.WARNING
    scope = ValidationScope.NODE
    applicable_node_types = ["reroute"]

    def validate(self, context: ValidationContext) -> list[ValidationResult]:
        results = []
        config = context.node_config or {}
        branches = config.get("branches", [])

        # All expected output handles: user branches + "else"
        expected_handles = {b.get("id", "") for b in branches}
        expected_handles.add("else")

        # Connected handles from connections where this node is source
        connected_handles = set()
        for conn in context.connections:
            source = conn.get("source") or conn.get("sourceNodeId", "")
            if source == context.node_id:
                handle = conn.get("sourceHandle", "right")
                connected_handles.add(handle)

        unconnected = expected_handles - connected_handles
        for handle_id in unconnected:
            label = "Else" if handle_id == "else" else next(
                (b.get("label", handle_id) for b in branches if b.get("id") == handle_id),
                handle_id
            )
            results.append(ValidationResult(
                passed=True,  # warning only
                rule_id=self.rule_id,
                severity=Severity.WARNING,
                message=f"Output port '{label}' has no downstream connection.",
                node_id=context.node_id,
            ))

        return results
```

### 10. Workspace Store — Connection Cleanup on Branch Removal

**File:** `frontend/lib/pipeline-workspace/workspace-store.ts`

When a branch is removed from a reroute node, all `CanvasConnection` objects with `sourceNodeId === nodeId` and `sourceHandle === branchId` must be deleted:

```typescript
// Inside updateNodeConfig or a dedicated removeRerouteBranch action:
removeBranchConnections: (nodeId: string, branchId: string) => {
  set((state) => ({
    connections: state.connections.filter(
      (c) => !(c.sourceNodeId === nodeId && c.sourceHandle === branchId)
    ),
  }));
},
```

### 11. Temporal Workflow — Reroute Activity Integration

**File:** `backend/app/temporal/activities/reroute_activity.py`

A Temporal activity that wraps the `RerouteHandler`:

```python
from temporalio import activity

from app.pipeline.node_handlers.kinds.reroute_handler import RerouteHandler, RerouteNodeConfig


@activity.defn(name="execute_reroute_node")
async def execute_reroute_node(params: dict) -> dict:
    """
    Execute the reroute node: evaluate all records against branch conditions
    and return the routing result (records grouped by target port).
    """
    config = RerouteNodeConfig(
        node_id=params["node_id"],
        node_type="reroute",
        node_name=params["node_name"],
        routing_mode=params.get("routing_mode", "inclusive"),
        branches=params.get("branches", []),
        default_branch_enabled=params.get("default_branch_enabled", True),
    )

    handler = RerouteHandler(config)
    records = params.get("records", [])

    # route_batch raises NodeExecutionError on syntax errors
    routing_result = handler.route_batch(records)

    return {
        "node_id": config.node_id,
        "routing_result": routing_result,  # { branch_id: [records...] }
        "total_records": len(records),
        "branch_counts": {k: len(v) for k, v in routing_result.items()},
    }
```

The workflow dispatches downstream node activities grouped by the routing result keys.

## Data Models

### RerouteNodeConfig (PipelineComponent.config JSONB)

| Field | Type | Description |
|-------|------|-------------|
| `routing_mode` | `"inclusive"` | Routing evaluation mode (always inclusive for now) |
| `default_branch_enabled` | `boolean` | Whether the else branch is active (always true) |
| `branches` | `RerouteBranch[]` | User-defined routing branches |

### RerouteBranch

| Field | Type | Description |
|-------|------|-------------|
| `id` | `string` | Unique branch identifier, used as output handle ID |
| `label` | `string` | User-editable display label |
| `conditions` | `ConditionExpression[]` | Ordered list of condition predicates |
| `combinator` | `"and" \| "or"` | How conditions within this branch combine |

### ConditionExpression

| Field | Type | Description |
|-------|------|-------------|
| `id` | `string` | Unique condition ID |
| `left_operand` | `Operand` | Left side of the comparison |
| `operator` | `ComparisonOperator` | Comparison operator |
| `right_operand` | `Operand \| null` | Right side (null for unary operators) |

### Operand

| Field | Type | Description |
|-------|------|-------------|
| `type` | `OperandType` | One of: column, value, function, cast, conditional, config_param, custom_code, ask_ai |
| `value` | `string` | Column name, literal value, expression text, or AI prompt |
| `function_name` | `string?` | SQL function name (for type "function") |
| `function_args` | `string[]?` | Function arguments (for type "function") |
| `cast_type` | `string?` | Target data type (for type "cast") |
| `source_operand` | `Operand?` | Nested operand to cast (for type "cast") |

### Frontend NodeConfig Extension

Add to `frontend/lib/pipeline-workspace/types.ts` `NodeConfig` interface:

```typescript
export interface NodeConfig {
  // ... existing fields ...
  
  // Reroute Node
  rerouteConfig?: {
    routing_mode: "inclusive";
    default_branch_enabled: boolean;
    branches: Array<{
      id: string;
      label: string;
      conditions: Array<{
        id: string;
        left_operand: { type: string; value: string; [key: string]: unknown };
        operator: string;
        right_operand: { type: string; value: string; [key: string]: unknown } | null;
      }>;
      combinator: "and" | "or";
    }>;
  };
}
```

## Error Handling

| Scenario | Behavior |
|----------|----------|
| Branch condition references non-existent column | Condition evaluates to `false`, warning logged. Record not routed to that branch. |
| Branch condition has syntax error | `NodeExecutionError` raised with message identifying the branch. Activity fails. |
| All user branches have empty conditions (validation) | Validation ERROR per branch — pipeline cannot run. |
| Zero user-defined branches (validation) | Validation ERROR — node serves no purpose. |
| Output port has no downstream connection (validation) | Validation WARNING — routed data will be dropped. |
| User attempts to delete Default_Branch | UI prevents action (button disabled/hidden for default branch). |
| Branch removal with existing connections | Connections deleted automatically from workspace store. |
| Config deserialization with unknown operand type | Operand treated as invalid, rendered with error state in UI. Backend treats condition as not satisfied. |

## Testing Strategy

### Unit Tests
- RerouteHandler: verify single-record routing for each operator type (eq, neq, gt, lt, etc.)
- RerouteHandler: verify unary operators (is_null, is_not_null) with null/non-null values
- ExpressionBuilderRow: verify operand type switching renders correct inputs
- RerouteBranchPanel: verify add/remove/reorder branch operations update state correctly
- RerouteFlowNode: verify correct number of handles rendered per branch config
- Validators: verify error/warning messages for each validation rule

### Property-Based Tests
- Inclusive routing correctness (Property 1): generate random records and branch conditions, verify routing result matches expected set membership
- Default branch invariant (Property 2): generate random sequences of branch operations, verify default branch persists
- Branch addition (Property 3): generate arbitrary starting configs, verify addition invariants
- Branch removal cleanup (Property 4): generate configs with connections, verify removal cascades
- Condition combinator logic (Property 6): generate condition sets with known evaluations, verify AND/OR semantics
- Config round-trip (Property 8): generate arbitrary valid configs, serialize/deserialize, verify equivalence
- Batch partitioning (Property 11): generate record batches with various matching patterns, verify no record loss
- Validation rules (Properties 12–14): generate configs with edge cases, verify validator outputs

### Integration Tests
- End-to-end: seed reroute node type, add to canvas via sidebar, configure branches, save pipeline, reload, verify config reconstructed
- Temporal execution: run a pipeline with a reroute node, verify records dispatched to correct downstream activities
- Multi-branch matching: send records that match 2+ branches, verify copies in all matching downstream nodes

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Inclusive routing correctness

*For any* record and any set of branch conditions, the record SHALL appear in the output set of every branch whose condition it satisfies, in the default branch output if and only if it satisfies no user-defined branch condition, and in no other branch outputs.

**Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5, 5.3**

### Property 2: Default branch invariant

*For any* valid reroute node configuration, after any sequence of branch operations (add, remove, reorder, rename), a branch with ID "else" and label "Else" SHALL exist as the last entry in the output port list, and no operation SHALL remove it.

**Validates: Requirements 2.6, 5.1, 5.2**

### Property 3: Branch addition grows config and ports

*For any* reroute node configuration with N user-defined branches, adding a branch SHALL result in N+1 user-defined branches, the new branch SHALL have an auto-generated label and empty condition list, and the output port list SHALL contain N+2 entries (N+1 user branches + default).

**Validates: Requirements 2.2, 2.7, 6.1**

### Property 4: Branch removal cleanup

*For any* reroute node with N user-defined branches (N > 0), removing a user branch SHALL result in N-1 user-defined branches, the corresponding output port SHALL be removed, and all CanvasConnections with sourceHandle matching the removed branch ID SHALL be deleted.

**Validates: Requirements 2.3, 6.5**

### Property 5: Branch reorder preserves content

*For any* reroute node branch list and any valid permutation, applying the reorder SHALL produce a branch list with the same set of branch IDs, labels, and conditions — only the ordering changes. The default branch remains last regardless of the permutation.

**Validates: Requirements 2.4**

### Property 6: Condition combination structure

*For any* list of N condition expressions (N ≥ 1) within a branch and a combinator choice (AND or OR), the resulting branch evaluator SHALL produce `true` if and only if the logical combination (conjunction for AND, disjunction for OR) of individual condition evaluations is `true`.

**Validates: Requirements 3.9**

### Property 7: Port-to-branch structural correspondence

*For any* reroute node with B user-defined branches, the node SHALL render exactly B+1 output ports (one per user branch plus "else"), each port's handle ID SHALL equal its corresponding branch ID, and any CanvasConnection from this node SHALL have a sourceHandle matching one of these handle IDs.

**Validates: Requirements 6.1, 6.4**

### Property 8: Configuration persistence round-trip

*For any* valid reroute node configuration (branches with labels, conditions, and combinators), serializing to JSONB via PipelineComponent and deserializing back SHALL produce an equivalent configuration that reconstructs the same output ports.

**Validates: Requirements 7.1, 7.3**

### Property 9: Missing column evaluates to not satisfied

*For any* condition expression that references a column name not present in the incoming record, the condition SHALL evaluate to `false` (not satisfied) and the system SHALL log a warning without raising an error.

**Validates: Requirements 8.3**

### Property 10: Invalid expression error identification

*For any* branch containing a syntactically invalid condition expression, the reroute handler SHALL raise an error whose message includes the branch label or ID, enabling the operator to identify the problematic branch.

**Validates: Requirements 8.5**

### Property 11: Batch routing partitions without loss

*For any* batch of N records routed through a reroute node, the sum of records across all output port groups (including default) SHALL be ≥ N (records may appear in multiple branches), and every input record SHALL appear in at least one output group.

**Validates: Requirements 8.2, 8.4**

### Property 12: Validation — empty condition produces error

*For any* reroute node configuration where at least one user-defined branch has zero condition expressions, the pipeline validator SHALL produce a validation error referencing that branch.

**Validates: Requirements 9.1**

### Property 13: Validation — unconnected port produces warning

*For any* reroute node where at least one output port (including default) has no outgoing CanvasConnection, the pipeline validator SHALL produce a validation warning identifying the unconnected port.

**Validates: Requirements 9.2**

### Property 14: Validation — zero user branches produces error

*For any* reroute node configuration with an empty `branches` array (only the default branch exists), the pipeline validator SHALL produce a validation error indicating the node serves no routing purpose.

**Validates: Requirements 9.3**
