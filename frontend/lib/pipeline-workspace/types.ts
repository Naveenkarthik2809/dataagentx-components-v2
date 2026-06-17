/**
 * Pipeline Workspace — Type definitions for the visual ETL builder.
 */

// ── Node Types ──────────────────────────────────────────────────────────────

export type NodeType =
  | "source"
  | "source-table"
  | "transform"
  | "transform-pipeline"
  | "model"
  | "virtual-object"
  | "test"
  | "snapshot"
  | "exposure"
  | "semantic-model"
  | "domain-model"
  | "start"
  | "ddl"
  | "transaction"
  | "join"
  | "merge"
  | "filter"
  | "aggregate"
  | "logic"
  | "rules"
  | "import"
  | "destination"
  | "custom"
  | "table-input"
  | "multi-table-input"
  | "table-output"
  | "rewrite-table"
  | "table-update"
  | "s3-load"
  | "mapping"
  | "action"
  | "ai-parser"
  | "files"
  | "vision-model"
  | "reroute";

export type DdlSubtype = "create-table" | "alter-table" | "drop-table";

export type TransactionSubtype = "begin" | "commit" | "rollback";

export type TransformSubtype =
  | "deduplication"
  | "type-casting"
  | "null-handling"
  | "data-validation"
  | "standardization"
  | "pii-masking"
  | "filter"
  | "join"
  | "aggregate"
  | "custom-expression"
  | "mapping";

export type ConnectionSide = "left" | "right";

// ── Business Rule SQL Parser ─────────────────────────────────────────────────

export type BusinessRuleParseStatus = "ok" | "partial" | "unparseable";

export interface BusinessRuleParseResult {
  status: BusinessRuleParseStatus;
  /** Partial BusinessRulesConfig — apply only the fields present. */
  config: {
    rules?: import("@/components/pipeline-workspace/business-rules-modal").BusinessRule[];
    combinator?: "and" | "or";
    failAction?: string;
    outputColumn?: string;
  };
  parsed_count: number;
  warnings: string[];
  errors: string[];
}

export interface Position {
  x: number;
  y: number;
}

export interface CanvasNode {
  id: string;
  type: NodeType;
  label: string;
  position: Position;
  width: number;
  height: number;
  config: NodeConfig;
  selected: boolean;
}

export type NodeMode = "input-only" | "input-output" | "output-only";

export interface VirtualObjectField {
  alias: string;
  sourceTable: string;
  sourceField: string;
}

export interface VirtualObjectJoin {
  joinType: "LEFT JOIN" | "INNER JOIN" | "RIGHT JOIN" | "FULL JOIN" | "CROSS JOIN";
  fromTable: string;
  toTable: string;
  fromKey: string;
  toKey: string;
  rawSql?: string;
}

// ── Mapping Node ────────────────────────────────────────────────────────────

export interface MappingEntry {
  sourceColumn: string;
  sourceType: string;
  targetColumn: string;
  targetType: string;
}

export interface MappingConfig {
  sourceSchema?: string | null;
  targetSchema?: string | null;
  mappings: MappingEntry[];
}

// ── Node Variable Binding ───────────────────────────────────────────────────

export interface NodeVariableBinding {
  columnName: string;
  variableName: string;
}

// ── Node Configuration ──────────────────────────────────────────────────────

