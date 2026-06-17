# Requirements Document

## Introduction

This feature introduces a Reroute Node to the DataAgentX pipeline builder. The Reroute Node evaluates multiple branch conditions against incoming data records and routes each record to all matching output branches simultaneously (inclusive routing). A default "else" branch ensures no record is lost when no conditions match. The node appears under the Logic category in the Add Node sidebar and provides a full expression builder UI for defining branch conditions, supporting Column, Value, Function, Data type cast, Conditional, Configuration Parameter, Custom Code, and Ask AI expression types.

## Glossary

- **Reroute_Node**: A pipeline canvas node of type "reroute" that evaluates branch conditions and routes records to one or more output ports based on condition matching.
- **Branch**: A named output path on the Reroute_Node consisting of a label, an ordered list of condition expressions, and a corresponding output port handle.
- **Default_Branch**: A special branch labeled "Else" that receives records not matching any user-defined branch condition. The Default_Branch has no editable condition.
- **Expression_Builder**: The UI component that constructs condition expressions for a branch, supporting Column, Value, Function, Data type cast, Conditional, Configuration Parameter, Custom Code, and Ask AI operand types.
- **Condition_Expression**: A single testable predicate composed of a left operand, an operator, and an optional right operand, used within a branch to evaluate whether a record matches.
- **Inclusive_Routing**: The routing mode where each record is evaluated against all branch conditions independently, and the record is sent to every branch whose condition evaluates to true.
- **Output_Port**: A named ReactFlow source handle on the Reroute_Node that connects to downstream nodes. Each branch maps to one output port.
- **Pipeline_Canvas**: The ReactFlow-based visual editor where users compose pipeline graphs by connecting nodes.
- **DynamicConfigSidebar**: The sidebar panel that renders node configuration forms based on the config schema returned by the backend.
- **Node_Type_Registry**: The backend database table storing node type definitions including category, config schema, and default configuration.
- **PipelineComponent**: The backend model that persists per-node executable configuration as JSONB for pipeline execution.
- **Temporal_Workflow**: The backend durable workflow engine that executes pipeline nodes and handles routing logic at runtime.

## Requirements

### Requirement 1: Reroute Node Type Registration

**User Story:** As a pipeline builder user, I want the Reroute Node available in the Add Node sidebar under the Logic category so that I can add it to my pipeline canvas.

#### Acceptance Criteria

1. THE Node_Type_Registry SHALL contain a node type definition with node_type "reroute", category "logic", label "Reroute", and a description of "Route data to multiple branches based on conditions".
2. THE Node_Type_Registry SHALL store a default configuration for the "reroute" node type that includes an empty branches array and a default_branch_enabled flag set to true.
3. WHEN the Add Node sidebar is opened, THE Pipeline_Canvas SHALL display the Reroute Node card under the Logic category with icon "alt_route".
4. WHEN the user clicks the Reroute Node card in the Add Node sidebar, THE Pipeline_Canvas SHALL place a new Reroute Node on the canvas with the default configuration.

### Requirement 2: Branch Management

**User Story:** As a pipeline builder user, I want to add, remove, and reorder branches on the Reroute Node so that I can define multiple routing paths.

#### Acceptance Criteria

1. WHEN the Reroute Node configuration panel is opened, THE DynamicConfigSidebar SHALL display a list of user-defined branches and the Default_Branch.
2. WHEN the user clicks "Add Branch", THE DynamicConfigSidebar SHALL append a new branch with an auto-generated label (e.g., "Branch 1", "Branch 2") and an empty condition list.
3. WHEN the user removes a branch, THE DynamicConfigSidebar SHALL delete the branch from the configuration and remove the corresponding Output_Port from the Reroute_Node.
4. WHEN the user reorders branches via drag-and-drop, THE DynamicConfigSidebar SHALL update the branch order in the configuration and reorder the corresponding Output_Ports on the Reroute_Node.
5. THE DynamicConfigSidebar SHALL allow the user to rename a branch label by editing an inline text field.
6. THE DynamicConfigSidebar SHALL prevent the user from removing the Default_Branch.
7. WHEN a branch is added, THE Reroute_Node SHALL create a new Output_Port with a handle ID matching the branch identifier.

### Requirement 3: Condition Expression Builder

**User Story:** As a pipeline builder user, I want a full expression builder for each branch condition so that I can define complex routing logic using columns, functions, values, and custom code.

#### Acceptance Criteria

1. WHEN the user edits a branch condition, THE Expression_Builder SHALL present operand type options: Column, Value, Function, Data type cast, Conditional, Configuration Parameter, Custom Code, and Ask AI.
2. WHEN the user selects "Column" as an operand type, THE Expression_Builder SHALL display a dropdown populated with upstream column names available to the Reroute_Node.
3. WHEN the user selects "Value" as an operand type, THE Expression_Builder SHALL display a text input for entering a literal value.
4. WHEN the user selects "Function" as an operand type, THE Expression_Builder SHALL display a searchable list of supported SQL functions with parameter inputs.
5. WHEN the user selects "Data type cast" as an operand type, THE Expression_Builder SHALL display a target data type selector and a source operand input.
6. WHEN the user selects "Custom Code" as an operand type, THE Expression_Builder SHALL display a code editor accepting a SQL expression that returns a boolean value.
7. WHEN the user selects "Ask AI" as an operand type, THE Expression_Builder SHALL display a natural language input and generate a condition expression from the AI response.
8. THE Expression_Builder SHALL provide comparison operators including equals, not equals, greater than, less than, greater than or equal to, less than or equal to, contains, in, is null, and is not null.
9. THE Expression_Builder SHALL allow combining multiple Condition_Expressions within a single branch using AND or OR logical combinators.

