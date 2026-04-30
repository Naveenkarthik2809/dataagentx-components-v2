# Implementation Plan: Next-Gen Pipeline Builder

## Overview

This plan replaces the custom canvas with React Flow, extends the type system with semantic-model and domain-model node types, adds a config-to-code engine with dual sync, introduces three-environment runtime validation, and enhances the workspace with context menus, domain model browsing, and full-run logs/metrics. All data flows through Zustand stores with mock generators — no backend. The Stitch Brutalist Design System (Alabaster/Obsidian) is applied throughout.

Implementation is ordered foundationally: types and mock data first, then store extensions, React Flow integration, custom nodes/edges, UI components, engine logic, and finally wiring everything together in the page.

## Tasks

- [x] 1. Extend type system and install React Flow
  - [x] 1.1 Extend `NodeType`, `NodeConfig`, and add new types in `frontend/lib/pipeline-workspace/types.ts`
    - Add `"semantic-model"` and `"domain-model"` to the `NodeType` union
    - Add semantic model fields (`semanticModelId`, `semanticModelName`, `semanticModelVersion`, `semanticModelEntities`) to `NodeConfig`
    - Add domain model fields (`domainModelId`, `domainModelName`, `domainModelIndustry`, `domainModelVersion`, `domainModelEntities`, `domainModelEvents`, `domainModelRules`, `domainModelSemanticModels`) to `NodeConfig`
    - Add `RuntimeEnvironment` type (`"databricks" | "snowflake" | "dataagentx-runtime"`) and `RUNTIME_CONFIGS` constant
    - Add `RuntimeConfig`, `ValidationResult`, `ValidationError` interfaces
    - Add `CodeGenerationResult`, `CodeParseResult` interfaces
    - Add `LogTag`, `LogLine`, `ExecutionMetrics` types for full-run execution
    - Add `"domain-models"` to the `SidebarTab` union
    - _Requirements: 2.1, 2.6, 7.1, 7.5, 9.3, 12.4, 19.6, 19.8_

  - [x] 1.2 Install `@xyflow/react` package
    - Add `@xyflow/react` to `frontend/package.json` dependencies
    - _Requirements: 1.1_

  - [x] 1.3 Create React Flow adapter types in `frontend/components/pipeline-workspace/flow-nodes/types.ts`
    - Define `PipelineNodeData` type wrapping `CanvasNode`
    - Define `PipelineNodeProps` extending React Flow `NodeProps<PipelineNodeData>`
    - _Requirements: 1.1, 2.1_

- [x] 2. Create mock data layer
  - [x] 2.1 Create mock domain models for pipeline context in `frontend/lib/pipeline-workspace/mock/mock-domain-models.ts`
    - Generate domain model mock data using the existing `domainModels` generator from `frontend/lib/mock/generators/domain-models.ts`
    - Provide functions to get domain models by industry and by ID
    - _Requirements: 2.5, 5.4, 15.1_

  - [x] 2.2 Create mock semantic model detail data in `frontend/lib/pipeline-workspace/mock/mock-semantic-models.ts`
    - Provide `getSemanticModelDetail(id)` returning entities, source tables, and version info
    - Reuse existing `mockSemanticModels` from `pipeline-builder-mock.ts` as the list source
    - _Requirements: 4.6, 5.4_

  - [x] 2.3 Create selection-driven mock data in `frontend/lib/pipeline-workspace/mock/mock-selection-data.ts`
    - Provide `getTableColumns(database, schema, table)` returning `ColumnDef[]`
    - Provide `getSampleRows(database, schema, table)` returning `Record<string, unknown>[]`
    - Provide `getTransformPreview(config)` returning transformed sample rows
    - Use existing `mockDatabases` from `mock-data.ts` as the data source
    - _Requirements: 5.1, 5.2, 5.3, 5.5, 14.4_

  - [x] 2.4 Create mock execution data in `frontend/lib/pipeline-workspace/mock/mock-execution-data.ts`
    - Provide `generateLogs(taskId)` returning `LogLine[]` with timestamped, tag-colored entries (INFO, SUCC, WARN, ERR, DBT)
    - Provide `generateMetrics()` returning `ExecutionMetrics` with rows extracted/transformed/loaded and per-step durations
    - _Requirements: 19.6, 19.7, 19.8_

  - [x] 2.5 Create centralized mock data service in `frontend/lib/pipeline-workspace/mock/mock-data-service.ts`
    - Implement `MockDataService` interface aggregating all mock data providers
    - Wire connectors, databases, columns, sample rows, semantic models, domain models, transform previews, execution data
    - _Requirements: 5.1, 5.4, 12.3, 12.6_