export interface NodeConfig {
  // Source
  connector?: string;
  subtype?: string;
  database?: string;
  schema?: string;
  table?: string;
  columns?: ColumnDef[];
  // Transform
  transformType?: TransformSubtype;
  transformConfig?: Record<string, unknown>;
  // Mapping Node
  mappingConfig?: MappingConfig;
  // Node-level variable bindings
  variableBindings?: NodeVariableBinding[];
  // Model / Target
  materialization?: "table" | "view" | "incremental" | "ephemeral";
  targetSchema?: string;
  nodeMode?: NodeMode;
  mappedColumns?: number;
  // Virtual Object
  voFields?: VirtualObjectField[];
  voJoins?: VirtualObjectJoin[];
  voSqlPreview?: string;
  // Semantic Model
  semanticModelId?: string;
  semanticModelName?: string;
  semanticModelVersion?: string;
  semanticModelEntities?: Array<{
    id: string;
    name: string;
    description: string;
    sourceTables: Array<{ name: string; databaseType: string; columnCount: number }>;
  }>;
  // Domain Model
  domainModelId?: string;
  domainModelName?: string;
  domainModelIndustry?: string;
  domainModelVersion?: string;
  domainModelEntities?: Array<{
    id: string;
    name: string;
    description: string;
    sourceTables: Array<{ name: string; databaseType: string; columnCount: number }>;
  }>;
  domainModelEvents?: Array<{
    id: string;
    name: string;
    classification: string;
    description: string;
  }>;
  domainModelRules?: Array<{
    id: string;
    name: string;
    description: string;
    priority: number;
  }>;
  domainModelSemanticModels?: Array<{
    id: string;
    name: string;
    type: string;
    description: string;
  }>;
  // Source Config Wizard
  selectedTables?: string[];
  selectedColumns?: Record<string, string[]>;
  wizardCompleted?: boolean;
  configComplete?: boolean;
  connectionAuth?: Record<string, unknown>;
  // Create Table Wizard
  createTableMode?: "select-existing" | "create-new";
  createTableWizardStage?: 1 | 2;
  createTableColumns?: ColumnDef[];
  importedFromSource?: boolean;
  sourceNodeId?: string;
  // Run Transformation
  transformationPipelineId?: string;
  // General
  description?: string;
  tags?: string[];
  code?: string;
  codeLanguage?: "sql" | "python";
  // S3 Load
  stageName?: string;
  s3Prefix?: string;
  credentialId?: string;
  encryptionType?: string;
  encryptionKey?: string;
  warehouse?: string;
  targetTable?: string;
  loadColumns?: string;
  fileType?: string;
  compression?: string;
  recordDelimiter?: string;
  fieldDelimiter?: string;
  skipHeader?: number;
  skipBlankLines?: boolean;
  dateFormat?: string;
  timeFormat?: string;
  timestampFormat?: string;
  escape?: string;
  escapeUnenclosedField?: string;
  trimSpace?: boolean;
  fieldOptionallyEnclosed?: string;
  nullIf?: string;
  errorOnColumnCountMismatch?: boolean;
  emptyFieldAsNull?: boolean;
  replaceInvalidCharacters?: boolean;
  encodingType?: string;
  onError?: string;
  sizeLimit?: number;
  purge?: boolean;
  truncateColumns?: boolean;
  force?: boolean;
  pattern?: string;
  // Create Table Wizard runtime fields
  tableName?: string;
  tableType?: string;
  tableComment?: string;
  ifNotExists?: boolean;
  primaryKeys?: string;
  clusteringKeys?: string;
  dataRetention?: string;
  tableSavedToSchema?: boolean;
  ddlRuntimeError?: string | null;
  // Status flags
  nodeConfigured?: boolean;
  _showPrefixBrowser?: boolean;
  // Filter Builder
  dataSourceFilter?: string;
  dataSourceFilterRows?: unknown[];
  // Mapping Node Config
  sourceSchemaName?: string;
  sourceTableName?: string;
  targetDatabase?: string;
  // Run Transformation Config
  stateVariables?: Array<{ key: string; value: string }>;
  stateTables?: Array<{ columns: string[]; rows: string[][] }>;
  // Business Rule Node
  ruleSet?: {
    rules: Array<{
      id: string;
      type: "rule" | "group";
      column?: string;
      operator?: string;
      value?: string;
      name?: string;
      combinator?: "and" | "or";
      children?: unknown[];
    }>;
    combinator: "and" | "or";
    failAction: string;
    outputColumn: string;
    failMessage: string;
  };
  // Generated code (persisted by forward-sync after template engine runs)
  generatedCode?: {
    sql: string;
    python: string;
    yaml: string;
    json: string;
    snowsql: string;
  };
  // Reroute Node Config
  routing_mode?: "inclusive";
  default_branch_enabled?: boolean;
  branches?: RerouteBranch[];
  // Generic action discriminator (e.g. "email-report" for custom nodes)
  action?: string;
}

export interface ColumnDef {
  name: string;
  type: string;
  nullable: boolean;
  isPii: boolean;
  description?: string;
  mapped?: boolean;
  mappedTo?: string;
  selected?: boolean;
}

export interface CanvasConnection {
  id: string;
  sourceNodeId: string;
  targetNodeId: string;
  sourceHandle: string;   // "right" for standard nodes, branch ID for reroute nodes
  targetHandle: string;   // "left" for standard nodes
}

