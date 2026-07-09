# Design Document: Run Transformation Pipeline Variables

## Overview

This design implements pipeline-level variables for Run Transformation pipelines. Variables are stored in the pipeline project's `settings.parameters` JSONB path, managed via a frontend Variable Panel, and resolved by the Template Engine at code generation time. The system extends the existing `GenericCRUDService` with settings merge logic and adds a new resolution pass to the template interpolation pipeline.

## Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                        Frontend (Next.js)                            │
│                                                                     │
│  ┌──────────────┐    ┌────────────────────┐    ┌────────────────┐  │
│  │ Variable     │───▶│ Pipeline Projects  │───▶│ Template       │  │
│  │ Panel        │    │ Store (Zustand)    │    │ Engine         │  │
│  └──────────────┘    └────────────────────┘    └────────────────┘  │
│         │                      │                       │            │
│         │ save                 │ updateProject()       │ resolve    │
│         ▼                      ▼                       ▼            │
│  ┌──────────────────────────────────────────────────────────────┐  │
│  │              Workspace Store (expansion + execution)          │  │
│  │  expandRunTransformationNodes() → generateFromTemplates()    │  │
│  └──────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────┘
                              │ PUT /pipeline-projects/:id
                              ▼
┌─────────────────────────────────────────────────────────────────────┐
│                        Backend (FastAPI)                             │
│                                                                     │
│  ┌──────────────┐    ┌────────────────────┐    ┌────────────────┐  │
│  │ Pipeline     │───▶│ PipelineProject    │───▶│ pipeline_      │  │
│  │ Projects     │    │ Service            │    │ projects       │  │
│  │ Router       │    │ (settings merge)   │    │ table          │  │
│  └──────────────┘    └────────────────────┘    └────────────────┘  │
│                              │                                      │
│                              │ validate_parameters()                │
│                              ▼                                      │
│                       ┌────────────────┐                            │
│                       │ Pydantic       │                            │
│                       │ Validators     │                            │
│                       └────────────────┘                            │
└─────────────────────────────────────────────────────────────────────┘
```

## Data Flow

1. **User defines variables** → Variable Panel collects name/value pairs
2. **Panel saves** → Calls `usePipelineProjectsStore.updateProject(id, { settings: { parameters: {...} } })`
3. **Store sends PUT** → `PUT /pipeline-projects/:id` with `{ settings: { parameters: { col_name: "revenue" } } }`
4. **Backend merges** → `PipelineProjectService.update()` deep-merges `settings` instead of replacing
5. **Execution starts** → `expandRunTransformationNodes()` retrieves parameters from project store
6. **Code generation** → `generateFromTemplates(node, pipelineVariables)` resolves `{{var}}` tokens
7. **Template Engine** → First resolves node-config placeholders, then pipeline variables as a second pass

## Components

### 1. Backend: Settings Merge Logic

#### PipelineProjectService (extends GenericCRUDService)

A specialized service subclass that overrides the `update` method to deep-merge the `settings` JSONB column rather than replacing it.

```python
# backend/app/services/pipeline_projects.py

import re
from typing import Any
from fastapi import HTTPException
from app.services.base import GenericCRUDService
from app.models.pipeline_projects import PipelineProject

# Valid variable name pattern: alphanumeric + underscore
VARIABLE_NAME_PATTERN = re.compile(r"^[a-zA-Z0-9_]+$")
MAX_VARIABLES = 100


def validate_parameters(parameters: dict[str, Any]) -> None:
    """Validate pipeline variable names and count."""
    if len(parameters) > MAX_VARIABLES:
        raise HTTPException(
            status_code=422,
            detail=f"Maximum {MAX_VARIABLES} variables allowed per project. Got {len(parameters)}.",
        )
    for name in parameters:
        if not VARIABLE_NAME_PATTERN.match(name):
            raise HTTPException(
                status_code=422,
                detail=f"Invalid variable name '{name}'. Only [a-zA-Z0-9_] characters are allowed.",
            )


