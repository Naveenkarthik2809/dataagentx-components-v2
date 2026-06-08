# Requirements Document

## Introduction

The AI Orchestration Layer ("Asithec Layer") transforms DataAgentX from a traditional CRUD-driven platform into an agent-driven system where all user interactions flow through AI agents. Users submit natural-language prompts, a LangGraph-based workflow orchestrates specialized LangChain agents, and the frontend receives structured delta updates via streaming (AG-UI protocol over SSE). This eliminates manual CRUD interaction — the agent controls all UI state changes for connectors, runtimes, components, pipelines, and comments.

## Glossary

- **Orchestrator**: The LangGraph-based stateful graph engine that coordinates the execution of specialized agents, manages workflow state, and routes user intents to appropriate agent nodes
- **Specialized_Agent**: A LangChain-built agent with dedicated tools, memory, and chains focused on a single domain (e.g., Connector_Agent, Pipeline_Agent, Runtime_Agent, Component_Agent, Comment_Agent)
- **Agent_Factory**: The registry-based factory (extending the existing `AgentServiceBase` / `@register_agent_service` pattern) that dynamically creates, manages, and provides Specialized_Agent instances with concurrency support
- **Delta_Event**: A structured JSON payload describing a discrete UI state change (create, update, delete, patch) that the frontend applies reactively without full re-render
- **AG_UI_Protocol**: The Agent-UI communication protocol providing structured lifecycle events, state patches, and tool call signals over Server-Sent Events (SSE)
- **Session**: A stateful conversation context between a user and the Orchestrator, scoped to a workspace, persisting message history and graph checkpoint state
- **Graph_Checkpoint**: A serialized snapshot of the LangGraph workflow state at a given step, enabling resume, replay, and branching of agent execution
- **Tool_Executor**: The component that executes MCP-style tool calls (HTTP endpoints with auth and input schemas) on behalf of a Specialized_Agent, using the existing Tool model
- **Stream_Channel**: The SSE connection between backend and frontend that carries Delta_Events and lifecycle signals for a given Session
- **Intent_Router**: The initial LangGraph node that classifies user prompts and routes them to the appropriate Specialized_Agent or sub-graph
- **Platform_Domain**: One of the five managed entity layers — Connectors, Runtimes, Components, Pipelines, Comments — that agents operate on

## Requirements

### Requirement 1: LangGraph Orchestrator Initialization

**User Story:** As a platform operator, I want the LangGraph orchestrator to initialize as a stateful graph with checkpoint persistence, so that agent workflows survive restarts and can be resumed.

#### Acceptance Criteria

1. WHEN the FastAPI application starts, THE Orchestrator SHALL compile a LangGraph StateGraph with all registered agent nodes and transition edges
2. WHEN a new Session is created, THE Orchestrator SHALL initialize a graph checkpoint store backed by PostgreSQL
3. THE Orchestrator SHALL persist Graph_Checkpoints after each node execution so that workflows can be resumed from the last completed step
4. IF the Orchestrator fails to compile the graph due to missing agent registrations, THEN THE Orchestrator SHALL raise a startup error with a descriptive message listing unregistered agents
5. THE Orchestrator SHALL support concurrent Session execution with independent graph state per Session

### Requirement 2: Intent Classification and Routing

**User Story:** As a user, I want my natural-language prompts to be automatically routed to the correct specialized agent, so that I can interact with any platform domain through a single chat interface.

#### Acceptance Criteria

1. WHEN a user submits a prompt, THE Intent_Router SHALL classify the intent into one of the Platform_Domains (Connectors, Runtimes, Components, Pipelines, Comments) or a meta-intent (help, clarification, multi-step)
2. WHEN intent classification confidence is below 0.7, THE Intent_Router SHALL ask the user a clarifying question before routing
3. WHEN a prompt requires actions across multiple Platform_Domains, THE Intent_Router SHALL decompose it into an ordered sequence of sub-tasks and route each to the appropriate Specialized_Agent
4. THE Intent_Router SHALL include the classified intent and confidence score in the Delta_Event stream as a lifecycle signal
5. IF the Intent_Router cannot classify a prompt into any known domain, THEN THE Intent_Router SHALL respond with a helpful message listing available capabilities

### Requirement 3: Specialized Agent Creation via Factory