- [x] 3. Extend Zustand stores
  - [x] 3.1 Extend `WorkspaceStore` in `frontend/lib/pipeline-workspace/workspace-store.ts`
    - Add `runtimeEnvironment: RuntimeEnvironment` state field (default: `"dataagentx-runtime"`)
    - Add `contextMenu` state field (nullable object with position, type, nodeId)
    - Add `executionLogs: LogLine[]`, `executionMetrics: ExecutionMetrics | null`, `logFilter: string` state fields
    - Add `setRuntimeEnvironment(env)` action
    - Add `openContextMenu(position, type, nodeId?)` and `closeContextMenu()` actions
    - Add `duplicateNode(nodeId)` action that copies node with offset position and new ID
    - Add `disconnectAllFromNode(nodeId)` action that removes all connections to/from a node
    - Add `selectAllNodes()` action
    - Add `appendLog(log)`, `setLogFilter(filter)`, `setExecutionMetrics(metrics)` actions
    - Update `startExecution` to generate logs and metrics using mock execution data for full-run mode
    - _Requirements: 7.5, 9.3, 12.1, 13.2, 13.3, 19.6, 19.7, 19.8_

- [x] 4. Create React Flow adapter layer
  - [x] 4.1 Create `frontend/lib/pipeline-workspace/react-flow-adapter.ts`
    - Implement `canvasNodesToFlowNodes(nodes: CanvasNode[]): Node<PipelineNodeData>[]` mapping each `CanvasNode` to a React Flow `Node` with the correct `type` string (e.g., `"pipelineSource"`, `"pipelineTransform"`, `"pipelineSemanticModel"`, `"pipelineDomainModel"`, etc.)
    - Implement `canvasConnectionsToFlowEdges(connections: CanvasConnection[]): Edge[]` mapping connections to React Flow edges with bezier edge type
    - Implement `flowNodeChangesToCanvasUpdates(changes: NodeChange[])` to sync React Flow position/selection changes back to `CanvasNode[]`
    - Implement `flowEdgeChangesToCanvasUpdates(changes: EdgeChange[])` to sync React Flow edge removals back to `CanvasConnection[]`
    - _Requirements: 1.1, 1.5, 1.6, 2.1_

- [x] 5. Create custom React Flow node components
  - [x] 5.1 Create base flow node components in `frontend/components/pipeline-workspace/flow-nodes/`
    - Create `source-flow-node.tsx` for `source` type with left/right handles based on `nodeMode`, icon, label, subtype label, selection ring, delete button, brutalist shadow and border-left color
    - Create `source-table-flow-node.tsx` for `source-table` type with same pattern
    - Create `transform-flow-node.tsx` for `transform` type with transform subtype icon mapping
    - Create `model-flow-node.tsx` for `model` type (target nodes)
    - Create `virtual-object-flow-node.tsx` for `virtual-object` type
    - Create `test-flow-node.tsx` for `test` type
    - Create `snapshot-flow-node.tsx` for `snapshot` type
    - Create `exposure-flow-node.tsx` for `exposure` type
    - Each node renders `<Handle>` components based on `nodeMode`, matching existing `canvas-node.tsx` styling with Stitch design tokens
    - _Requirements: 1.1, 1.4, 2.1, 11.1, 11.2, 11.3, 11.4_

  - [x] 5.2 Create semantic model and domain model flow nodes
    - Create `semantic-model-flow-node.tsx` with distinct visual style (unique border color, icon)
    - Create `domain-model-flow-node.tsx` with distinct visual style (unique border color, icon)
    - Both render handles, label, entity count badge, and brutalist styling
    - _Requirements: 2.2, 2.3, 2.6, 11.1, 11.4_