class PipelineProjectService(GenericCRUDService):
    """Pipeline project service with settings merge support."""

    def __init__(self):
        super().__init__(PipelineProject)

    def update(self, db, id, workspace_id, user_id, data: dict) -> Any:
        """Override update to deep-merge settings and validate parameters."""
        if "settings" in data:
            record = self.get(db, id, workspace_id)
            existing_settings = record.settings or {}
            incoming_settings = data["settings"]

            # Deep merge: existing settings + incoming settings
            merged = {**existing_settings, **incoming_settings}

            # Validate parameters if present in the merged result
            if "parameters" in incoming_settings:
                validate_parameters(incoming_settings["parameters"])
                # Merge parameters specifically (don't replace entire parameters dict)
                existing_params = existing_settings.get("parameters", {})
                merged["parameters"] = {**existing_params, **incoming_settings["parameters"]}

            data["settings"] = merged

        return super().update(db, id, workspace_id, user_id, data)
```

#### Router Update

Replace the `GenericCRUDService` instance in the router with the specialized service:

```python
# In backend/app/routers/pipeline_projects.py
from app.services.pipeline_projects import PipelineProjectService

service = PipelineProjectService()
```

### 2. Frontend: Variable Panel Component

#### VariablePanel Component

```typescript
// frontend/components/pipelines/variable-panel.tsx

interface PipelineVariable {
  name: string;
  value: string;
}

interface VariablePanelProps {
  projectId: string;
}

// State managed internally:
// - variables: PipelineVariable[] — local editable state
// - errors: Record<number, string> — per-row validation errors
// - saving: boolean — loading state during save

// Validation function (shared with backend logic):
const VARIABLE_NAME_REGEX = /^[a-zA-Z0-9_]+$/;

function validateVariableName(name: string): string | null {
  if (!name.trim()) return "Variable name is required";
  if (!VARIABLE_NAME_REGEX.test(name)) return "Only letters, numbers, and underscores allowed";
  return null;
}
```

#### Component Behavior

- On mount: reads `settings.parameters` from the pipeline project store
- Renders a list of name/value input rows
- "Add Variable" appends a new empty row
- "Remove" (×) button deletes a row
- On save: validates all names, converts to `Record<string, string>`, calls `updateProject()`

### 3. Frontend: Template Engine Extension

#### Extended `generateFromTemplates` Signature

```typescript
// frontend/lib/pipeline-workspace/code-templates/template-engine.ts

/**
 * Generate all 5 language code outputs for a node using the template system.
 * Optionally accepts pipeline-level variables that are resolved AFTER node-config
 * placeholders, giving node-config precedence on name collisions.
 */
export function generateFromTemplates(
  node: CanvasNode,
  pipelineVariables?: Record<string, string>
): LanguageMap {
  const templateKey = getTemplateKey(node);
  const placeholders = buildPlaceholders(node);

  const fallbackKey =
    node.type === "source-table" || node.type === "source"
      ? "source_table"
      : "custom";

  const sqlTemplate = resolveTemplate(templateKey, "sql") || resolveTemplate(fallbackKey, "sql") || "";
  const pythonTemplate = resolveTemplate(templateKey, "python") || resolveTemplate(fallbackKey, "python") || "";
  const yamlTemplate = resolveTemplate(templateKey, "yaml") || resolveTemplate(fallbackKey, "yaml") || "";
  const jsonTemplate = resolveTemplate(templateKey, "json") || resolveTemplate(fallbackKey, "json") || "";
  const snowsqlTemplate = resolveTemplate(templateKey, "snowsql") || resolveTemplate(fallbackKey, "snowsql") || "";

  // First pass: resolve with node-config placeholders
  let sql = sqlTemplate ? interpolate(sqlTemplate, placeholders) : `-- No template for: ${node.type}`;
  let python = pythonTemplate ? interpolate(pythonTemplate, placeholders) : `# No template for: ${node.type}`;
  let yaml = yamlTemplate ? interpolate(yamlTemplate, placeholders) : `# No template for: ${node.type}`;
  let json = jsonTemplate ? interpolate(jsonTemplate, placeholders) : `{"error": "No template for: ${node.type}"}`;
  let snowsql = snowsqlTemplate ? interpolate(snowsqlTemplate, placeholders) : `-- No template for: ${node.type}`;

  // Second pass: resolve pipeline variables (unmatched tokens remain as literals)
  if (pipelineVariables && Object.keys(pipelineVariables).length > 0) {
    sql = interpolateWithFallthrough(sql, pipelineVariables);
    python = interpolateWithFallthrough(python, pipelineVariables);
    yaml = interpolateWithFallthrough(yaml, pipelineVariables);
    json = interpolateWithFallthrough(json, pipelineVariables);
    snowsql = interpolateWithFallthrough(snowsql, pipelineVariables);
  }

  return { sql, python, yaml, json, snowsql };
}
```

#### New `interpolateWithFallthrough` Function

```typescript
/**
 * Replaces {{placeholder}} tokens with values from the map.
 * Unlike `interpolate`, unresolved placeholders are LEFT AS-IS (not replaced with "").
 */
