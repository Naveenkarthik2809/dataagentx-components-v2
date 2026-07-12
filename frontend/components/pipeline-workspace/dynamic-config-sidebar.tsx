"use client";

import React, { useMemo, useEffect, useState } from "react";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { usePipelineComponentsStore } from "@/stores/pipeline-components-store";
import { usePipelineNodeTypesStore } from "@/stores/pipeline-node-types-store";
import { useFileSyncStore } from "@/stores/file-sync-store";
import type { ConfigField, NodeConfig } from "@/lib/pipeline-workspace/types";
import {
  getRuntimeDatabases,
  getRuntimeSchemas,
  getRuntimeTables,
} from "@/lib/pipeline-workspace/mock/node-configs-mock";
import { apiClient } from "@/lib/api/client";
import { useSchemaDiscoveryStore } from "@/stores/schema-discovery-store";
import { CreateTableWizard } from "@/components/pipeline-workspace/create-table-wizard";
import { MappingNodeConfig } from "@/components/pipeline-workspace/mapping-node-config";
import { RunTransformationConfig } from "@/components/pipeline-workspace/run-transformation-config";
import { SourceConfigWizard } from "@/components/pipeline-workspace/source-config-wizard";
import { S3LoadSidebar } from "@/components/pipeline-workspace/s3-load-sidebar";
import { EmailReportConfig } from "@/components/pipeline-workspace/email-report-config";
import { SendEmailConfig } from "@/components/pipeline-workspace/send-email-config";
import { WebhookPostConfig } from "@/components/pipeline-workspace/webhook-post-config";
import { NodeVariablePanel } from "@/components/pipeline-workspace/node-variable-panel";
import type { FilterConditionRow } from "@/components/pipeline-workspace/filter-conditions-modal";
import type { RulesTableRow } from "@/components/pipeline-workspace/rules-table-modal";
import type { BusinessRulesConfig } from "@/components/pipeline-workspace/business-rules-modal";
import { generateCodeFromApi } from "@/lib/api/code-generation";
import type { EditorLanguage } from "@/components/ui/code-editor";
import { Icon } from "@/components/ui/icon";

import {
  resolveUpstreamColumns,
  evaluateVisibility,
} from "./config-sidebar/helpers";

import { RerouteConditionsModal } from "./reroute-conditions-modal";
import type { RerouteNodeConfig } from "@/lib/pipeline-workspace/types";

import {
  TextField,
  NumberField,
  SelectField,
  MultiSelectField,
  BooleanField,
  TextareaField,
  ColumnDefinitionListField,
  KeyValueListField,
  StateTableField,
  FilterConditionsField,
  CodeEditorField,
  RulesTableField,
  BusinessRulesField,
  TransformConfigField,
} from "./config-sidebar/field-components";
import type { StateTableValue } from "./config-sidebar/field-components";

import {
  EmailTagsField,
  HtmlTextareaField,
  ConnectionAuthField,
  FileBrowserField,
  StageSelectorField,
} from "./config-sidebar/dynamic-field-types";

import {
  TableOutputConfig,
  RewriteTableConfig,
  TableUpdateConfig,
  TableInputConfig,
  MultiTableInputConfig,
  ConnectionAuthSection,
} from "./config-sidebar/node-configs";

// Summary components are available via ./config-sidebar/index.ts barrel export
// for consumers that need them (e.g. GenericNodeSummary, BridgeNodeConfigSummary)

// ── Backend Field Type Normalization ────────────────────────────────────────

/**
 * Normalizes backend field schemas to frontend-compatible field types.
 * The backend may return generic types like "string" or "array" that need
 * mapping to the frontend's specific field renderers.
 */
function normalizeFieldType(field: ConfigField): ConfigField {
  // Cast to any to handle backend fields that don't yet conform to ConfigField
  const raw = field as any;
  const { name } = raw;
  const rawType: string = raw.type;
  let normalized: any = { ...raw };

  // Normalize "required" from top-level to validation.required
  if (raw.required != null && !raw.validation) {
    normalized = { ...normalized, validation: { required: raw.required } };
  }

  // Normalize "default" to "defaultValue"
  if (raw.default != null && normalized.defaultValue == null) {
    normalized = { ...normalized, defaultValue: raw.default };
  }

  // Ensure order is set (default to 99 for fields without explicit order)
  if (normalized.order == null) {
    normalized = { ...normalized, order: 99 };
  }

  // Normalize options: plain strings → { label, value } objects
  if (normalized.options && Array.isArray(normalized.options) && normalized.options.length > 0) {
    const first = normalized.options[0];
    if (typeof first === "string") {
      normalized = {
        ...normalized,
        options: (normalized.options as string[]).map((o: string) => ({
          label: o.charAt(0).toUpperCase() + o.slice(1),
          value: o,
        })),
      };
    }
  }

  // Custom field types — pass through without further normalization
  const CUSTOM_FIELD_TYPES = new Set([
    "email-tags", "html-textarea", "connection-auth",
    "file-browser", "stage-selector",
  ]);
  if (CUSTOM_FIELD_TYPES.has(rawType)) {
    return normalized as ConfigField;
  }

  // "string" with options → "select"
  if (rawType === "string" && normalized.options && Array.isArray(normalized.options) && normalized.options.length > 0) {
    return { ...normalized, type: "select" } as ConfigField;
  }
  // "string" without options but field name suggests it's a column picker → "select"
  // (dynamic column options will be injected later by getFieldWithDynamicColumnOptions)
  if (rawType === "string" && (!normalized.options || (Array.isArray(normalized.options) && normalized.options.length === 0))) {
    const nameLower = (name as string).toLowerCase();
    const isColumnField = DYNAMIC_COLUMN_FIELDS.has(name) || nameLower.includes("column");
    if (isColumnField) {
      return { ...normalized, type: "select", options: [] } as ConfigField;
    }
  }
  // "string" without options → "text"
  if (rawType === "string") {
    return { ...normalized, type: "text" } as ConfigField;
  }
  // "array" — infer based on field name or context
  if (rawType === "array") {
    // ruleSet-like fields → business-rules
    if (name === "ruleSet" || name === "rules" || name === "businessRules") {
      return { ...normalized, type: "business-rules" } as ConfigField;
    }
    // columnMappings, mappings → key-value-list
    if (name === "columnMappings" || name === "mappings") {
      return { ...normalized, type: "key-value-list" } as ConfigField;
    }
    // Default array fallback → rules-table (editable table)
    return { ...normalized, type: "rules-table" } as ConfigField;
  }
  // "integer" or "float" → "number"
  if (rawType === "integer" || rawType === "float") {
    return { ...normalized, type: "number" } as ConfigField;
  }
  // "bool" → "boolean"
  if (rawType === "bool") {
    return { ...normalized, type: "boolean" } as ConfigField;
  }
  return normalized as ConfigField;
}

// ── Dynamic Column Fields ───────────────────────────────────────────────────