- [x] 6. Create custom React Flow edge component
  - [x] 6.1 Create `frontend/components/pipeline-workspace/flow-edges/pipeline-edge.tsx`
    - Render curved bezier path with directional arrow marker
    - Highlight edge when source or target node is selected
    - Provide invisible wider hit area for click-to-delete
    - Use Stitch design tokens for colors (outline-variant default, primary when highlighted)
    - _Requirements: 1.6, 11.1_

- [x] 7. Build React Flow canvas component
  - [x] 7.1 Create `frontend/components/pipeline-workspace/react-flow-canvas.tsx`
    - Render `<ReactFlow>` with controlled nodes/edges derived from `WorkspaceStore` via the adapter
    - Register all 10 custom node types in `nodeTypes` map
    - Register custom edge type in `edgeTypes` map
    - Handle `onNodesChange` to sync position/selection changes back to store
    - Handle `onEdgesChange` to sync edge removals back to store
    - Handle `onConnect` with cycle detection (preserve existing `wouldCreateCycle` logic)
    - Implement `onDrop` for drag-from-palette (convert screen coords to canvas coords using `screenToFlowPosition`)
    - Render `<MiniMap>`, `<Controls>`, `<Background>` from `@xyflow/react`
    - Support toggleable minimap via `showMinimap` store state
    - Handle `onNodeContextMenu` and `onPaneContextMenu` to open context menu via store
    - Support multi-select via shift-click and box selection (React Flow built-in)
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 1.10_

- [x] 8. Build context menu component
  - [x] 8.1 Create `frontend/components/pipeline-workspace/context-menu.tsx`
    - Render portal-based absolutely positioned div at click coordinates
    - For node context menu: show Configure, Duplicate, Delete, Disconnect All, View Code options
    - For canvas context menu: show Add Source Node, Add Transform Node, Add Target Node, Paste, Select All, Reset View options
    - Wire Configure to `toggleInspector(nodeId)`
    - Wire Duplicate to `duplicateNode(nodeId)`
    - Wire Delete to `removeNode(nodeId)`
    - Wire Disconnect All to `disconnectAllFromNode(nodeId)`
    - Wire Select All to `selectAllNodes()`
    - Close menu on click outside or Escape key
    - Apply Stitch design tokens (surface-container-lowest background, outline-variant border, brutalist-soft shadow)
    - _Requirements: 1.9, 1.10, 13.1, 13.2, 13.3, 13.4, 13.5, 11.1_

- [x] 9. Extend node palette with domain models
  - [x] 9.1 Update `SidebarTab` handling in `frontend/components/pipeline-workspace/node-sidebar.tsx`
    - Add `"domain-models"` tab rendering the new `DomainModelsPicker` component
    - Update tab titles map with "Domain Models" entry
    - _Requirements: 3.1, 15.1_

  - [x] 9.2 Create `frontend/components/pipeline-workspace/domain-models-picker.tsx`
    - List domain models from mock data service
    - Filter by `IndustryCategory` via dropdown
    - Search by name via text input
    - Each item is draggable onto the canvas (set `node-type` and `node-label` in `dataTransfer`)
    - Display: name, industry badge, entity count, version
    - Apply Stitch design tokens
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 15.1, 15.2, 15.3, 11.1_

  - [x] 9.3 Update `WorkspaceTopBar` in `frontend/components/pipeline-workspace/workspace-topbar.tsx`
    - Add "Domain Models" button to the node-type toolbar row
    - Map it to the `"domain-models"` sidebar tab
    - _Requirements: 3.1, 15.1_

- [x] 10. Add runtime environment selector to topbar
  - [x] 10.1 Update `WorkspaceTopBar` to add runtime environment selector
    - Replace the disabled environment selector with a functional `RuntimeEnvironment` dropdown
    - Show three options: Databricks, Snowflake, DataAgentX Runtime with icons
    - Wire to `setRuntimeEnvironment` store action
    - When Databricks or Snowflake is selected, set `templateMode` to `"sql"` and disable Python toggle
    - When DataAgentX Runtime is selected, allow both SQL and Python
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 11.1_