function interpolateWithFallthrough(
  template: string,
  variables: Record<string, string>
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
    return variables[key] !== undefined ? variables[key] : match;
  });
}
```

### 4. Frontend: Workspace Store Integration

#### Modified `expandRunTransformationNodes`

```typescript
/**
 * Expands Run Transformation nodes and attaches pipeline variables
 * from the parent project's settings.parameters.
 */
function expandRunTransformationNodes(
  nodes: CanvasNode[],
  connections: CanvasConnection[],
  projectId: string | null
): { nodes: CanvasNode[]; connections: CanvasConnection[]; pipelineVariables: Record<string, string> } {
  // Retrieve pipeline variables from the project store
  let pipelineVariables: Record<string, string> = {};
  if (projectId) {
    const projectsStore = usePipelineProjectsStore.getState();
    const project = projectsStore.data.find((p) => p.id === projectId);
    if (project?.settings?.parameters) {
      pipelineVariables = project.settings.parameters as Record<string, string>;
    }
  }

  const expandedNodes: CanvasNode[] = [];
  const expandedConnections: CanvasConnection[] = [...connections];

  for (const node of nodes) {
    if (isRunTransformationNode(node)) {
      const resolved = resolveTransformationPipelineNodes(node);

      // Validate: only transform-type and start nodes allowed
      const invalidNodes = resolved.nodes.filter(
        (n) => n.type !== "transform" && n.type !== "transform-pipeline" && n.type !== "start"
      );
      if (invalidNodes.length > 0) {
        throw new Error(
          `Transformation pipeline contains invalid node types: ${invalidNodes.map((n) => n.type).join(", ")}. Only transform and start nodes are allowed.`
        );
      }

      expandedNodes.push(...resolved.nodes);
      expandedConnections.push(...resolved.connections);
    } else {
      expandedNodes.push(node);
    }
  }

  return { nodes: expandedNodes, connections: expandedConnections, pipelineVariables };
}
```

#### Modified `startExecution`

```typescript
startExecution: (mode) => {
  const { nodes, connections, runtimeEnvironment, projectId } = get();

  // Validate environment
  const validationResult = validateEnvironment(nodes, runtimeEnvironment);
  if (!validationResult.valid) {
    set({ validationErrors: validationResult.errors });
    return;
  }
  set({ validationErrors: [] });

  // Expand Run Transformation nodes and retrieve pipeline variables
  const expanded = expandRunTransformationNodes(nodes, connections, projectId);

  // Generate code for each node with pipeline variables
  // (pipeline variables are passed to generateFromTemplates)
  const execution = createConfigExecution(mode, expanded.nodes, expanded.connections);
  // ... rest of execution logic
}
```

## Data Models

### Backend: Settings JSONB Structure

```json
{
  "parameters": {
    "source_column": "revenue",
    "target_schema": "analytics",
    "date_column": "created_at"
  }
}
```

### Frontend: TypeScript Interfaces

```typescript
// Extends existing PipelineProject interface in pipeline-projects-store.ts
interface PipelineProjectSettings {
  parameters?: Record<string, string>;
  [key: string]: unknown;
}