/**
 * Field names that should be dynamically populated with upstream node columns.
 * These fields use `options: []` in the schema and get their options at render time.
 */
const DYNAMIC_COLUMN_FIELDS = new Set([
  "columns",
  "keyColumns",
  "nullColumns",
  "filterColumn",
  "filter_column",
  "castColumns",
  "groupByColumns",
  "aggregateColumn",
]);

// ── Reroute Conditions Sidebar ──────────────────────────────────────────────

interface RerouteConditionsSidebarProps {
  nodeId: string;
  selectedNode: import("@/lib/pipeline-workspace/types").CanvasNode;
  rerouteConfig: RerouteNodeConfig;
  rerouteSaved: boolean;
  branchCount: number;
  hasElse: boolean;
  upstreamColumns: string[];
  isSaving: boolean;
  onConfigChange: (config: RerouteNodeConfig) => void;
  onSave: () => void;
}

function RerouteConditionsSidebar({
  nodeId,
  selectedNode,
  rerouteConfig,
  rerouteSaved,
  branchCount,
  hasElse,
  upstreamColumns,
  isSaving,
  onConfigChange,
  onSave,
}: RerouteConditionsSidebarProps) {
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <div className="flex h-full flex-col bg-transparent">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-outline/20 px-4 py-3">
        <div className="flex items-center gap-2">
          <Icon name="alt_route" size={18} className="text-primary" />
          <div>
            <h3 className="text-sm font-medium text-on-surface">
              {selectedNode.label || "Reroute"}
            </h3>
            <p className="text-xs uppercase tracking-wider text-on-surface-variant">
              Conditional Routing
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${rerouteSaved ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${rerouteSaved ? "bg-green-500" : "bg-amber-500"}`} />
            {rerouteSaved ? "Saved" : "Unsaved"}
          </span>
          <button
            type="button"
            onClick={() => useWorkspaceStore.getState().deselectAll()}
            className="p-1 text-on-surface-variant hover:text-on-surface transition-colors"
            aria-label="Close"
          >
            <Icon name="close" size={18} />
          </button>
        </div>
      </div>

      {/* Content — single "Conditions" field that opens modal */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        <div className="flex flex-col gap-4">
          {/* Conditions field */}
          <div>
            <label className="block text-xs font-label uppercase tracking-widest text-on-surface-variant mb-2">
              Conditions
            </label>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="w-full flex items-center gap-3 px-3 py-3 rounded-lg border border-outline-variant/50 bg-surface-container-lowest hover:border-primary/40 hover:bg-primary/5 transition-all group"
            >
              <div className="flex-1 text-left">
                <span className="block text-sm font-medium text-on-surface">
                  {branchCount > 0
                    ? `${branchCount} condition${branchCount !== 1 ? "s" : ""} configured`
                    : "Configure conditions"
                  }
                </span>
                {branchCount > 0 && (
                  <span className="block text-[11px] text-on-surface-variant/60 mt-0.5">
                    {hasElse
                      ? `${branchCount} branch${branchCount !== 1 ? "es" : ""} + Else fallback`
                      : `${branchCount} branch${branchCount !== 1 ? "es" : ""}`
                    }
                  </span>
                )}
              </div>
              <Icon name="settings" size={18} className="text-on-surface-variant/40 group-hover:text-primary transition-colors" />
            </button>
          </div>

          {/* Routing mode (read-only) */}
          <div>
            <label className="block text-xs font-label uppercase tracking-widest text-on-surface-variant mb-1">
              Routing Mode
            </label>
            <div className="px-3 py-2 rounded border border-outline-variant/30 bg-surface-container-low/50 text-sm text-on-surface-variant">
              Inclusive (records sent to all matching branches)
            </div>
          </div>
        </div>
      </div>

      {/* Save button */}
      <div className="border-t border-outline/20 px-4 py-3">
        <button
          type="button"
          disabled={isSaving}
          onClick={onSave}
          className="w-full rounded bg-primary px-4 py-2 text-sm font-medium text-on-primary hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 disabled:opacity-70 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {isSaving && (
            <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
          )}
          {isSaving ? "Saving..." : "Save"}
        </button>
      </div>

      {/* Conditions Modal */}
      <RerouteConditionsModal
        open={modalOpen}
        nodeId={nodeId}
        config={rerouteConfig}
        upstreamColumns={upstreamColumns}
        onSave={(newConfig) => {
          onConfigChange(newConfig);
          setModalOpen(false);
        }}
        onCancel={() => setModalOpen(false)}
      />
    </div>
  );
}

// ── Main Component ──────────────────────────────────────────────────────────

export function DynamicConfigSidebar() {
  const selectedNodeIds = useWorkspaceStore((s) => s.selectedNodeIds);
  const nodes = useWorkspaceStore((s) => s.nodes);
  const connections = useWorkspaceStore((s) => s.connections);
  const getNodeConfigSchema = useWorkspaceStore((s) => s.getNodeConfigSchema);
  const updateNodeConfig = useWorkspaceStore((s) => s.updateNodeConfig);
  const runtimeEnvironment = useWorkspaceStore((s) => s.runtimeEnvironment);
  const currentPipelineId = usePipelineBuilderStore((s) => s.currentPipelineId);
  const setComponent = usePipelineComponentsStore((s) => s.setComponent);

  // Collapsible state for variable bindings section
  const [variableBindingsOpen, setVariableBindingsOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Get the first selected node
  const selectedNodeId = useMemo(() => {
    const ids = Array.from(selectedNodeIds);
    return ids.length > 0 ? ids[0] : null;
  }, [selectedNodeIds]);

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) ?? null,
    [nodes, selectedNodeId],
  );

  // Stamp action+subtype on Email Report nodes so the orchestrator resolves custom:email-report.
  // Must be in useEffect — calling setState during render causes React warnings.
  useEffect(() => {
    if (
      selectedNode &&
      selectedNode.type === "custom" &&
      (selectedNode.label === "Email Report" ||
        (selectedNode.config as Record<string, unknown>)?.subtype === "email-report") &&
      (selectedNode.config as Record<string, unknown>)?.action !== "email-report"
    ) {
      updateNodeConfig(selectedNode.id, { action: "email-report", subtype: "email-report" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedNode?.id]);

  // Derive the qualified schema key for the selected node
  const schemaKey = useMemo(() => {
    if (!selectedNode) return undefined;
    const config = selectedNode.config as Record<string, unknown>;

    // For source-table nodes, qualify with connector type (e.g. source-table:postgresql)
    if (selectedNode.type === "source-table" && config.connector) {
      return `source-table:${config.connector}`;
    }
    // For DDL and transaction nodes, look up schema by qualified type:subtype
    if ((selectedNode.type === "ddl" || selectedNode.type === "transaction") && config.subtype) {
      return `${selectedNode.type}:${config.subtype}`;
    }
    // For transform-pipeline nodes, qualify with transformType
    if (selectedNode.type === "transform-pipeline" && config.transformType) {
      return `transform-pipeline:${config.transformType}`;
    }
    // For transform-pipeline nodes without transformType, derive from label
    if (selectedNode.type === "transform-pipeline" && selectedNode.label) {
      const kebab = selectedNode.label.replace(/([a-z])([A-Z])/g, "$1-$2").replace(/\s+/g, "-").toLowerCase();
      return `transform-pipeline:${kebab}`;
    }
    // For custom nodes with an action, qualify with action
    if (selectedNode.type === "custom" && config.action) {
      return `custom:${config.action}`;
    }
    // For custom nodes without action, derive from label
    if (selectedNode.type === "custom" && selectedNode.label) {
      const kebab = selectedNode.label.replace(/([a-z])([A-Z])/g, "$1-$2").replace(/\s+/g, "-").toLowerCase();
      return `custom:${kebab}`;
    }
    // For action nodes with a subtype
    if (selectedNode.type === "action" && config.subtype) {
      return `action:${config.subtype}`;
    }
    // For rules nodes, derive from label
    if (selectedNode.type === "rules" && selectedNode.label) {
      const kebab = selectedNode.label.replace(/([a-z])([A-Z])/g, "$1-$2").replace(/\s+/g, "-").toLowerCase();
      return `rules:${kebab}`;
    }
    return selectedNode.type;
  }, [selectedNode]);

  // Track a version counter that increments when async schema fetch completes
  const [schemaVersion, setSchemaVersion] = useState(0);

  // Fetch config schema from backend on-demand when not cached
  useEffect(() => {
    if (!schemaKey) return;
    const store = usePipelineNodeTypesStore.getState();
    const { configSchemas, getConfigSchema } = store;

    // Clear stale unqualified entries that could interfere
    // (e.g. "transform-pipeline" cached from before qualified lookups were added)
    if (schemaKey.includes(":")) {
      const baseType = schemaKey.split(":")[0];
      if (configSchemas[baseType] && !configSchemas[schemaKey]) {
        // Stale unqualified entry exists — don't use it, fetch the qualified one
      }
    }

    if (configSchemas[schemaKey]) return; // already cached
    // Fetch asynchronously and trigger re-render on completion
    getConfigSchema(schemaKey).then((result) => {
      if (result) setSchemaVersion((v) => v + 1);
    });
  }, [schemaKey]);

  const schema = useMemo(
    () => {
      if (!selectedNode || !schemaKey) return undefined;
      const config = selectedNode.config as Record<string, unknown>;

      // For DDL and transaction nodes, look up schema by qualified type:subtype
      if ((selectedNode.type === "ddl" || selectedNode.type === "transaction") && config.subtype) {
        const qualifiedType = `${selectedNode.type}:${config.subtype}`;
        const qualifiedSchema = getNodeConfigSchema(qualifiedType);
        if (qualifiedSchema) return qualifiedSchema;
        // Fallback to subtype-only lookup
        return getNodeConfigSchema(config.subtype as string);
      }
      // For transform-pipeline nodes, look up by qualified type:transformType
      if (selectedNode.type === "transform-pipeline") {
        const transformType = (config.transformType as string)
          || (selectedNode.label
            ? selectedNode.label.replace(/([a-z])([A-Z])/g, "$1-$2").replace(/\s+/g, "-").toLowerCase()
            : "");
        if (transformType) {
          const qualifiedType = `transform-pipeline:${transformType}`;
          const qualifiedSchema = getNodeConfigSchema(qualifiedType);
          if (qualifiedSchema) return qualifiedSchema;
        }
        // Don't fall through to generic "transform-pipeline" lookup — wait for async fetch
        return undefined;
      }
      // For custom nodes with an action, look up schema by qualified type:action
      if (selectedNode.type === "custom" && config.action) {
        const action = config.action as string;
        const qualifiedSchema = getNodeConfigSchema(`custom:${action}`);
        if (qualifiedSchema) return qualifiedSchema;
        const actionSchema = getNodeConfigSchema(action);
        if (actionSchema) return actionSchema;
      }
      // For custom nodes without action, derive from label
      if (selectedNode.type === "custom" && selectedNode.label) {
        const kebab = selectedNode.label.replace(/([a-z])([A-Z])/g, "$1-$2").replace(/\s+/g, "-").toLowerCase();
        const qualifiedSchema = getNodeConfigSchema(`custom:${kebab}`);
        if (qualifiedSchema) return qualifiedSchema;
        // Don't fall through — wait for async fetch
        return undefined;
      }
      // For action nodes with a subtype, look up schema by qualified action:subtype
      if (selectedNode.type === "action" && config.subtype) {
        const subtype = config.subtype as string;
        const qualifiedSchema = getNodeConfigSchema(`action:${subtype}`);
        if (qualifiedSchema) return qualifiedSchema;
        const subtypeSchema = getNodeConfigSchema(subtype);
        if (subtypeSchema) return subtypeSchema;
      }
      // For rules nodes, look up by qualified rules:label
      if (selectedNode.type === "rules" && selectedNode.label) {
        const kebab = selectedNode.label.replace(/([a-z])([A-Z])/g, "$1-$2").replace(/\s+/g, "-").toLowerCase();
        const qualifiedSchema = getNodeConfigSchema(`rules:${kebab}`);
        if (qualifiedSchema) return qualifiedSchema;
        // Don't fall through — wait for async fetch
        return undefined;
      }
      // Try direct type lookup first
      const directSchema = getNodeConfigSchema(selectedNode.type);
      if (directSchema) return directSchema;
      // For generic types (e.g. "transform", "logic"), try label-derived kebab-case lookup
      if (selectedNode.label) {
        const kebabLabel = selectedNode.label
          .replace(/([a-z])([A-Z])/g, "$1-$2")
          .replace(/\s+/g, "-")
          .toLowerCase();
        const prefixedSchema = getNodeConfigSchema(`prepare-${kebabLabel}`);
        if (prefixedSchema) return prefixedSchema;
        const labelSchema = getNodeConfigSchema(kebabLabel);
        if (labelSchema) return labelSchema;
      }
      return undefined;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedNode, schemaKey, getNodeConfigSchema, schemaVersion],
  );

  // Sort fields by order
  const sortedFields = useMemo(
    () => (schema ? [...schema.fields].sort((a, b) => (a.order ?? 99) - (b.order ?? 99)) : []),
    [schema],
  );

  // Current config for the selected node (with defaults applied)
  const currentConfig = useMemo(() => {
    if (!selectedNode) return {};
    const config: Record<string, unknown> = { ...selectedNode.config };
    // Apply defaults for fields that don't have a value yet
    for (const field of sortedFields) {
      if (config[field.name] === undefined && field.defaultValue !== undefined) {
        config[field.name] = field.defaultValue;
      }
    }
    return config;
  }, [selectedNode, sortedFields]);

  // Determine if this node needs runtime-aware database/schema/table options
  const isDdlOrTransaction = selectedNode?.type === "ddl" || selectedNode?.type === "transaction"
    || selectedNode?.type === "table-input" || selectedNode?.type === "multi-table-input";

  // Custom nodes that also need db/schema dropdowns (e.g. SQL Statement, Run Stored Procedure)
  const isCustomNodeWithDbSchema = !isDdlOrTransaction && selectedNode?.type === "custom" && (() => {
    const cfg = selectedNode?.config as Record<string, unknown>;
    const action = (cfg?.action as string) ?? "";
    const DB_SCHEMA_ACTIONS = new Set(["sql-statement", "run-stored-procedure", "run-sql-script", "execute-query"]);
    return DB_SCHEMA_ACTIONS.has(action);
  })();

  // Get runtime-aware options for DDL fields
  // Primary source: real schema discovery data (from SchemaDiscoveryStore)
  // Fallback: mock data (for when schema tree hasn't loaded yet)
  const schemaTree = useSchemaDiscoveryStore((s) => s.schemaTree);
  const runtimeWarehouses = useSchemaDiscoveryStore((s) => s.warehouses);

  // Live-fetched databases and schemas for custom nodes with db/schema fields
  const [liveDatabases, setLiveDatabases] = useState<{ label: string; value: string }[]>([]);
  const [liveSchemas, setLiveSchemas] = useState<{ label: string; value: string }[]>([]);
  const [liveDbLoading, setLiveDbLoading] = useState(false);
  const [liveSchLoading, setLiveSchLoading] = useState(false);

  // Fetch databases from API for custom nodes
  useEffect(() => {
    if (!isCustomNodeWithDbSchema) return;
    setLiveDbLoading(true);
    apiClient.post<{ databases: string[] }>("/schema-discovery/databases", { runtime_id: null })
      .then((res) => {
        if (res.success && res.data?.databases) {
          setLiveDatabases(res.data.databases.map((db) => ({ label: db, value: db })));
        }
      })
      .catch(() => {})
      .finally(() => setLiveDbLoading(false));
  }, [isCustomNodeWithDbSchema]);

  // Fetch schemas when database changes for custom nodes
  useEffect(() => {
    if (!isCustomNodeWithDbSchema || !currentConfig?.database) {
      setLiveSchemas([]);
      return;
    }
    setLiveSchLoading(true);
    apiClient.post<{ schemas: string[] }>("/schema-discovery/schemas-for-database", {
      runtime_id: null,
      database: currentConfig.database as string,
    })
      .then((res) => {
        if (res.success && res.data?.schemas) {
          setLiveSchemas(res.data.schemas.map((s) => ({ label: s, value: s })));
        }
      })
      .catch(() => {})
      .finally(() => setLiveSchLoading(false));
  }, [isCustomNodeWithDbSchema, currentConfig?.database]);

  const runtimeDatabaseOptions = useMemo(() => {
    // Use real schema discovery data if available
    if (schemaTree.length > 0) {
      return schemaTree.map((db) => ({ label: db.name, value: db.name }));
    }
    // Fallback to mock data
    return getRuntimeDatabases(runtimeEnvironment);
  }, [schemaTree, runtimeEnvironment]);

  const runtimeSchemaOptions = useMemo(() => {
    // If schema tree is loaded and a database is selected, use real schemas
    if (schemaTree.length > 0 && currentConfig?.database) {
      const dbNode = schemaTree.find(
        (db) => db.name.toUpperCase() === String(currentConfig.database).toUpperCase()
      );
      if (dbNode && dbNode.schemas && dbNode.schemas.length > 0) {
        return dbNode.schemas.map((s) => ({ label: s.name, value: s.name }));
      }
    }
    // Fallback to mock data
    return getRuntimeSchemas(runtimeEnvironment);
  }, [schemaTree, currentConfig?.database, runtimeEnvironment]);

  // Warehouse options from runtime discovery
  const runtimeWarehouseOptions = useMemo(() => {
    if (runtimeWarehouses.length > 0) {
      return runtimeWarehouses.map((wh) => ({ label: wh, value: wh }));
    }
    return [];
  }, [runtimeWarehouses]);

  // Get runtime-aware table options based on selected database and schema
  const runtimeTableOptions = useMemo(() => {
    if (!isDdlOrTransaction || !currentConfig) return [];
    const db = currentConfig.database as string | undefined;
    const sch = currentConfig.schema as string | undefined;
    if (!db || !sch) return [];
    return getRuntimeTables(runtimeEnvironment, db, sch);
  }, [isDdlOrTransaction, currentConfig, runtimeEnvironment]);

  /**
   * Override field options dynamically for DDL/Transaction nodes.
   * Injects runtime-aware database/schema/table options when a select field
   * has no options defined (options: []). This allows ANY component to declare
   * empty-option select fields named database/schema/table and automatically
   * receive runtime-resolved options without coupling to node type.
   */
  const getFieldWithRuntimeOptions = (field: ConfigField): ConfigField => {
    const hasNoOptions = !field.options || (Array.isArray(field.options) && field.options.length === 0);

    // Custom nodes with db/schema: use live-fetched data
    if (isCustomNodeWithDbSchema) {
      if (field.name === "database" && field.type === "select" && hasNoOptions) {
        if (liveDbLoading) return { ...field, options: [{ label: "Loading...", value: "" }], disabled: true };
        if (liveDatabases.length > 0) return { ...field, options: liveDatabases };
      }
      if (field.name === "schema" && field.type === "select" && hasNoOptions) {
        if (liveSchLoading) return { ...field, options: [{ label: "Loading...", value: "" }], disabled: true };
        if (liveSchemas.length > 0) return { ...field, options: liveSchemas };
      }
    }

    if (field.name === "database" && field.type === "select" && hasNoOptions && runtimeDatabaseOptions.length > 0) {
      return { ...field, options: runtimeDatabaseOptions };
    }
    if (field.name === "schema" && field.type === "select" && hasNoOptions && runtimeSchemaOptions.length > 0) {
      return { ...field, options: runtimeSchemaOptions };
    }
    if (field.name === "warehouseName" && field.type === "select" && hasNoOptions && runtimeWarehouseOptions.length > 0) {
      return { ...field, options: runtimeWarehouseOptions };
    }
    if (field.name === "table" && field.type === "select" && hasNoOptions && runtimeTableOptions.length > 0) {
      return { ...field, options: runtimeTableOptions };
    }
    if (
      field.name === "tableName" &&
      isDdlOrTransaction &&
      currentConfig.subtype &&
      ["alter-table", "drop-table", "truncate-table"].includes(currentConfig.subtype as string) &&
      runtimeTableOptions.length > 0
    ) {
      return { ...field, type: "select", options: runtimeTableOptions };
    }
    return field;
  };

  // ── Dynamic upstream column options for transform-pipeline fields ────────────
  const upstreamColumnOptions = useMemo(() => {
    if (!selectedNodeId) return [];
    return resolveUpstreamColumns(selectedNodeId);
  }, [selectedNodeId, nodes, connections]);

  const getFieldWithDynamicColumnOptions = (field: ConfigField): ConfigField => {
    if (upstreamColumnOptions.length === 0) return field;

    const isSelectType = field.type === "select" || field.type === "multi-select";
    const hasNoOptions = !field.options || (Array.isArray(field.options) && field.options.length === 0);

    const isKnownColumnField = DYNAMIC_COLUMN_FIELDS.has(field.name);
    const nameHasColumn = field.name.toLowerCase().includes("column");

    if (isSelectType && hasNoOptions && (isKnownColumnField || nameHasColumn)) {
      return { ...field, options: upstreamColumnOptions };
    }
    return field;
  };

  // ── Dynamic options for Run Transformation node ─────────────────────────────
  const isRunTransformationNode =
    selectedNode?.type === "custom" &&
    (selectedNode?.config as Record<string, unknown>)?.action === "run-transformation";

  const tabs = usePipelineBuilderStore((s) => s.tabs);
  const transformationPipelines = useMemo(
    () => tabs.filter((t) => t.pipelineType === "transformation"),
    [tabs],
  );

  const getFieldWithTransformationOptions = (field: ConfigField): ConfigField => {
    if (!isRunTransformationNode) return field;

    if (field.name === "transformationPipelineId" && field.type === "select") {
      if (transformationPipelines.length === 0) {
        return {
          ...field,
          options: [{ label: "No transformation pipelines available", value: "" }],
          disabled: true,
        };
      }
      return {
        ...field,
        options: transformationPipelines.map((tab) => ({
          label: tab.label,
          value: tab.id,
        })),
        disabled: false,
      };
    }
    return field;
  };

  // Auto-populate database field from runtime environment for DDL/Transaction nodes
  // (Only auto-populates for DDL/Transaction types where database is always derived from the runtime)
  // Excludes custom nodes — they should let users pick from live-fetched options
  const autoPopulatedDatabase = useMemo(() => {
    if (!isDdlOrTransaction || isCustomNodeWithDbSchema || runtimeDatabaseOptions.length === 0) return null;
    return runtimeDatabaseOptions[0]?.value ?? null;
  }, [isDdlOrTransaction, isCustomNodeWithDbSchema, runtimeDatabaseOptions]);

  useEffect(() => {
    if (
      isDdlOrTransaction &&
      selectedNodeId &&
      autoPopulatedDatabase &&
      !currentConfig.database
    ) {
      updateNodeConfig(selectedNodeId, { database: autoPopulatedDatabase });
    }
  }, [isDdlOrTransaction, selectedNodeId, autoPopulatedDatabase, currentConfig.database, updateNodeConfig]);

  // No node selected — don't render
  if (!selectedNodeId || !selectedNode) {
    return null;
  }

  // Handle field value change
  const handleFieldChange = (fieldName: string, value: unknown) => {
    if (!selectedNodeId || !selectedNode) return;
    // When any field other than nodeConfigured changes, mark as unsaved
    if (fieldName !== "nodeConfigured") {
      updateNodeConfig(selectedNodeId, { [fieldName]: value, nodeConfigured: false } as Partial<NodeConfig>);
    } else {
      updateNodeConfig(selectedNodeId, { [fieldName]: value } as Partial<NodeConfig>);
    }
    if (currentPipelineId) {
      const updatedConfig = { ...((selectedNode.config as Record<string, unknown>) ?? {}), [fieldName]: value };
      if (fieldName !== "nodeConfigured") {
        updatedConfig.nodeConfigured = false;
      }
      const SKIP_CODE_GEN = new Set([
        "start", "table-input", "multi-table-input",
        "table-output", "rewrite-table", "table-update",
        "mapping", "source", "source-table",
      ]);

      const existingComponent = usePipelineComponentsStore.getState().componentsMap[currentPipelineId]?.[selectedNodeId];
      const isUserModified = existingComponent?.codeModified ?? false;

      if (!SKIP_CODE_GEN.has(selectedNode.type) && !isUserModified) {
        // For nodes with backend-only code generation, skip client-side code gen
        // — the backend API (or the node's own Save handler) handles these
        const BACKEND_ONLY_CODE_GEN = new Set(["transform-pipeline", "rules", "custom", "ddl", "transaction"]);
        if (BACKEND_ONLY_CODE_GEN.has(selectedNode.type)) {
          setComponent(selectedNodeId, { config: updatedConfig }, currentPipelineId);
        } else {
          try {
            import("@/lib/pipeline-workspace/config-code-engine").then(({ generateCode }) => {
              const updatedNode = { ...selectedNode, config: updatedConfig };
              const result = generateCode(updatedNode as Parameters<typeof generateCode>[0], "sql");
              const sql = (result.code || "").trim();
              if (sql && !sql.includes("{{") && !sql.includes("SELECT 1")) {
                setComponent(selectedNodeId, { code: sql, config: updatedConfig }, currentPipelineId);
              } else {
                setComponent(selectedNodeId, { config: updatedConfig }, currentPipelineId);
              }
            });
          } catch {
            setComponent(selectedNodeId, { config: updatedConfig }, currentPipelineId);
          }
        }
      } else {
        setComponent(selectedNodeId, { config: updatedConfig }, currentPipelineId);
      }
    }
  };

  // ── Special-case nodes that have dedicated UIs ─────────────────────────────

  // Mapping nodes
  if (
    selectedNode.type === "mapping" ||
    (selectedNode.type === "transform" && selectedNode.config.transformType === "mapping")
  ) {
    const mapSaved = !!((selectedNode.config as Record<string, unknown>).nodeConfigured);
    return (
      <div className="flex h-full flex-col bg-surface-container-lowest">
        <div className="flex items-center justify-between px-4 py-3 border-b border-outline-variant shrink-0">
          <div className="flex items-center gap-2">
            <Icon name="swap_horiz" size={18} className="text-primary" />
            <div>
              <h3 className="font-headline text-[length:var(--text-title-sm)] text-on-surface">Mapping</h3>
              <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                Column mapping
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${mapSaved ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${mapSaved ? "bg-green-500" : "bg-amber-500"}`} />
              {mapSaved ? "Saved" : "Unsaved"}
            </span>
            <button
              type="button"
              onClick={() => useWorkspaceStore.getState().deselectAll()}
              className="p-1 text-on-surface-variant hover:text-on-surface transition-colors"
              aria-label="Close"
            >
              <Icon name="close" size={18} />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-hidden">
          <MappingNodeConfig nodeId={selectedNodeId} config={selectedNode.config} />
        </div>
      </div>
    );
  }

  // Table Input
  if (selectedNode.type === "table-input") {
    return (
      <TableInputConfig
        nodeId={selectedNodeId}
        label={selectedNode.label}
        currentConfig={currentConfig}
        onFieldChange={handleFieldChange}
        onSave={() => { handleFieldChange("nodeConfigured", true); useWorkspaceStore.getState().deselectAll(); }}
        onClose={() => useWorkspaceStore.getState().deselectAll()}
      />
    );
  }

  // Multi Table Input
  if (selectedNode.type === "multi-table-input") {
    return (
      <MultiTableInputConfig
        nodeId={selectedNodeId}
        label={selectedNode.label}
        currentConfig={currentConfig}
        onFieldChange={handleFieldChange}
        onSave={() => { handleFieldChange("nodeConfigured", true); useWorkspaceStore.getState().deselectAll(); }}
        onClose={() => useWorkspaceStore.getState().deselectAll()}
      />
    );
  }

  // Table Output
  if (selectedNode.type === "table-output") {
    return (
      <TableOutputConfig
        nodeId={selectedNodeId}
        label={selectedNode.label}
        currentConfig={currentConfig}
        onFieldChange={handleFieldChange}
        onSave={() => { handleFieldChange("nodeConfigured", true); useWorkspaceStore.getState().deselectAll(); }}
        onClose={() => useWorkspaceStore.getState().deselectAll()}
      />
    );
  }

  // Rewrite Table
  if (selectedNode.type === "rewrite-table") {
    return (
      <RewriteTableConfig
        nodeId={selectedNodeId}
        label={selectedNode.label}
        currentConfig={currentConfig}
        onFieldChange={handleFieldChange}
        onSave={() => { handleFieldChange("nodeConfigured", true); useWorkspaceStore.getState().deselectAll(); }}
        onClose={() => useWorkspaceStore.getState().deselectAll()}
      />
    );
  }

  // Table Update
  if (selectedNode.type === "table-update") {
    return (
      <TableUpdateConfig
        nodeId={selectedNodeId}
        label={selectedNode.label}
        currentConfig={currentConfig}
        onFieldChange={handleFieldChange}
        onSave={() => { handleFieldChange("nodeConfigured", true); useWorkspaceStore.getState().deselectAll(); }}
        onClose={() => useWorkspaceStore.getState().deselectAll()}
      />
    );
  }

  // Create-table nodes use the wizard
  if (selectedNode.type === "ddl" && selectedNode.config.subtype === "create-table") {
    return (
      <CreateTableWizard
        nodeId={selectedNodeId}
        currentConfig={currentConfig}
        onFieldChange={handleFieldChange}
      />
    );
  }

  // S3 Load
  if (selectedNode.type === "s3-load") {
    return <S3LoadSidebar nodeId={selectedNodeId} />;
  }

  // Source-table nodes use the wizard
  if (selectedNode.type === "source-table") {
    return (
      <SourceConfigWizard
        nodeId={selectedNodeId}
        connectorId={(selectedNode.config.connector as string) ?? ""}
        currentConfig={currentConfig}
        onFieldChange={handleFieldChange}
      />
    );
  }

  // Send Email nodes
  if (
    selectedNode.type === "action" &&
    ((selectedNode.config as Record<string, unknown>)?.action === "send-email" ||
     selectedNode.label === "Send Email")
  ) {
    const seSaved = !!(currentConfig.nodeConfigured);
    return (
      <div className="flex h-full flex-col bg-transparent">
        <div className="flex items-center justify-between border-b border-outline/20 px-4 py-3 shrink-0">
          <div>
            <h3 className="text-sm font-medium text-on-surface">Send Email</h3>
            <p className="text-xs text-on-surface-variant uppercase tracking-wider">SEND EMAIL</p>
          </div>
          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${seSaved ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${seSaved ? "bg-green-500" : "bg-amber-500"}`} />
              {seSaved ? "Saved" : "Unsaved"}
            </span>
            <button
              type="button"
              onClick={() => useWorkspaceStore.getState().deselectAll()}
              className="p-1 text-on-surface-variant hover:text-on-surface transition-colors"
              aria-label="Close"
            >
              <Icon name="close" size={18} />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">
          <SendEmailConfig
            nodeId={selectedNodeId}
            currentConfig={currentConfig}
            onFieldChange={handleFieldChange}
          />
        </div>
      </div>
    );
  }

  // Email Report nodes
  if (
    selectedNode.type === "custom" &&
    ((selectedNode.config as Record<string, unknown>)?.subtype === "email-report" ||
     (selectedNode.config as Record<string, unknown>)?.action === "email-report" ||
     selectedNode.label === "Email Report")
  ) {
    const erSaved = !!(currentConfig.nodeConfigured);
    return (
      <div className="flex h-full flex-col bg-transparent">
        <div className="flex items-center justify-between border-b border-outline/20 px-4 py-3 shrink-0">
          <div>
            <h3 className="text-sm font-medium text-on-surface">Email Report</h3>
            <p className="text-xs text-on-surface-variant uppercase tracking-wider">EMAIL REPORT</p>
          </div>
          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${erSaved ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${erSaved ? "bg-green-500" : "bg-amber-500"}`} />
              {erSaved ? "Saved" : "Unsaved"}
            </span>
            <button
              type="button"
              onClick={() => useWorkspaceStore.getState().deselectAll()}
              className="p-1 text-on-surface-variant hover:text-on-surface transition-colors"
              aria-label="Close"
            >
              <Icon name="close" size={18} />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">
          <EmailReportConfig
            nodeId={selectedNodeId}
            currentConfig={currentConfig}
            onFieldChange={handleFieldChange}
          />
        </div>
      </div>
    );
  }

  // Run Transformation nodes
  if (
    (selectedNode.type === "custom" || selectedNode.type === "action") &&
    ((selectedNode.config as Record<string, unknown>)?.action === "run-transformation" ||
     (selectedNode.config as Record<string, unknown>)?.subtype === "run-transformation")
  ) {
    const rtSaved = !!(currentConfig.nodeConfigured);
    return (
      <div className="flex h-full flex-col bg-transparent">
        <div className="flex items-center justify-between border-b border-outline/20 px-4 py-3">
          <div>
            <h3 className="text-sm font-medium text-on-surface">Run Transformation</h3>
            <p className="text-xs text-on-surface-variant">Execute a transformation pipeline</p>
          </div>
          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${rtSaved ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${rtSaved ? "bg-green-500" : "bg-amber-500"}`} />
              {rtSaved ? "Saved" : "Unsaved"}
            </span>
            <button
              type="button"
              onClick={() => useWorkspaceStore.getState().deselectAll()}
              className="p-1 text-on-surface-variant hover:text-on-surface transition-colors"
              aria-label="Close"
            >
              <Icon name="close" size={18} />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-3">
          <RunTransformationConfig nodeId={selectedNodeId} />
        </div>
        <div className="border-t border-outline/20 px-4 py-3">
          <button
            type="button"
            disabled={isSaving}
            onClick={() => {
              setIsSaving(true);
              handleFieldChange("nodeConfigured", true);
              setTimeout(() => {
                setIsSaving(false);
                useWorkspaceStore.getState().deselectAll();
              }, 300);
            }}
            className="w-full rounded bg-primary px-4 py-2 text-sm font-medium text-on-primary hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 disabled:opacity-70 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {isSaving && (
              <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            )}
            {isSaving ? "Saving..." : "Save"}
          </button>
        </div>
      </div>
    );
  }

  // Webhook Post nodes
  if (
    (selectedNode.type === "action" || selectedNode.type === "custom") &&
    ((selectedNode.config as Record<string, unknown>)?.action === "webhook-post" ||
     (selectedNode.config as Record<string, unknown>)?.subtype === "webhook-post" ||
     selectedNode.label === "Webhook Post")
  ) {
    const whSaved = !!(currentConfig.nodeConfigured);
    return (
      <div className="flex h-full flex-col bg-transparent">
        <div className="flex items-center justify-between border-b border-outline/20 px-4 py-3 shrink-0">
          <div>
            <h3 className="text-sm font-medium text-on-surface">Webhook Post</h3>
            <p className="text-xs text-on-surface-variant uppercase tracking-wider">WEBHOOK POST</p>
          </div>
          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${whSaved ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${whSaved ? "bg-green-500" : "bg-amber-500"}`} />
              {whSaved ? "Saved" : "Unsaved"}
            </span>
            <button
              type="button"
              onClick={() => useWorkspaceStore.getState().deselectAll()}
              className="p-1 text-on-surface-variant hover:text-on-surface transition-colors"
              aria-label="Close"
            >
              <Icon name="close" size={18} />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">
          <WebhookPostConfig
            nodeId={selectedNodeId}
            currentConfig={currentConfig}
            onFieldChange={handleFieldChange}
          />
        </div>
      </div>
    );
  }

  // Reroute nodes — conditions modal approach
  // Single "Conditions" field that opens a modal to assign conditions to downstream connections.
  if (selectedNode.type === "reroute" || (selectedNode.type === "logic" && (selectedNode.config as Record<string, unknown>)?.subtype === "reroute")) {
    const rerouteConfig = (selectedNode.config ?? {}) as RerouteNodeConfig;
    const rerouteSaved = !!(currentConfig.nodeConfigured);
    const rerouteUpstreamCols = upstreamColumnOptions.map((o) =>
      typeof o === "string" ? o : o.value,
    );

    const handleRerouteConfigChange = (newConfig: RerouteNodeConfig) => {
      if (!selectedNodeId) return;
      // Update the node config
      updateNodeConfig(selectedNodeId, { ...newConfig, nodeConfigured: false });
      // Persist to components store
      if (currentPipelineId) {
        const updatedCfg = { ...((selectedNode.config as Record<string, unknown>) ?? {}), ...newConfig, nodeConfigured: false };
        setComponent(selectedNodeId, { config: updatedCfg }, currentPipelineId);
      }
    };

    const branchCount = (rerouteConfig.branches ?? []).filter((b) => !b.is_else).length;
    const hasElse = (rerouteConfig.branches ?? []).some((b) => b.is_else);

    return (
      <RerouteConditionsSidebar
        nodeId={selectedNodeId}
        selectedNode={selectedNode}
        rerouteConfig={rerouteConfig}
        rerouteSaved={rerouteSaved}
        branchCount={branchCount}
        hasElse={hasElse}
        upstreamColumns={rerouteUpstreamCols}
        isSaving={isSaving}
        onConfigChange={handleRerouteConfigChange}
        onSave={() => {
          setIsSaving(true);
          handleFieldChange("nodeConfigured", true);
          setTimeout(() => {
            setIsSaving(false);
            useWorkspaceStore.getState().deselectAll();
          }, 300);
        }}
      />
    );
  }

  // No schema found — fallback message
  if (!schema) {
    // Check if schema is currently being fetched
    const isFetching = schemaKey ? !usePipelineNodeTypesStore.getState().configSchemas[schemaKey] : false;
    return (
      <div className="flex h-full flex-col border-l border-outline-variant bg-surface-container-lowest">
        <div className="flex items-center justify-between border-b border-outline-variant px-4 py-3">
          <div>
            <h3 className="font-headline text-[length:var(--text-title-sm)] text-on-surface">
              {selectedNode.label}
            </h3>
            <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">{selectedNode.type}</p>
          </div>
          <button
            type="button"
            onClick={() => useWorkspaceStore.getState().deselectAll()}
            className="p-1 text-on-surface-variant hover:text-on-surface transition-colors"
            aria-label="Close"
          >
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className="flex flex-1 items-center justify-center p-4">
          <p className="text-center text-sm text-on-surface-variant">
            {isFetching ? "Loading configuration..." : "No configuration available for this node type."}
          </p>
        </div>
      </div>
    );
  }

  // Check if a field should be visible based on visibleWhen condition
  const isFieldVisible = (field: ConfigField): boolean => {
    if (!field.visibleWhen) return true;
    return evaluateVisibility(field.visibleWhen, currentConfig);
  };

  // Render a single field based on its type
  const renderField = (field: ConfigField) => {
    const value = currentConfig[field.name];

    switch (field.type) {
      case "text":
        return (
          <TextField
            field={field}
            value={value as string}
            onChange={(val) => handleFieldChange(field.name, val)}
          />
        );
      case "number":
        return (
          <NumberField
            field={field}
            value={value as number | ""}
            onChange={(val) => handleFieldChange(field.name, val)}
          />
        );
      case "select":
        return (
          <SelectField
            field={field}
            value={value as string}
            onChange={(val) => handleFieldChange(field.name, val)}
          />
        );
      case "multi-select":
        return (
          <MultiSelectField
            field={field}
            value={value as string[]}
            onChange={(val) => handleFieldChange(field.name, val)}
          />
        );
      case "boolean":
        return (
          <BooleanField
            field={field}
            value={value as boolean}
            onChange={(val) => handleFieldChange(field.name, val)}
          />
        );
      case "textarea":
        return (
          <TextareaField
            field={field}
            value={value as string}
            onChange={(val) => handleFieldChange(field.name, val)}
          />
        );
      case "column-definition-list":
        return (
          <ColumnDefinitionListField
            field={field}
            value={value as Array<{ name: string; type: string }>}
            onChange={(val) => handleFieldChange(field.name, val)}
          />
        );
      case "key-value-list":
        return (
          <KeyValueListField
            field={field}
            value={value as Array<{ key: string; value: string }>}
            onChange={(val) => handleFieldChange(field.name, val)}
          />
        );
      case "state-table":
        return (
          <StateTableField
            field={field}
            value={value as StateTableValue}
            onChange={(val) => handleFieldChange(field.name, val)}
          />
        );
      case "filter-conditions":
        return (
          <FilterConditionsField
            nodeId={selectedNodeId!}
            field={field}
            value={value as FilterConditionRow[] | undefined}
            onChange={(val) => handleFieldChange(field.name, val)}
          />
        );
      case "code-editor":
        return (
          <CodeEditorField
            field={field}
            value={value as { code: string; language: EditorLanguage } | undefined}
            onChange={(val) => handleFieldChange(field.name, val)}
          />
        );
      case "rules-table":
        return (
          <RulesTableField
            nodeId={selectedNodeId!}
            field={field}
            value={value as RulesTableRow[] | undefined}
            onChange={(val) => handleFieldChange(field.name, val)}
          />
        );
      case "business-rules":
        return (
          <BusinessRulesField
            nodeId={selectedNodeId!}
            field={field}
            value={value as BusinessRulesConfig | undefined}
            onChange={(val) => handleFieldChange(field.name, val)}
          />
        );
      case "transform-config":
        return (
          <TransformConfigField
            nodeId={selectedNodeId!}
            field={field}
            value={value as any}
            onChange={(val) => handleFieldChange(field.name, val)}
          />
        );
      case "email-tags":
        return (
          <EmailTagsField
            field={field}
            value={value as string[]}
            onChange={(val) => handleFieldChange(field.name, val)}
          />
        );
      case "html-textarea":
        return (
          <HtmlTextareaField
            field={field}
            value={value as string}
            onChange={(val) => handleFieldChange(field.name, val)}
          />
        );
      case "connection-auth":
        return (
          <ConnectionAuthField
            field={field}
            value={value}
            onChange={(val) => handleFieldChange(field.name, val)}
            nodeId={selectedNodeId!}
          />
        );
      case "file-browser":
        return (
          <FileBrowserField
            field={field}
            value={value as string}
            onChange={(val) => handleFieldChange(field.name, val)}
            nodeId={selectedNodeId!}
          />
        );
      case "stage-selector":
        return (
          <StageSelectorField
            field={field}
            value={value as string}
            onChange={(val) => handleFieldChange(field.name, val)}
            nodeId={selectedNodeId!}
          />
        );
      default:
        return (
          <p className="text-xs text-on-surface-variant/60">
            Unsupported field type: {field.type}
          </p>
        );
    }
  };

  // ── Standard schema-driven form ────────────────────────────────────────────

  const isSaved = !!(currentConfig.nodeConfigured);

  return (
    <div className="flex h-full flex-col bg-transparent">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-outline/20 px-4 py-3">
        <div>
          <h3 className="text-sm font-medium text-on-surface">{selectedNode.label || schema.label}</h3>
          <p className="text-xs uppercase tracking-wider text-on-surface-variant">{schema.label}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${isSaved ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${isSaved ? "bg-green-500" : "bg-amber-500"}`} />
            {isSaved ? "Saved" : "Unsaved"}
          </span>
          <button
            type="button"
            onClick={() => useWorkspaceStore.getState().deselectAll()}
            className="p-1 text-on-surface-variant hover:text-on-surface transition-colors"
            aria-label="Close"
          >
            <Icon name="close" size={18} />
          </button>
        </div>
      </div>

      {/* Scrollable form area */}
      <div className="flex-1 overflow-y-auto px-4 py-3">
        <div className="space-y-4">
          {/* Connection auth section for destination nodes */}
          {selectedNode.type === "destination" && (
            <ConnectionAuthSection
              nodeId={selectedNodeId}
              currentConfig={currentConfig}
              onFieldChange={handleFieldChange}
            />
          )}

          {sortedFields.map((rawField) => {
            let field = normalizeFieldType(rawField);
            field = getFieldWithRuntimeOptions(field);
            field = getFieldWithTransformationOptions(field);
            field = getFieldWithDynamicColumnOptions(field);
            if (!isFieldVisible(field)) return null;

            return (
              <div key={field.name} className="space-y-1">
                <label className="block text-xs font-medium text-on-surface-variant">
                  {field.label}
                  {field.validation?.required && (
                    <span className="ml-0.5 text-error">*</span>
                  )}
                </label>
                {field.description && field.type !== "boolean" && (
                  <p className="text-xs text-on-surface-variant/60">{field.description}</p>
                )}
                {field.disabled && field.name === "database" && (
                  <p className="text-xs text-amber-600">
                    Database is determined by the workspace environment
                  </p>
                )}
                {renderField(field)}
              </div>
            );
          })}
        </div>

        {/* Variable Bindings — collapsible section (hidden for start node) */}
        {selectedNode?.type !== "start" && (
          <div className="mt-6 border-t border-outline/20 pt-4">
            <button
              type="button"
              onClick={() => setVariableBindingsOpen((prev) => !prev)}
              className="flex w-full items-center justify-between text-left"
              aria-expanded={variableBindingsOpen}
              aria-controls="variable-bindings-section"
            >
              <span className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                Variable Bindings
              </span>
              <Icon
                name={variableBindingsOpen ? "expand_less" : "expand_more"}
                size={18}
                className="text-on-surface-variant/60"
              />
            </button>
            {variableBindingsOpen && (
              <div id="variable-bindings-section" className="mt-3">
                <NodeVariablePanel nodeId={selectedNodeId} />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Save button at the bottom */}
      <div className="border-t border-outline/20 px-4 py-3">
        <button
          type="button"
          disabled={isSaving}
          onClick={async () => {
            setIsSaving(true);
            handleFieldChange("nodeConfigured", true);
            // Call backend generate API to get latest code
            if (selectedNode && currentPipelineId) {
              const SKIP_CODE_GEN = new Set([
                "start", "table-input", "multi-table-input",
                "table-output", "rewrite-table", "table-update",
                "mapping", "source", "source-table",
              ]);
              if (!SKIP_CODE_GEN.has(selectedNode.type)) {
                try {
                  const updatedNode = {
                    ...selectedNode,
                    config: { ...((selectedNode.config as Record<string, unknown>) ?? {}), nodeConfigured: true },
                  };
                  const languageMap = await generateCodeFromApi(updatedNode as Parameters<typeof generateCodeFromApi>[0]);
                  const sql = (languageMap.sql || "").trim();
                  if (sql && !sql.includes("{{") && !sql.includes("SELECT 1")) {
                    setComponent(selectedNodeId, { code: sql, config: updatedNode.config as Record<string, unknown>, codeModified: false }, currentPipelineId);
                    const tabs = usePipelineBuilderStore.getState().tabs;
                    const activeTab = tabs.find((t) => t.isActive);
                    const tabId = activeTab?.id;
                    if (tabId) {
                      const { selectedCodeLanguage } = useWorkspaceStore.getState();
                      const content = languageMap[selectedCodeLanguage] ?? sql;
                      useFileSyncStore.getState().updateNodeFileContent(tabId, selectedNodeId, content, languageMap);
                    }
                    useWorkspaceStore.getState().updateNodeConfig(selectedNodeId, { generatedCode: languageMap });
                  }
                } catch (err) {
                  console.error("[DynamicConfigSidebar] Generate API failed:", err);
                }
              }
            }
            // Close the sidebar
            useWorkspaceStore.getState().deselectAll();
            setIsSaving(false);
          }}
          className="w-full rounded bg-primary px-4 py-2 text-sm font-medium text-on-primary hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 disabled:opacity-70 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {isSaving && (
            <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
          )}
          {isSaving ? "Saving..." : "Save"}
        </button>
      </div>
    </div>
  );
}