**User Story:** As a developer, I want specialized agents to be created and managed through a factory pattern with dynamic registration, so that new agent types can be added without modifying orchestration code.

#### Acceptance Criteria

1. THE Agent_Factory SHALL extend the existing `@register_agent_service` decorator pattern to support LangChain-based Specialized_Agent registration
2. WHEN the Orchestrator requests a Specialized_Agent by domain type, THE Agent_Factory SHALL return a fully configured LangChain agent with appropriate tools, prompts, and memory
3. THE Agent_Factory SHALL support concurrent instantiation of multiple Specialized_Agent instances without shared mutable state
4. WHEN a Specialized_Agent is registered, THE Agent_Factory SHALL validate that the agent implements the required interface (run, stream, tool_call methods)
5. THE Agent_Factory SHALL maintain a registry of available Specialized_Agent types queryable at runtime
6. IF a requested agent type is not registered, THEN THE Agent_Factory SHALL return a descriptive error identifying the unknown type and listing available types

### Requirement 4: Connector Agent

**User Story:** As a user, I want to manage data source connectors entirely through natural language, so that I can create, configure, test, and delete connectors without navigating forms.

#### Acceptance Criteria

1. WHEN a user requests connector creation, THE Connector_Agent SHALL gather required parameters through conversational prompts and create the connector via the existing ConnectorService
2. WHEN a user requests connector testing, THE Connector_Agent SHALL execute a connection test and stream the result (success or failure details) as Delta_Events
3. WHEN a user requests listing connectors, THE Connector_Agent SHALL query the workspace-scoped connectors and stream a structured list as a Delta_Event
4. THE Connector_Agent SHALL enforce workspace_id scoping for all connector operations, using the authenticated user's workspace context
5. IF connector creation fails due to invalid credentials, THEN THE Connector_Agent SHALL provide a specific error message identifying which credential field is invalid

### Requirement 5: Runtime Agent

**User Story:** As a user, I want to manage runtime environments (Snowflake, Databricks) through conversational interaction, so that I can provision and configure execution targets without manual setup.

#### Acceptance Criteria

1. WHEN a user requests runtime configuration, THE Runtime_Agent SHALL collect required connection parameters and create or update the runtime via existing RuntimeService
2. WHEN a user requests runtime health check, THE Runtime_Agent SHALL execute a connectivity test against the target platform and stream diagnostics as Delta_Events
3. THE Runtime_Agent SHALL validate runtime credentials using the existing Fernet-encrypted credential storage before attempting connections
4. IF a runtime connection test fails, THEN THE Runtime_Agent SHALL return a diagnostic message including the error category (network, auth, permissions) and suggested remediation

### Requirement 6: Component Agent

**User Story:** As a user, I want to create and configure pipeline components (SQL, Python, mapping nodes) through natural language, so that I can build transformation logic conversationally.

#### Acceptance Criteria

1. WHEN a user describes a data transformation in natural language, THE Component_Agent SHALL generate the appropriate component type (SQL node, Python node, or mapping node) with code
2. WHEN a user requests component modification, THE Component_Agent SHALL update the component configuration and stream the updated code as a Delta_Event
3. THE Component_Agent SHALL use the existing code generation service (LLM-backed) to produce SQL or Python code from natural-language descriptions
4. WHEN a user requests component validation, THE Component_Agent SHALL perform syntax checking (via sqlglot for SQL, AST parsing for Python) and stream validation results
5. IF code generation produces invalid syntax, THEN THE Component_Agent SHALL retry generation with refined prompts up to 3 times before reporting failure

### Requirement 7: Pipeline Agent

**User Story:** As a user, I want to build, modify, and execute pipelines entirely through conversation, so that I can orchestrate complex data workflows without using the visual builder manually.

#### Acceptance Criteria

1. WHEN a user describes a pipeline workflow, THE Pipeline_Agent SHALL create a pipeline with appropriate nodes and edges, storing it via the existing PipelineService
2. WHEN a user requests pipeline execution, THE Pipeline_Agent SHALL trigger a Temporal workflow via the existing pipeline extraction system and stream execution progress as Delta_Events
3. WHEN a user requests pipeline modification (add/remove/reorder nodes), THE Pipeline_Agent SHALL update the pipeline graph topology and stream the structural Delta_Events to update the React Flow canvas
4. THE Pipeline_Agent SHALL validate pipeline topology (DAG acyclicity, required connections) before persisting changes
5. IF pipeline execution fails, THEN THE Pipeline_Agent SHALL query the Temporal workflow status, retrieve error details, and stream a diagnostic summary to the user