// ── Reroute Node Types ──────────────────────────────────────────────────────

export type OperandType =
  | "column"
  | "value"
  | "function"
  | "cast"
  | "conditional"
  | "config_param"
  | "custom_code"
  | "ask_ai";

export type ComparisonOperator =
  | "eq"
  | "neq"
  | "gt"
  | "lt"
  | "gte"
  | "lte"
  | "contains"
  | "in"
  | "is_null"
  | "is_not_null";

export interface Operand {
  type: OperandType;
  value: string;
  function_name?: string;
  function_args?: string[];
  cast_type?: string;
  source_operand?: Operand;
}

export interface ConditionExpression {
  id: string;
  left_operand: Operand;
  operator: ComparisonOperator;
  right_operand: Operand | null;
}

export interface RerouteBranch {
  id: string;
  label: string;
  conditions: ConditionExpression[];
  combinator: "and" | "or";
  /** The downstream node this branch is assigned to */
  target_node_id?: string;
  /** Whether this is the fallback "Else" branch */
  is_else?: boolean;
}

export interface RerouteNodeConfig {
  routing_mode: "inclusive";
  default_branch_enabled: boolean;
  branches: RerouteBranch[];
}

// ── Transform Configs ───────────────────────────────────────────────────────

export interface DeduplicationConfig {
  column: string;
  keepStrategy: "first" | "last" | "min" | "max";
  orderBy?: string;
}

export interface TypeCastingConfig {
  column: string;
  fromType: string;
  toType: string;
}

export interface NullHandlingConfig {
  column: string;
  strategy: "static" | "mean" | "median" | "drop";
  staticValue?: string;
}

export interface DataValidationConfig {
  column: string;
  rule: "not_null" | "unique" | "regex" | "range" | "custom_sql";
  ruleValue?: string;
}

export interface PiiMaskingConfig {
  column: string;
  strategy: "full_mask" | "partial_mask" | "hash" | "tokenize";
}

export interface FilterConfig {
  column: string;
  operator: "eq" | "neq" | "gt" | "lt" | "gte" | "lte" | "contains" | "in";
  value: string;
}

export interface JoinConfig {
  joinType: "inner" | "left" | "right" | "full" | "cross";
  leftKey: string;
  rightKey: string;
}

export interface AggregateConfig {
  groupBy: string[];
  aggregations: { column: string; function: "SUM" | "COUNT" | "AVG" | "MIN" | "MAX" }[];
}

// ── Pipeline Execution ──────────────────────────────────────────────────────

export type ExecutionPhase =
  | "initialization"
  | "configuration"
  | "preparing"
  | "setting-up"
  | "starting"
  | "running"
  | "completed"
  | "failed"
  | "paused";

export type TaskStatus = "pending" | "running" | "success" | "failed" | "skipped" | "dry_run_completed";

export interface ExecutionTask {
  id: string;
  name: string;
  status: TaskStatus;
  duration?: string;
  startedAt?: string;
  log?: string;
}

export interface PipelineExecution {
  id: string;
  phase: ExecutionPhase;
  mode: "run" | "dry-run";
  tasks: ExecutionTask[];
  startedAt: string;
  completedAt?: string;
  error?: string;
}

// ── Draft ───────────────────────────────────────────────────────────────────

export interface PipelineDraft {
  id: string;
  name: string;
  nodes: CanvasNode[];
  connections: CanvasConnection[];
  savedAt: string;
  nodeCount: number;
  connectionCount: number;
  status: "draft" | "published";
}

// ── Column Mapping ──────────────────────────────────────────────────────────

export type LoadType = "append" | "overwrite" | "incremental";

export interface ColumnMapping {
  sourceColumn: string;
  sourceType: string;
  destinationColumn: string;
  destinationType: string;
  mapped: boolean;
}

// ── Database Explorer ───────────────────────────────────────────────────────

export interface DatabaseSchema {
  name: string;
  schemas: SchemaInfo[];
}

export interface SchemaInfo {
  name: string;
  tables: TableInfo[];
}

export interface TableInfo {
  name: string;
  rowCount: number;
  columns: ColumnDef[];
}

// ── Pipeline Template Mode ──────────────────────────────────────────────────

export type TemplateMode = "sql" | "python" | "hybrid";