// Variable Panel local state
interface VariableRow {
  id: string;        // ephemeral UI key
  name: string;
  value: string;
  error?: string;    // inline validation error
}
```

## Error Handling

| Scenario | Layer | Behavior |
|----------|-------|----------|
| Invalid variable name (non-alphanumeric) | Backend | 422 with descriptive message |
| Invalid variable name | Frontend Panel | Inline error, prevent save |
| More than 100 variables | Backend | 422 with count message |
| Pipeline contains source/destination nodes | Workspace Store | Validation error, prevent execution |
| Referenced pipeline not found | Workspace Store | Falls back to original node (existing behavior) |
| No parameters defined on project | Template Engine | Empty params object, unmatched tokens remain |
| Network error on save | Variable Panel | Toast error, preserve local state |

## Interfaces

### API Contract

```
PUT /pipeline-projects/:id
Body: {
  "settings": {
    "parameters": {
      "column_name": "revenue",
      "schema_name": "analytics"
    }
  }
}

Response 200: { "success": true, "data": { ...project, settings: { parameters: {...} } } }
Response 422: { "success": false, "message": "Invalid variable name 'foo-bar'..." }
```

### Internal Function Signatures

```typescript
// Template Engine
function generateFromTemplates(node: CanvasNode, pipelineVariables?: Record<string, string>): LanguageMap;
function interpolateWithFallthrough(template: string, variables: Record<string, string>): string;

// Workspace Store helpers
function expandRunTransformationNodes(
  nodes: CanvasNode[],
  connections: CanvasConnection[],
  projectId: string | null
): { nodes: CanvasNode[]; connections: CanvasConnection[]; pipelineVariables: Record<string, string> };

// Validation
function validateVariableName(name: string): string | null;
function validate_parameters(parameters: dict) -> None;  // Python
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Variable Storage Round-Trip

*For any* valid dictionary of pipeline variables (keys matching `[a-zA-Z0-9_]+`, values being strings, count ≤ 100), storing them in `settings.parameters` and reading them back SHALL produce an identical dictionary.

**Validates: Requirements 1.1, 1.3, 2.1, 2.2**

### Property 2: Variable Name Validation Rejects Invalid Characters

*For any* string containing at least one character outside `[a-zA-Z0-9_]`, the validation function SHALL reject it, and *for any* non-empty string composed entirely of `[a-zA-Z0-9_]` characters, the validation function SHALL accept it.

**Validates: Requirements 1.4, 2.4, 3.7**

### Property 3: Settings Merge Preserves Existing Keys

*For any* existing settings object and *any* partial settings update, the resulting settings SHALL contain all keys from the existing object that were not explicitly overwritten, plus all keys from the update.

**Validates: Requirements 2.3**

### Property 4: Template Resolution Replaces Matched Tokens

*For any* template string containing `{{variable_name}}` tokens, and *for any* pipeline variables map where the variable name exists as a key, the resolved output SHALL contain the variable's value in place of the token, and this SHALL hold across all five supported languages (SQL, Python, YAML, JSON, SnowSQL).

**Validates: Requirements 4.1, 4.4**

### Property 5: Unmatched Tokens Remain as Literals

*For any* template string containing `{{variable_name}}` tokens where the variable name does NOT exist in the pipeline variables map, the resolved output SHALL contain the original literal token `{{variable_name}}` unchanged.

**Validates: Requirements 4.2, 5.4**

### Property 6: Node-Config Placeholders Take Precedence

*For any* node whose config produces a placeholder with the same name as a pipeline variable, the resolved output SHALL use the node-config value, not the pipeline variable value.

**Validates: Requirements 4.3**

### Property 7: Transformation Pipeline Validation Rejects Non-Transform Nodes

*For any* pipeline containing at least one node whose type is not in `{"transform", "transform-pipeline", "start"}`, expansion SHALL produce a validation error and prevent execution.

**Validates: Requirements 6.1, 6.2**