### Requirement 8: Comment Agent

**User Story:** As a user, I want to add, edit, and review comments on pipeline components and runs through conversation, so that I can document decisions and collaborate without switching contexts.

#### Acceptance Criteria

1. WHEN a user requests adding a comment to a component or run, THE Comment_Agent SHALL create the comment record and stream a confirmation Delta_Event
2. WHEN a user requests viewing comments for a resource, THE Comment_Agent SHALL retrieve workspace-scoped comments and stream them as structured Delta_Events
3. THE Comment_Agent SHALL associate comments with the correct resource (component_id, pipeline_id, or run_id) based on conversational context
4. IF the referenced resource does not exist, THEN THE Comment_Agent SHALL inform the user that the target resource was not found

### Requirement 9: Streaming Delta Updates via AG-UI Protocol

**User Story:** As a frontend developer, I want the agent to stream structured delta events over SSE following the AG-UI protocol, so that the React frontend can apply incremental UI updates without full re-renders.

#### Acceptance Criteria

1. THE Stream_Channel SHALL deliver Delta_Events as Server-Sent Events using the existing `sse-starlette` dependency
2. WHEN a Specialized_Agent performs a state-changing operation, THE Orchestrator SHALL emit a Delta_Event containing the event type (create, update, delete, patch), target entity, entity ID, and changed fields
3. THE Stream_Channel SHALL emit lifecycle events: `run_started`, `step_started`, `step_completed`, `tool_call_started`, `tool_call_completed`, `run_completed`, `run_error`
4. WHEN the SSE connection drops, THE Stream_Channel SHALL support reconnection with a `Last-Event-ID` header to resume from the last received event
5. THE Delta_Event payload SHALL conform to a versioned JSON schema (v1) with fields: `event_id`, `event_type`, `timestamp`, `entity_type`, `entity_id`, `delta` (partial JSON patch), and `metadata`
6. THE Orchestrator SHALL buffer Delta_Events for up to 30 seconds when the client is disconnected, replaying them upon reconnection

### Requirement 10: Session Management and State Persistence

**User Story:** As a user, I want my conversation context to persist across page refreshes and reconnections, so that I can continue multi-step workflows without repeating instructions.

#### Acceptance Criteria

1. WHEN a user opens the agent chat, THE Session SHALL be created or resumed based on the user's workspace_id and an optional session_id parameter
2. THE Session SHALL persist message history (user prompts and agent responses) in PostgreSQL scoped to workspace_id and user_id
3. THE Session SHALL store LangGraph checkpoint state so that interrupted workflows can resume from the last completed node
4. WHEN a Session is idle for more than 30 minutes, THE Orchestrator SHALL mark it as inactive but retain state for 24 hours before cleanup
5. THE Session SHALL isolate state between concurrent users in the same workspace — each user maintains an independent Session

### Requirement 11: Authentication and Multi-Tenancy Integration

**User Story:** As a platform operator, I want the AI orchestration layer to respect the existing Keycloak authentication and workspace-based multi-tenancy, so that agents operate within security boundaries.

#### Acceptance Criteria

1. WHEN a user initiates an agent session, THE Orchestrator SHALL validate the JWT token using the existing `get_current_user` dependency and extract workspace_id
2. THE Orchestrator SHALL pass workspace_id to all Specialized_Agents, ensuring every database query and service call is scoped to the authenticated tenant
3. WHEN the JWT token expires during an active Stream_Channel, THE Orchestrator SHALL emit a `token_expired` lifecycle event and pause processing until a refreshed token is provided
4. THE Orchestrator SHALL support token delivery via query parameter (`?token=<jwt>`) for SSE connections, using the existing auth dependency pattern
5. IF a user attempts to access resources outside their workspace scope, THEN THE Orchestrator SHALL reject the operation and stream an authorization error Delta_Event

### Requirement 12: Error Handling and Recovery

**User Story:** As a user, I want the agent to handle errors gracefully and recover when possible, so that my workflow is not completely lost when something goes wrong.

#### Acceptance Criteria