export type ViewMode = "canvas" | "file-tree";

export type EnvironmentType = "development" | "staging" | "production";

// ── Runtime Environment ─────────────────────────────────────────────────────

export type RuntimeEnvironment = "databricks" | "snowflake" | "dataagentx-runtime";

export interface RuntimeConfig {
  type: RuntimeEnvironment;
  label: string;
  icon: string;
  supportedLanguages: TemplateMode[];
}

export const RUNTIME_CONFIGS: Record<RuntimeEnvironment, RuntimeConfig> = {
  databricks: {
    type: "databricks",
    label: "Databricks",
    icon: "database",
    supportedLanguages: ["sql"],
  },
  snowflake: {
    type: "snowflake",
    label: "Snowflake",
    icon: "ac_unit",
    supportedLanguages: ["sql"],
  },
  "dataagentx-runtime": {
    type: "dataagentx-runtime",
    label: "DataAgentX Runtime",
    icon: "memory",
    supportedLanguages: ["sql", "python"],
  },
};

// ── Environment Validation ──────────────────────────────────────────────────

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
}

export interface ValidationError {
  nodeId: string;
  nodeName: string;
  message: string;
}

// ── Config-to-Code Engine ───────────────────────────────────────────────────

export interface CodeGenerationResult {
  code: string;
  language: TemplateMode;
  fileName: string;
}

export interface CodeParseResult {
  config: Partial<NodeConfig>;
  parseErrors: string[];
}

// ── Execution Logs & Metrics ────────────────────────────────────────────────

export type LogTag = "INFO" | "SUCC" | "WARN" | "ERR" | "ERROR" | "DBT";

export interface LogLine {
  timestamp: string;
  tag: LogTag;
  message: string;
  taskId: string;
  node_id?: string;    // Node identifier from backend
  node_name?: string;  // Friendly node label from backend
}

export interface ExecutionMetrics {
  rowsExtracted: number;
  rowsTransformed: number;
  rowsLoaded: number;
  stepDurations: Array<{ step: string; durationMs: number }>;
  variableResults?: Record<string, unknown>;
}

// ── Pipeline (Full Interface) ────────────────────────────────────────────────

export type PipelineEnvironment = "DEV" | "STAGING" | "PROD";

export type PipelineType = "orchestration" | "transformation";

export type PipelineStatus = "DRAFT" | "ACTIVE" | "DEPRECATED";

/**
 * Full Pipeline interface — the canonical frontend representation of a pipeline.
 * All pipeline-related types (PipelineListItem, etc.) derive from this.
 */
export interface Pipeline {
  id: string;
  name: string;
  description?: string;
  status: PipelineStatus;
  environment: PipelineEnvironment;
  pipelineType: PipelineType;
  pipelineProjectId?: string;
  systemRuntimeId?: string;
  drafts?: PipelineDraft[];
  /** @deprecated Use pipelineProjectId instead */
  project?: string;
  /** @deprecated Use pipelineType instead */
  type?: "ETL" | "ELT" | "Ingestion" | "Transformation" | "Streaming";
  version?: string;
  runtime?: "databricks" | "snowflake" | "dataagentx";
  schedule?: string | null;
  lastRunAt?: string;
  createdAt?: string;
  owner?: string;
  successRate?: number;
  avgDuration?: string;
}

// ── Pipeline Builder Landing Page ───────────────────────────────────────────

/**
 * PipelineListItem — a lightweight subset of Pipeline used for dashboard lists.
 * Structurally derived from Pipeline via Pick, extended with display-only fields.
 */
export type PipelineListItem = Pick<
  Pipeline,
  'id' | 'name' | 'status' | 'environment' | 'pipelineType' | 'pipelineProjectId' | 'systemRuntimeId'
> & {
  lastUpdated: string;
  nodeCount: number;
  connectionCount: number;
  /** @deprecated Use pipelineProjectId instead */
  project?: string;
  /** @deprecated Use pipelineType instead */
  type?: "ETL" | "ELT" | "Ingestion" | "Transformation" | "Streaming";
  version?: string;
  runtime?: "databricks" | "snowflake" | "dataagentx";
};