- [x] 11. Extend inspector panel for new node types
  - [x] 11.1 Update `frontend/components/pipeline-workspace/inspector-panel.tsx` for semantic-model nodes
    - When `inspectorNodeId` points to a `semantic-model` node, display entities, source tables, and version info from mock data
    - Show entity list with name, description, and source table count
    - Show source tables with database type and column count
    - _Requirements: 4.1, 4.6, 5.4_

  - [x] 11.2 Update `frontend/components/pipeline-workspace/inspector-panel.tsx` for domain-model nodes
    - When `inspectorNodeId` points to a `domain-model` node, display entities (with source tables), events (with trigger logic), rules (with conditions), and semantic models
    - Organize as collapsible sections
    - _Requirements: 4.1, 4.7, 5.4, 15.4_

  - [x] 11.3 Add selection-driven data preview to source node inspector
    - When inspector is open for a source or source-table node, show a data preview section with sample rows from `MockDataService.getSampleRows()`
    - Update preview when user changes table selection
    - _Requirements: 4.3, 4.4, 5.2, 5.5, 14.4_

- [x] 12. Implement config-to-code engine
  - [x] 12.1 Create `frontend/lib/pipeline-workspace/config-code-engine.ts`
    - Implement `generateCode(node: CanvasNode, mode: TemplateMode): CodeGenerationResult` pure function
    - Generate SQL code for source-table, transform, model, and exposure node types based on node config
    - Generate Python code for applicable node types when mode is `"python"`
    - Implement `parseCode(code: string, language: TemplateMode): CodeParseResult` pure function that extracts node config from code
    - Ensure round-trip: `parseCode(generateCode(node, mode).code, mode).config` produces equivalent config
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.7_

- [x] 13. Implement environment validator
  - [x] 13.1 Create `frontend/lib/pipeline-workspace/environment-validator.ts`
    - Implement `validateEnvironment(nodes: CanvasNode[], runtime: RuntimeEnvironment): ValidationResult` pure function
    - If runtime is `"databricks"` or `"snowflake"` and any node has `codeLanguage === "python"`, return `{ valid: false, errors: [...] }` listing each incompatible node by name
    - If runtime is `"dataagentx-runtime"`, always return `{ valid: true, errors: [] }`
    - Validation must complete before any execution phase begins
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6_

- [x] 14. Wire environment validation into execution flow
  - [x] 14.1 Update `startExecution` in `WorkspaceStore` to call `validateEnvironment` before execution
    - If validation fails, display error with list of incompatible nodes (use toast or inline error)
    - Block execution if validation fails
    - If validation passes, proceed with existing execution flow
    - _Requirements: 8.1, 8.6, 9.1, 9.2_

- [x] 15. Enhance pipeline runner for full-run mode
  - [x] 15.1 Update `frontend/components/pipeline-workspace/pipeline-runner.tsx` with logs tab
    - Add a "Live Logs" tab visible in full-run mode
    - Display timestamped log lines with tag-based color coding (INFO=blue, SUCC=green, WARN=amber, ERR=red, DBT=purple)
    - Add log filter input that filters displayed lines by message content or tag
    - Auto-scroll to latest log entry
    - _Requirements: 19.1, 19.6, 19.7_

  - [x] 15.2 Update pipeline runner with metrics tab
    - Add a "Metrics" tab visible in full-run mode
    - Display rows extracted, rows transformed, rows loaded
    - Display per-step duration breakdown
    - _Requirements: 19.8_

  - [x] 15.3 Update pipeline runner header controls
    - Display execution identifier in runner header
    - Add mode indicator ("Dry Run" or "Full Run")
    - Add controls: close, collapse, expand, stop, re-run
    - Ensure keyboard-accessible resize via arrow keys on drag handle
    - _Requirements: 18.1, 18.6, 18.10, 19.1, 19.10_