### Requirement 4: Inclusive Routing Evaluation

**User Story:** As a pipeline builder user, I want each record evaluated against all branch conditions independently so that a record matching multiple branches is sent to all of them.

#### Acceptance Criteria

1. WHEN a record enters the Reroute_Node during pipeline execution, THE Reroute_Node SHALL evaluate the record against every user-defined branch condition independently.
2. WHEN a record satisfies a branch condition, THE Reroute_Node SHALL route a copy of that record to the corresponding Output_Port.
3. WHEN a record satisfies multiple branch conditions simultaneously, THE Reroute_Node SHALL route copies of that record to all matching Output_Ports.
4. WHEN a record does not satisfy any user-defined branch condition, THE Reroute_Node SHALL route the record to the Default_Branch Output_Port.
5. WHEN a record satisfies at least one user-defined branch condition, THE Reroute_Node SHALL NOT route that record to the Default_Branch Output_Port.

### Requirement 5: Default Branch Behavior

**User Story:** As a pipeline builder user, I want a default "Else" branch so that unmatched records are captured and no data is silently lost.

#### Acceptance Criteria

1. THE Reroute_Node SHALL include a Default_Branch labeled "Else" as the last Output_Port on the node.
2. THE Default_Branch SHALL be present on every Reroute_Node instance and cannot be deleted by the user.
3. WHEN no user-defined branch conditions match a record, THE Reroute_Node SHALL route that record exclusively to the Default_Branch Output_Port.
4. WHEN the DynamicConfigSidebar displays the branch list, THE Default_Branch SHALL appear last with a visual distinction (e.g., muted label or "else" badge) indicating it is the fallback path.

### Requirement 6: Canvas Output Port Rendering

**User Story:** As a pipeline builder user, I want each branch to appear as a distinct output port on the Reroute Node so that I can connect each branch to different downstream nodes.

#### Acceptance Criteria

1. THE Pipeline_Canvas SHALL render one Output_Port per branch on the right side of the Reroute_Node, spaced vertically.
2. THE Pipeline_Canvas SHALL display the branch label next to each Output_Port handle.
3. WHEN the user adds or removes a branch, THE Pipeline_Canvas SHALL immediately update the Output_Ports displayed on the Reroute_Node.
4. WHEN the user connects an Output_Port to a downstream node, THE Pipeline_Canvas SHALL create a CanvasConnection with the sourceHandle set to the branch handle ID.
5. WHEN the user removes a branch that has existing downstream connections, THE Pipeline_Canvas SHALL remove those CanvasConnections.
6. THE Reroute_Node SHALL display a single input port on the left side for receiving upstream data.

### Requirement 7: Backend Configuration Persistence

**User Story:** As a pipeline builder user, I want my Reroute Node configuration saved so that branch definitions and conditions persist across sessions.

#### Acceptance Criteria

1. WHEN the user saves the pipeline, THE PipelineComponent SHALL store the Reroute_Node configuration as JSONB including the branches array, each branch's label, condition expressions, and combinator setting.
2. THE PipelineComponent config for a Reroute_Node SHALL include a "routing_mode" field set to "inclusive".
3. WHEN the pipeline is reloaded, THE Pipeline_Canvas SHALL reconstruct the Reroute_Node Output_Ports from the persisted branches configuration.
4. IF the PipelineComponent config for a Reroute_Node contains zero user-defined branches, THEN THE Reroute_Node SHALL still render the Default_Branch Output_Port.

### Requirement 8: Backend Execution Logic

**User Story:** As a pipeline operator, I want the Reroute Node to evaluate conditions and distribute records to the correct downstream nodes during pipeline execution.

#### Acceptance Criteria

1. WHEN the Temporal_Workflow reaches a Reroute_Node activity, THE Temporal_Workflow SHALL load the branch conditions from the PipelineComponent config.
2. WHEN the Temporal_Workflow processes a batch of records through the Reroute_Node, THE Temporal_Workflow SHALL evaluate each record against all branch conditions using inclusive routing logic.
3. WHEN a branch condition references a column that does not exist in the incoming record, THE Temporal_Workflow SHALL treat that condition as not satisfied for that record and log a warning.
4. WHEN the Temporal_Workflow completes routing for a batch, THE Temporal_Workflow SHALL dispatch records to downstream node activities grouped by their target Output_Port.
5. IF a branch condition contains a syntax error or invalid expression, THEN THE Temporal_Workflow SHALL fail the Reroute_Node activity with a descriptive error message identifying the problematic branch.

### Requirement 9: Pipeline Validation for Reroute Node

**User Story:** As a pipeline builder user, I want validation feedback on the Reroute Node so that I know when my configuration is incomplete before running.

#### Acceptance Criteria

1. WHEN pipeline validation runs, THE Pipeline_Canvas SHALL report a validation error if a Reroute_Node has a user-defined branch with no condition expressions.
2. WHEN pipeline validation runs, THE Pipeline_Canvas SHALL report a validation warning if any Output_Port on the Reroute_Node has no downstream connection.
3. WHEN pipeline validation runs, THE Pipeline_Canvas SHALL report a validation error if a Reroute_Node has zero user-defined branches (only the Default_Branch exists) because it serves no routing purpose.