1. WHEN a Specialized_Agent encounters a transient error (network timeout, rate limit), THE Orchestrator SHALL retry the failed step up to 3 times with exponential backoff (1s, 2s, 4s)
2. WHEN a Specialized_Agent encounters a permanent error (invalid input, resource not found), THE Orchestrator SHALL stream a descriptive error Delta_Event and offer the user corrective options
3. IF the LangGraph execution enters an unrecoverable state, THEN THE Orchestrator SHALL checkpoint the current state, emit a `run_error` lifecycle event, and provide the user an option to restart from the last successful step
4. THE Orchestrator SHALL log all errors with correlation IDs (session_id, step_id, agent_type) to the existing audit log system
5. WHEN an LLM provider returns a rate-limit response (429), THE Orchestrator SHALL queue the request and retry after the provider-specified wait period

### Requirement 13: Agent Tool Execution

**User Story:** As a specialized agent, I want to execute MCP-style tools (HTTP endpoints with schemas) registered in the platform, so that I can perform actions against external systems.

#### Acceptance Criteria

1. WHEN a Specialized_Agent invokes a tool, THE Tool_Executor SHALL resolve the tool definition from the existing Tool model (endpoint, auth, input_schema, timeout_ms)
2. THE Tool_Executor SHALL validate tool call arguments against the tool's `input_schema` before execution
3. WHEN a tool call completes, THE Tool_Executor SHALL record the execution in the existing AgentWebhookDelivery table with status, duration, and response
4. THE Tool_Executor SHALL respect the configured `timeout_ms` per tool and abort execution if the timeout is exceeded
5. IF a tool call fails after maximum retries, THEN THE Tool_Executor SHALL return a structured error to the Specialized_Agent with the failure reason and HTTP status code
6. THE Tool_Executor SHALL emit `tool_call_started` and `tool_call_completed` lifecycle events on the Stream_Channel for each execution

### Requirement 14: LLM Provider Integration

**User Story:** As a platform operator, I want the orchestration layer to use the existing AI model registry to select and invoke LLM providers, so that agent behavior is configurable per workspace.

#### Acceptance Criteria

1. WHEN a Specialized_Agent requires LLM inference, THE Orchestrator SHALL resolve the model configuration from the existing AiModel registry based on the agent's configured `model_name` and `model_provider`
2. THE Orchestrator SHALL pass model parameters (temperature, max_tokens, top_p) from the agent's `config` JSONB field to the LLM provider
3. WHEN multiple LLM providers are available, THE Orchestrator SHALL support fallback — if the primary provider returns an error, attempt the next configured provider
4. THE Orchestrator SHALL track token usage per Session and emit usage metadata in lifecycle events for cost monitoring

### Requirement 15: Frontend Agent Chat Integration

**User Story:** As a frontend developer, I want a well-defined SSE endpoint and event schema, so that the existing agent-chat-store can be wired to real agent interactions.

#### Acceptance Criteria

1. THE Orchestrator SHALL expose a POST endpoint (`/api/v1/agent/chat`) that accepts a prompt message and returns a Stream_Channel (SSE response)
2. THE Orchestrator SHALL expose a GET endpoint (`/api/v1/agent/stream/{session_id}`) for reconnecting to an active Session's Stream_Channel
3. WHEN the frontend sends a prompt, THE Orchestrator SHALL immediately emit a `run_started` event followed by progressive Delta_Events as the agent processes
4. THE Stream_Channel SHALL include a `text_delta` event type for streaming partial text responses token-by-token to the chat UI
5. THE Orchestrator SHALL expose a GET endpoint (`/api/v1/agent/sessions`) to list active and recent Sessions for the authenticated user within the workspace

### Requirement 16: Observability and Audit

**User Story:** As a platform operator, I want full observability into agent execution, so that I can debug issues, track costs, and audit agent actions.

#### Acceptance Criteria

1. THE Orchestrator SHALL emit structured logs with correlation fields (session_id, workspace_id, agent_type, step_name) for every graph node execution
2. WHEN a Specialized_Agent performs a state-changing operation, THE Orchestrator SHALL record an entry in the existing audit_logs table with the action, entity, and actor
3. THE Orchestrator SHALL track and expose per-session metrics: total LLM tokens consumed, tool calls made, steps executed, and total latency
4. THE Orchestrator SHALL record the full LangGraph execution trace (nodes visited, edges taken, checkpoints) for debugging and replay purposes