- [x] 16. Wire config-to-code dual sync into UI
  - [x] 16.1 Integrate code generation into inspector Code tab
    - When Code tab is active, call `generateCode(node, templateMode)` to produce the displayed code
    - Update generated code when node config changes in the inspector
    - Respect runtime environment: disable Python toggle when Databricks/Snowflake is selected
    - _Requirements: 6.1, 6.4, 7.2, 7.3, 7.4_

  - [x] 16.2 Integrate code parsing into file tree view
    - When a user edits a generated code file in the file tree view, call `parseCode()` and update the corresponding node config in the store
    - _Requirements: 6.5_

  - [x] 16.3 Update file tree view to display auto-generated files
    - Ensure all auto-generated code files are listed organized by node type and pipeline structure
    - _Requirements: 6.6, 10.5_

- [x] 17. Wire page layout and integrate all components
  - [x] 17.1 Update `frontend/app/(authenticated)/pipelines/builder/page.tsx`
    - Replace `PipelineCanvas` import with `ReactFlowCanvas`
    - Import and render `ContextMenu` component
    - Ensure `NodeSidebar` is positioned correctly alongside the canvas (not overlapping inspector)
    - Preserve all existing component integrations: `WorkspaceTopBar`, `InspectorPanel`, `FileTreeView`, `PipelineRunner`, `DestinationSelector`, `ColumnMapper`, `OnboardingOverlay`, `NodeSidebar`
    - _Requirements: 1.1, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 10.9, 10.10_

  - [x] 17.2 Ensure sidebar/inspector mutual exclusion
    - When Node_Palette (sidebar) opens, close the Node_Inspector
    - When Node_Inspector opens, close the sidebar
    - _Requirements: 3.5_

- [x] 18. Verify existing feature preservation
  - [x] 18.1 Verify pipeline list management works end-to-end
    - Confirm creating, opening, deleting, and switching pipelines via `PipelineBuilderStore` still functions
    - Confirm per-pipeline canvas state persistence when switching between pipelines
    - _Requirements: 10.1, 10.8_

  - [x] 18.2 Verify preserved components render correctly
    - Confirm onboarding overlay and template selection flow works
    - Confirm column mapping drawer opens, maps columns, toggles, applies/cancels correctly
    - Confirm destination selector opens and configures target destinations
    - Confirm file tree view navigates from Code tab to corresponding file
    - Confirm transformation builder configures all transform subtypes
    - Confirm source connector picker, target connector picker, and semantic models picker work in sidebar
    - Confirm virtual object builder: field mapping, join configuration, SQL preview generation
    - Confirm pipeline runner: dry-run and full-run modes, phase progression, task tracking, elapsed time, collapsible panel, stop execution
    - _Requirements: 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.9, 10.10_

- [x] 19. Stitch design system compliance pass
  - [x] 19.1 Audit all new components for Stitch Brutalist Design System compliance
    - Verify all new components use CSS custom property tokens from `globals.css` for colors, shadows, fonts
    - Verify Alabaster tokens for light mode and Obsidian tokens for dark mode
    - Verify Space Grotesk for headlines, Manrope for body/labels, JetBrains Mono for code
    - Verify brutalist shadow tokens on elevated elements (buttons, panels, nodes)
    - Verify unique component names that don't duplicate external reference screenshot names
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5_

- [x] 20. Domain model node connectivity and source/target drawers
  - [x] 20.1 Ensure domain model nodes are connectable
    - Verify `Domain_Model_Node` can connect to transform, target, and other node types via standard edges
    - Ensure connection validation (cycle detection, node mode constraints) applies to domain model nodes
    - _Requirements: 15.5_

  - [x] 20.2 Verify source and target node drawers
    - Confirm source node inspector shows available connection sources organized by category (table, file, semantic model)
    - Confirm database tree browser shows databases, schemas, tables with row counts
    - Confirm target node inspector shows available target destinations
    - _Requirements: 14.1, 14.2, 14.3, 14.5_

## Notes

- Each task references specific requirements for traceability
- All existing components (column-mapper, destination-selector, file-tree-view, transformation-builder, source-connector-picker, target-connector-picker, semantic-models-picker, onboarding-overlay, builder-landing-page, pipeline-runner) are preserved — only the canvas and canvas-node are replaced
- React Flow's `@xyflow/react` package provides built-in pan, zoom, minimap, controls, background, multi-select, and box selection