export interface CreatePipelineFormData {
  name: string;
  pipelineType?: PipelineType;
  environment?: PipelineEnvironment;
  pipelineProjectId?: string;
  systemRuntimeId?: string;
  /** @deprecated Use pipelineProjectId instead */
  project?: string;
  /** @deprecated Use pipelineType instead */
  type?: "ETL" | "ELT" | "Ingestion" | "Transformation" | "Streaming";
  version?: string;
  runtime?: "databricks" | "snowflake" | "dataagentx";
}

// ── Connector & Semantic Model Definitions ──────────────────────────────────

export interface ConnectorDef {
  id: string;
  name: string;
  icon: string;
  category: "table" | "file" | "semantic-model";
}

export interface SemanticModelDef {
  id: string;
  name: string;
  version: string;
  status: "ACTIVE" | "DRAFT";
  entityCount: number;
}

// ── Sidebar ─────────────────────────────────────────────────────────────────

export type SidebarTab =
  | "source"
  | "transform"
  | "prepare"
  | "join"
  | "parse"
  | "logic"
  | "rules"
  | "report"
  | "target"
  | "source-target"
  | "semantic-models"
  | "domain-models"
  | "test"
  | "snapshot"
  | "custom"
  | "ai-transform"
  | "browse"
  | "schemas"
  | "variables";

// ── Schema Browser ──────────────────────────────────────────────────────────

export interface SchemaTreeNode {
  id: string;
  name: string;
  type: "schema" | "tables-folder" | "views-folder" | "table" | "view";
  children?: SchemaTreeNode[];
  columns?: SchemaColumn[];
}

export interface SchemaColumn {
  name: string;
  dataType: string;
}

// ── Config Schema (Dynamic Config Sidebar) ──────────────────────────────────

export type ConfigFieldType =
  | "text"
  | "number"
  | "select"
  | "multi-select"
  | "boolean"
  | "textarea"
  | "key-value-list"
  | "state-table"
  | "column-definition-list"
  | "filter-conditions"
  | "code-editor"
  | "rules-table"
  | "business-rules"
  | "transform-config"
  | "email-tags"
  | "html-textarea"
  | "connection-auth"
  | "file-browser"
  | "stage-selector";

export interface ConfigFieldValidation {
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  custom?: string;
}

export interface ConditionalVisibility {
  field: string;
  operator: "eq" | "neq" | "in" | "notIn";
  value: unknown;
}

export interface ConfigField {
  name: string;
  type: ConfigFieldType;
  label: string;
  description?: string;
  defaultValue?: unknown;
  options?: Array<{ label: string; value: string }>;
  validation?: ConfigFieldValidation;
  visibleWhen?: ConditionalVisibility;
  order: number;
  disabled?: boolean;
  /** Column definitions for rules-table field type */
  tableColumns?: Array<{
    key: string;
    label: string;
    type: "select" | "text";
    options?: Array<{ label: string; value: string }>;
    placeholder?: string;
    useUpstreamColumns?: boolean;
    visibleWhen?: { column: string; value: string | string[] };
  }>;
}

export interface NodeConfigSchema {
  nodeType: string;
  label: string;
  fields: ConfigField[];
}

// ── Node Card & Category (Add Node Sidebar) ─────────────────────────────────

export interface NodeCardMeta {
  nodeType: string;
  label: string;
  description: string;
  icon: string;
  defaultConfig: Record<string, unknown>;
}

export interface NodeCategory {
  id: string;
  label: string;
  cards: NodeCardMeta[];
}

// ── Pipeline Tabs ───────────────────────────────────────────────────────────

export interface PipelineTab {
  id: string;
  label: string;
  pipelineId: string | null;
  pipelineType: "orchestration" | "transformation";
  isActive: boolean;
  isDirty: boolean;
}

// ── Node Run Result ─────────────────────────────────────────────────────────

export interface NodeRunResult {
  columns: string[];
  rows: Record<string, unknown>[];
  rowCount: number;
  executionTimeMs: number;
  error?: string;
}

// ── Panel Sizes & Constraints ───────────────────────────────────────────────

export interface PanelSizes {
  aiChatWidth: number;
  configSidebarWidth: number;
  nodeRunDrawerHeight: number;
}

export const PANEL_CONSTRAINTS = {
  aiChat: { min: 320, max: 720 },
  configSidebar: { min: 280, max: 520 },
  nodeRunDrawer: { min: 150, max: 600 },
  topBarHeight: 48,
} as const;
