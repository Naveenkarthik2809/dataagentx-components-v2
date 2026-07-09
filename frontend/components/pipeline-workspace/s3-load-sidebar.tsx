"use client";

import React, { useState, useCallback, useMemo, useEffect } from "react";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { useCloudCredentialsStore } from "@/stores/cloud-credentials-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { usePipelineComponentsStore } from "@/stores/pipeline-components-store";
import { Icon } from "@/components/ui/icon";
import { s3LoadConfigSchema } from "@/lib/pipeline-workspace/schemas/s3-load-schema";
import { apiClient } from "@/lib/api/client";
import { S3FileBrowser } from "@/components/pipeline-workspace/s3-file-browser";

// ── Reusable sidebar primitives (match dynamic-config-sidebar.tsx exactly) ───

function SidebarHeader({ label, subLabel, onClose }: { label: string; subLabel: string; onClose: () => void }) {
  return (
    <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3 shrink-0">
      <div>
        <h3 className="text-sm font-semibold text-gray-900">{label}</h3>
        <p className="text-xs text-gray-500 uppercase tracking-wider">{subLabel}</p>
      </div>
      <button type="button" onClick={onClose} className="p-1 text-gray-400 hover:text-gray-600 transition-colors" aria-label="Close">
        <Icon name="close" size={18} />
      </button>
    </div>
  );
}

function SidebarField({ label, optional, error, children }: {
  label: string; optional?: boolean; error?: string; children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider">
        {label}
        {optional && <span className="ml-1 text-gray-400 normal-case font-normal">(optional)</span>}
      </label>
      {children}
      {error && <p className="text-xs text-red-500">{error}</p>}
    </div>
  );
}

function SidebarTextInput({ value, onChange, placeholder, icon }: {
  value: string; onChange: (v: string) => void; placeholder?: string; icon?: string;
}) {
  return (
    <div className="relative">
      <input type="text" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
        className="w-full border border-gray-300 bg-white px-3 py-2 pr-8 text-sm text-gray-900 placeholder:text-gray-400 focus:border-blue-500 focus:outline-none" />
      {icon && <Icon name={icon} size={14} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-gray-400" />}
    </div>
  );
}

function SidebarSelect({ value, onChange, children }: {
  value: string; onChange: (v: string) => void; children: React.ReactNode;
}) {
  return (
    <div className="relative">
      <select value={value} onChange={(e) => onChange(e.target.value)}
        className="w-full appearance-none border border-gray-300 bg-white px-3 py-2 pr-8 text-sm text-gray-900 focus:border-blue-500 focus:outline-none">
        {children}
      </select>
      <Icon name="expand_more" size={16} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-gray-400" />
    </div>
  );
}

function SidebarCheckbox({ label, checked, onChange, id }: {
  label: string; checked: boolean; onChange: (v: boolean) => void; id: string;
}) {
  return (
    <label htmlFor={id} className="flex items-center gap-2 cursor-pointer">
      <input type="checkbox" id={id} checked={checked} onChange={(e) => onChange(e.target.checked)}
        className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500" />
      <span className="text-sm text-gray-700">{label}</span>
    </label>
  );
}

function SidebarSaveBtn({ onClick }: { onClick: () => void }) {
  return (
    <div className="border-t border-gray-200 px-4 py-3 shrink-0">
      <button type="button" onClick={onClick}
        className="w-full rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none">
        Save
      </button>
    </div>
  );
}

/** Thin section divider with a label — groups related fields visually */
function SectionGroup({ title, icon }: { title: string; icon: string }) {
  return (
    <div className="flex items-center gap-1.5 pt-2">
      <Icon name={icon} size={13} className="text-blue-500" />
      <span className="text-xs font-semibold text-blue-600 uppercase tracking-wider">{title}</span>
    </div>
  );
}

// ── S3LoadSidebar ────────────────────────────────────────────────────────────

interface S3LoadSidebarProps { nodeId: string; }

export function S3LoadSidebar({ nodeId }: S3LoadSidebarProps) {
  const nodes           = useWorkspaceStore((s) => s.nodes);
  const updateNodeConfig = useWorkspaceStore((s) => s.updateNodeConfig);
  const currentPipelineId = usePipelineBuilderStore((s) => s.currentPipelineId);
  const setComponent    = usePipelineComponentsStore((s) => s.setComponent);
  const credentials     = useCloudCredentialsStore((s) => s.credentials);

  const selectedNode = useMemo(() => nodes.find((n) => n.id === nodeId), [nodes, nodeId]);
  const config       = useMemo(() => (selectedNode?.config ?? {}) as Record<string, unknown>, [selectedNode]);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleFieldChange = useCallback((field: string, value: unknown) => {
    if (!selectedNode) return;
    const updatedConfig = { ...config, [field]: value };
    const result = s3LoadConfigSchema.safeParse(updatedConfig);
    if (!result.success) {
      const fieldError = result.error.issues.find((i) => i.path.join(".") === field);
      setErrors((prev) => ({ ...prev, [field]: fieldError ? fieldError.message : "" }));
    } else {
      setErrors((prev) => ({ ...prev, [field]: "" }));
    }
    updateNodeConfig(nodeId, { [field]: value });
    if (currentPipelineId) setComponent(nodeId, { config: updatedConfig }, currentPipelineId);
  }, [selectedNode, config, nodeId, updateNodeConfig, currentPipelineId, setComponent]);

  // Infer Parquet columns from stage and store in node config for Mapping node
  const inferStageColumns = useCallback(async (stageName: string) => {
    if (!stageName) return;
    // Get runtime ID
    const pipeline = usePipelineBuilderStore.getState().pipelines.find(
      (p) => p.id === usePipelineBuilderStore.getState().currentPipelineId
    );
    const rtId = (pipeline as Record<string, unknown>)?.systemRuntimeId as string || "";
    if (!rtId) return;

    try {
      const fileType = (config.fileType as string) || "PARQUET";
      const prefix = (config.s3Prefix as string) || "";
      const stageDatabase = (config.stageDatabase as string) || (config.targetDatabase as string) || "";
      const stageSchema = (config.stageSchema as string) || (config.targetSchema as string) || "";
      const res = await apiClient.post<{
        columns: Array<{ name: string; data_type: string; nullable: boolean; order: number }>;
        file_count: number;
      }>("/schema-discovery/infer-stage-schema", {
        runtime_id: rtId,
        stage_name: stageName,
        file_format: fileType,
        prefix: prefix || undefined,
        database: stageDatabase || undefined,
        schema: stageSchema || undefined,
      });

      if (res.success && res.data && res.data.columns.length > 0) {
        // Store inferred columns in node config so Mapping node can read them
        const inferredCols = res.data.columns.map((c) => ({
          name: c.name,
          type: c.data_type,
          nullable: true,
          isPii: false,
        }));
        updateNodeConfig(nodeId, { columns: inferredCols });
      }
    } catch {
      // Non-critical — mapping will just not have source columns
    }
  }, [config, nodeId, updateNodeConfig]);

  if (!selectedNode) return null;

  const str  = (k: string) => config[k] as string ?? "";
  const bool = (k: string) => config[k] as boolean ?? false;
  const num  = (k: string) => config[k] as number | undefined;

  const credentialOptions = credentials.map((c) => ({
    label: `${c.credential_name} (${(c.config?.access_key_id ?? "").slice(0, 8)}...)`,
    value: c.id,
  }));

  return (
    <div className="flex flex-col h-full border-l border-gray-200 bg-white">

      {/* ── Header — identical to RewriteTableConfig ── */}
      <SidebarHeader
        label={selectedNode.label || "S3 Load"}
        subLabel="Snowflake COPY INTO"
        onClose={() => useWorkspaceStore.getState().deselectAll()}
      />

      {/* ── Body — flat scrollable fields ── */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">

        <SectionGroup title="Authentication" icon="key" />

        <SidebarField label="Cloud Credential">
          <SidebarSelect value={str("credentialId")} onChange={(v) => handleFieldChange("credentialId", v)}>
            <option value="">Select credential...</option>
            {credentialOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </SidebarSelect>
        </SidebarField>

        <SectionGroup title="Stage" icon="storage" />

        <StageSelector
          value={str("stageName")}
          onChange={(v) => {
            handleFieldChange("stageName", v);
            // Auto-infer Parquet columns when stage is selected
            if (v) {
              inferStageColumns(v);
            }
          }}
          onStageCreated={(stageName, database, schema, s3Url) => {
            // Persist all stage-related fields to node config
            handleFieldChange("stageName", stageName);
            handleFieldChange("stageDatabase", database);
            handleFieldChange("stageSchema", schema);
            handleFieldChange("stageS3Url", s3Url);
            // Auto-infer columns from the newly created stage
            if (stageName) {
              inferStageColumns(stageName);
            }
          }}
          error={errors.stageName}
          credentialId={str("credentialId")}
        />

        <SidebarField label="S3 Object Prefix" optional>
          <div className="flex gap-1.5">
            <div className="flex-1">
              <SidebarTextInput value={str("s3Prefix")} onChange={(v) => handleFieldChange("s3Prefix", v)}
                placeholder="e.g. data/2024/" />
            </div>
            {str("credentialId") && (
              <button
                type="button"
                onClick={() => handleFieldChange("_showPrefixBrowser", !config._showPrefixBrowser)}
                className={`p-2 border rounded transition-colors shrink-0 ${
                  config._showPrefixBrowser
                    ? "border-blue-500 bg-blue-50 text-blue-600"
                    : "border-gray-300 text-gray-500 hover:text-blue-600 hover:border-blue-300"
                }`}
                title="Browse S3 to select path"
              >
                <Icon name="folder_open" size={14} />
              </button>
            )}
          </div>
        </SidebarField>

        {Boolean(config._showPrefixBrowser) && str("credentialId") && (
          <S3FileBrowser
            credentialId={str("credentialId")}
            fileFilter={["parquet", "csv", "json", "avro", "orc"]}
            onSelect={(s3Url, _bucket, prefix) => {
              handleFieldChange("s3Prefix", prefix);
              handleFieldChange("_showPrefixBrowser", false);
            }}
            onClose={() => handleFieldChange("_showPrefixBrowser", false)}
          />
        )}

        <SidebarField label="Pattern (regex)" optional>
          <SidebarTextInput value={str("pattern")} onChange={(v) => handleFieldChange("pattern", v)}
            placeholder="e.g. .*\\.csv" />
        </SidebarField>

        <SectionGroup title="Format" icon="description" />

        <SidebarField label="File Type">
          <SidebarSelect value={str("fileType")} onChange={(v) => handleFieldChange("fileType", v)}>
            <option value="">Select file type...</option>
            {["CSV","JSON","AVRO","ORC","PARQUET","XML"].map((t) => <option key={t} value={t}>{t}</option>)}
          </SidebarSelect>
        </SidebarField>

        <SidebarField label="Compression" optional>
          <SidebarTextInput value={str("compression")} onChange={(v) => handleFieldChange("compression", v)}
            placeholder="e.g. GZIP, BROTLI" />
        </SidebarField>

        {/* Inferred Columns — shows discovered schema from Parquet/CSV files */}
        <InferredColumnsSection
          columns={(config.columns as Array<{ name: string; type: string }>) ?? []}
          stageName={str("stageName")}
          s3Prefix={str("s3Prefix")}
          fileType={str("fileType")}
          onInfer={inferStageColumns}
        />

        <SidebarField label="Field Delimiter" optional>
          <SidebarTextInput value={str("fieldDelimiter")} onChange={(v) => handleFieldChange("fieldDelimiter", v)}
            placeholder="e.g. ," />
          <p className="text-[10px] text-amber-600 font-medium">CSV only</p>
        </SidebarField>

        <SidebarField label="Record Delimiter" optional>
          <SidebarTextInput value={str("recordDelimiter")} onChange={(v) => handleFieldChange("recordDelimiter", v)}
            placeholder="e.g. \\n" />
          <p className="text-[10px] text-amber-600 font-medium">CSV only</p>
        </SidebarField>

        <SidebarField label="Skip Header Rows" optional>
          <div className="relative">
            <input type="number" value={num("skipHeader") ?? ""} min={0}
              onChange={(e) => handleFieldChange("skipHeader", e.target.value ? Number(e.target.value) : undefined)}
              placeholder="0"
              className="w-full border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none" />
          </div>
          <p className="text-[10px] text-amber-600 font-medium">CSV only</p>
        </SidebarField>

        <div className="space-y-0.5">
          <SidebarCheckbox id="skipBlankLines" label="Skip Blank Lines"
            checked={bool("skipBlankLines")} onChange={(v) => handleFieldChange("skipBlankLines", v)} />
          <p className="text-[10px] text-amber-600 font-medium pl-6">CSV only</p>
        </div>

        <SidebarField label="Date Format" optional>
          <SidebarTextInput value={str("dateFormat")} onChange={(v) => handleFieldChange("dateFormat", v)}
            placeholder="e.g. YYYY-MM-DD" />
          <p className="text-[10px] text-gray-400">Not applicable to Parquet</p>
        </SidebarField>

        <SidebarField label="Null If" optional>
          <SidebarTextInput value={str("nullIf")} onChange={(v) => handleFieldChange("nullIf", v)}
            placeholder="e.g. \\N, NULL" />
          <p className="text-[10px] text-gray-400">Not applicable to Parquet</p>
        </SidebarField>

        <SectionGroup title="Error Handling" icon="error_outline" />

        <SidebarField label="On Error">
          <SidebarSelect value={str("onError")} onChange={(v) => handleFieldChange("onError", v)}>
            <option value="">Select...</option>
            <option value="CONTINUE">Continue</option>
            <option value="SKIP_FILE">Skip File</option>
            <option value="ABORT_STATEMENT">Abort Statement</option>
          </SidebarSelect>
        </SidebarField>

        <div className="space-y-0.5">
          <SidebarCheckbox id="errorOnColumnCountMismatch" label="Error on Column Count Mismatch"
            checked={bool("errorOnColumnCountMismatch")} onChange={(v) => handleFieldChange("errorOnColumnCountMismatch", v)} />
          <p className="text-[10px] text-amber-600 font-medium pl-6">CSV only</p>
        </div>

        <div className="space-y-0.5">
          <SidebarCheckbox id="emptyFieldAsNull" label="Empty Field as Null"
            checked={bool("emptyFieldAsNull")} onChange={(v) => handleFieldChange("emptyFieldAsNull", v)} />
          <p className="text-[10px] text-amber-600 font-medium pl-6">CSV only</p>
        </div>

        <SidebarCheckbox id="replaceInvalidCharacters" label="Replace Invalid Characters"
          checked={bool("replaceInvalidCharacters")} onChange={(v) => handleFieldChange("replaceInvalidCharacters", v)} />

        <SidebarField label="Encoding Type" optional>
          <SidebarTextInput value={str("encodingType")} onChange={(v) => handleFieldChange("encodingType", v)}
            placeholder="e.g. UTF8" />
          <p className="text-[10px] text-amber-600 font-medium">CSV only</p>
        </SidebarField>

        <SectionGroup title="Options" icon="tune" />

        <SidebarCheckbox id="purge" label="Purge Files after Load"
          checked={bool("purge")} onChange={(v) => handleFieldChange("purge", v)} />

        <SidebarCheckbox id="truncateColumns" label="Truncate Columns"
          checked={bool("truncateColumns")} onChange={(v) => handleFieldChange("truncateColumns", v)} />

        <SidebarCheckbox id="force" label="Force Load"
          checked={bool("force")} onChange={(v) => handleFieldChange("force", v)} />

      </div>

      {/* ── Save button — generates COPY INTO SQL ── */}
      <SidebarSaveBtn onClick={() => {
        // Generate COPY INTO SQL from config and save as component code
        if (currentPipelineId && selectedNode) {
          const cfg = selectedNode.config as Record<string, unknown>;
          const stage = (cfg.stageName as string) || "";
          const prefix = (cfg.s3Prefix as string) || "";
          const fileType = (cfg.fileType as string) || "PARQUET";
          const credId = (cfg.credentialId as string) || "";
          const stageDb = (cfg.stageDatabase as string) || "DATAAGENTX";
          const stageSch = (cfg.stageSchema as string) || "PUBLIC";
          const targetDb = (cfg.targetDatabase as string) || "";
          const targetSch = (cfg.targetSchema as string) || "";
          const targetTbl = (cfg.targetTable as string) || "";

          if (stage) {
            // When used with a downstream Mapping node, the S3 Load node
            // acts as a pass-through — the Mapping node handles the COPY INTO.
            // The backend pipeline_service.py will regenerate proper COPY INTO
            // SQL at execution time using the s3-load template + credential resolution.
            const targetLine = targetDb && targetSch && targetTbl
              ? `-- Target: "${targetDb}"."${targetSch}"."${targetTbl}"`
              : `-- Target: resolved from downstream Mapping node`;
            const sql = [
              `-- S3 Load: ${selectedNode.label || "S3 Load"}`,
              `-- Stage: @"${stageDb}"."${stageSch}"."${stage}"${prefix ? `/${prefix}` : ""}`,
              targetLine,
              `-- File Format: ${fileType}`,
              `-- Code is generated at execution time by the pipeline service.`,
              `SELECT 1;`,
            ].join("\n");

            setComponent(nodeId, {
              code: sql,
              language: "sql",
              config: {
                ...cfg,
                credentialId: credId,
                database: stageDb,
                schema: stageSch,
                stageName: stage,
                s3Prefix: prefix,
                fileType: fileType,
                targetDatabase: targetDb,
                targetSchema: targetSch,
                targetTable: targetTbl,
              },
            }, currentPipelineId);
          }
        }
        updateNodeConfig(nodeId, { nodeConfigured: true });
        useWorkspaceStore.getState().deselectAll();
      }} />

    </div>
  );
}

// ── Target Table Selector ────────────────────────────────────────────────────

interface TargetTableSelectorProps {
  database: string;
  schema: string;
  table: string;
  onDatabaseChange: (v: string) => void;
  onSchemaChange: (v: string) => void;
  onTableChange: (v: string) => void;
}

function TargetTableSelector({
  database, schema, table,
  onDatabaseChange, onSchemaChange, onTableChange,
}: TargetTableSelectorProps) {
  const [databases, setDatabases] = useState<string[]>([]);
  const [schemas, setSchemas] = useState<string[]>([]);
  const [tables, setTables] = useState<string[]>([]);
  const [dbTree, setDbTree] = useState<Array<{ name: string; schemas?: Array<{ name: string; tables?: Array<{ name: string }> }> }>>([]);
  const [loadingDbs, setLoadingDbs] = useState(false);
  const [loadingSchemas, setLoadingSchemas] = useState(false);
  const [loadingTables, setLoadingTables] = useState(false);

  const currentPipelineId = usePipelineBuilderStore((s) => s.currentPipelineId);
  const pipelines = usePipelineBuilderStore((s) => s.pipelines);
  const runtimeId = useMemo(() => {
    if (!currentPipelineId) return "";
    const pipeline = pipelines.find((p) => p.id === currentPipelineId);
    return (pipeline as Record<string, unknown>)?.systemRuntimeId as string || "";
  }, [currentPipelineId, pipelines]);

  // Fetch databases on mount
  useEffect(() => {
    if (!runtimeId) return;
    setLoadingDbs(true);
    apiClient.post<{
      databases: Array<{ name: string; schemas?: Array<{ name: string; tables?: Array<{ name: string }> }> }>;
    }>("/schema-discovery/tree", { runtime_id: runtimeId })
      .then((res) => {
        if (res.success && res.data) {
          setDatabases(res.data.databases.map((d) => d.name));
          setDbTree(res.data.databases);
        }
      })
      .finally(() => setLoadingDbs(false));
  }, [runtimeId]);

  // Update schemas when database changes
  useEffect(() => {
    if (!database) { setSchemas([]); setTables([]); return; }
    const db = dbTree.find((d) => d.name === database);
    if (db?.schemas) {
      setSchemas(db.schemas.map((s) => s.name));
    } else {
      setSchemas([]);
    }
    setTables([]);
  }, [database, dbTree]);

  // Update tables when schema changes
  useEffect(() => {
    if (!database || !schema) { setTables([]); return; }
    const db = dbTree.find((d) => d.name === database);
    const sch = db?.schemas?.find((s) => s.name === schema);
    if (sch?.tables) {
      setTables(sch.tables.map((t) => t.name));
    } else {
      // Fetch tables if not in cache
      if (!runtimeId) return;
      setLoadingTables(true);
      apiClient.post<{
        databases: Array<{ name: string; schemas: Array<{ name: string; tables: Array<{ name: string }> }> }>;
      }>("/schema-discovery/tree", { runtime_id: runtimeId })
        .then((res) => {
          if (res.success && res.data) {
            setDbTree(res.data.databases);
            const freshDb = res.data.databases.find((d) => d.name === database);
            const freshSch = freshDb?.schemas?.find((s) => s.name === schema);
            setTables(freshSch?.tables?.map((t) => t.name) || []);
          }
        })
        .finally(() => setLoadingTables(false));
    }
  }, [database, schema, dbTree, runtimeId]);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <SidebarField label="Database">
          <select
            value={database}
            onChange={(e) => {
              onDatabaseChange(e.target.value);
              onSchemaChange("");
              onTableChange("");
            }}
            className="w-full rounded border border-gray-300 bg-white px-2.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
          >
            <option value="">{loadingDbs ? "Loading..." : "Select database..."}</option>
            {databases.map((db) => (
              <option key={db} value={db}>{db}</option>
            ))}
          </select>
        </SidebarField>
        <SidebarField label="Schema">
          <select
            value={schema}
            onChange={(e) => {
              onSchemaChange(e.target.value);
              onTableChange("");
            }}
            className="w-full rounded border border-gray-300 bg-white px-2.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
          >
            <option value="">{loadingSchemas ? "Loading..." : "Select schema..."}</option>
            {schemas.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </SidebarField>
      </div>
      <SidebarField label="Table">
        <select
          value={table}
          onChange={(e) => onTableChange(e.target.value)}
          className="w-full rounded border border-gray-300 bg-white px-2.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
        >
          <option value="">{loadingTables ? "Loading..." : "Select table..."}</option>
          {tables.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
      </SidebarField>
      {database && schema && table && (
        <div className="flex items-center gap-1.5 px-2 py-1.5 bg-green-50 border border-green-200 rounded text-xs text-green-700">
          <Icon name="check_circle" size={13} />
          <span className="font-mono">{database}.{schema}.{table}</span>
        </div>
      )}
    </div>
  );
}

// ── Inferred Columns Section ────────────────────────────────────────────────

interface InferredColumnsSectionProps {
  columns: Array<{ name: string; type: string }>;
  stageName: string;
  s3Prefix: string;
  fileType: string;
  onInfer: (stageName: string) => Promise<void>;
}

function InferredColumnsSection({ columns, stageName, s3Prefix, fileType, onInfer }: InferredColumnsSectionProps) {
  const [inferring, setInferring] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const handleInfer = useCallback(async () => {
    if (!stageName) return;
    setInferring(true);
    try {
      await onInfer(stageName);
      setExpanded(true);
    } finally {
      setInferring(false);
    }
  }, [stageName, onInfer]);

  return (
    <div className="space-y-2">
      <SectionGroup title="Column Schema" icon="view_column" />

      {/* Infer button */}
      {stageName && (
        <button
          type="button"
          onClick={handleInfer}
          disabled={inferring}
          className="w-full flex items-center justify-center gap-1.5 px-3 py-2 border border-blue-300 bg-blue-50 text-blue-700 text-xs font-medium rounded hover:bg-blue-100 transition-colors disabled:opacity-50"
        >
          <Icon name={inferring ? "hourglass_empty" : "auto_fix_high"} size={14} className={inferring ? "animate-spin" : ""} />
          {inferring ? "Inferring schema..." : "Infer Columns from Stage"}
        </button>
      )}

      {!stageName && (
        <p className="text-xs text-gray-400 italic">
          Select a stage first to infer column schema from Parquet files.
        </p>
      )}

      {/* Column list */}
      {columns.length > 0 && (
        <div className="border border-green-200 bg-green-50/50 rounded overflow-hidden">
          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            className="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-green-100/50 transition-colors"
          >
            <span className="flex items-center gap-1.5 text-xs font-semibold text-green-700">
              <Icon name="check_circle" size={13} />
              {columns.length} columns discovered
            </span>
            <Icon name={expanded ? "expand_less" : "expand_more"} size={14} className="text-green-600" />
          </button>

          {expanded && (
            <div className="border-t border-green-200 max-h-[200px] overflow-y-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-green-100/50 border-b border-green-200">
                    <th className="px-3 py-1.5 text-left font-semibold text-green-800 uppercase tracking-wider">#</th>
                    <th className="px-3 py-1.5 text-left font-semibold text-green-800 uppercase tracking-wider">Column</th>
                    <th className="px-3 py-1.5 text-left font-semibold text-green-800 uppercase tracking-wider">Type</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-green-100">
                  {columns.map((col, idx) => (
                    <tr key={col.name} className="hover:bg-green-50">
                      <td className="px-3 py-1 text-gray-400">{idx + 1}</td>
                      <td className="px-3 py-1 font-mono text-gray-800">{col.name}</td>
                      <td className="px-3 py-1 text-gray-500">{col.type}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {columns.length > 0 && (
        <p className="text-[10px] text-gray-500 leading-tight">
          These columns will be used for mapping.
        </p>
      )}
    </div>
  );
}

// ── Stage Selector with Fetch + Create ──────────────────────────────────────

interface StageSelectorProps {
  value: string;
  onChange: (v: string) => void;
  onStageCreated?: (stageName: string, database: string, schema: string, s3Url: string) => void;
  error?: string;
  credentialId?: string;
}

interface StageOption {
  name: string;
  url: string;
  database_name: string;
  schema_name: string;
  stage_type: string;
}

function StageSelector({ value, onChange, onStageCreated, error, credentialId }: StageSelectorProps) {
  const [stages, setStages] = useState<StageOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);

  // Create stage form state
  const [newStageName, setNewStageName] = useState("");
  const [newStageUrl, setNewStageUrl] = useState("");
  const [newStageDb, setNewStageDb] = useState("");
  const [newStageSchema, setNewStageSchema] = useState("");
  const [newStageFormat, setNewStageFormat] = useState("PARQUET");
  const [createError, setCreateError] = useState("");
  const [showS3Browser, setShowS3Browser] = useState(false);

  // Credential ID for S3 browser — passed from parent S3LoadSidebar
  const s3BrowserCredentialId = credentialId || "";

  // Database/Schema dropdown state
  const [databases, setDatabases] = useState<string[]>([]);
  const [schemas, setSchemas] = useState<string[]>([]);
  const [dbTree, setDbTree] = useState<Array<{ name: string; schemas?: Array<{ name: string }> }>>([]);
  const [loadingDbs, setLoadingDbs] = useState(false);
  const [loadingSchemas, setLoadingSchemas] = useState(false);

  // Get runtime ID from the pipeline builder store
  const currentPipelineId = usePipelineBuilderStore((s) => s.currentPipelineId);
  const pipelines = usePipelineBuilderStore((s) => s.pipelines);
  const runtimeId = useMemo(() => {
    if (!currentPipelineId) return "";
    const pipeline = pipelines.find((p) => p.id === currentPipelineId);
    return (pipeline as Record<string, unknown>)?.systemRuntimeId as string || "";
  }, [currentPipelineId, pipelines]);

  // Fetch stages on mount and when runtime changes
  useEffect(() => {
    if (!runtimeId) return;
    fetchStages();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runtimeId]);

  const fetchStages = useCallback(async () => {
    if (!runtimeId) return;
    setLoading(true);
    try {
      const res = await apiClient.post<{
        stages: StageOption[];
        runtime_type: string;
        resolution_mode: string;
      }>("/schema-discovery/stages", { runtime_id: runtimeId });

      if (res.success && res.data) {
        setStages(res.data.stages || []);
      }
    } catch (e) {
      // Silently fail — user can still type manually
    } finally {
      setLoading(false);
    }
  }, [runtimeId]);

  // Fetch databases when create form opens
  const fetchDatabases = useCallback(async () => {
    if (!runtimeId) return;
    setLoadingDbs(true);
    try {
      const res = await apiClient.post<{
        databases: Array<{ name: string; schemas?: Array<{ name: string }> }>;
        runtime_type: string;
        resolution_mode: string;
      }>("/schema-discovery/tree", { runtime_id: runtimeId });

      if (res.success && res.data) {
        const dbNames = res.data.databases.map((d) => d.name);
        setDatabases(dbNames);
        // Cache the full tree for schema lookups
        setDbTree(res.data.databases);
      }
    } catch (e) {
      // Silently fail
    } finally {
      setLoadingDbs(false);
    }
  }, [runtimeId]);

  // Fetch schemas when database is selected
  const fetchSchemas = useCallback(async (database: string) => {
    if (!runtimeId || !database) {
      setSchemas([]);
      return;
    }
    setLoadingSchemas(true);
    try {
      // First try to use cached tree data
      const cachedDb = dbTree.find((d) => d.name === database);
      if (cachedDb && cachedDb.schemas && cachedDb.schemas.length > 0) {
        setSchemas(cachedDb.schemas.map((s) => s.name));
        setLoadingSchemas(false);
        return;
      }

      // Fallback: re-fetch the tree
      const res = await apiClient.post<{
        databases: Array<{ name: string; schemas: Array<{ name: string }> }>;
        runtime_type: string;
        resolution_mode: string;
      }>("/schema-discovery/tree", { runtime_id: runtimeId });

      if (res.success && res.data) {
        const db = res.data.databases.find((d) => d.name === database);
        setSchemas(db?.schemas?.map((s) => s.name) || []);
        setDbTree(res.data.databases);
      }
    } catch (e) {
      // Silently fail
    } finally {
      setLoadingSchemas(false);
    }
  }, [runtimeId, dbTree]);

  // Fetch databases when create form opens
  useEffect(() => {
    if (showCreate && runtimeId && databases.length === 0) {
      fetchDatabases();
    }
  }, [showCreate, runtimeId, databases.length, fetchDatabases]);

  // Fetch schemas when database changes
  useEffect(() => {
    if (newStageDb) {
      fetchSchemas(newStageDb);
    }
  }, [newStageDb, fetchSchemas]);

  const handleCreateStage = useCallback(async () => {
    if (!newStageName || !newStageUrl) {
      setCreateError("Stage name and S3 URL are required");
      return;
    }
    setCreating(true);
    setCreateError("");

    try {
      const res = await apiClient.post<{ status: string; sql: string; error?: string }>(
        "/schema-discovery/create-stage",
        {
          runtime_id: runtimeId,
          database: newStageDb || undefined,
          schema: newStageSchema || "PUBLIC",
          stage_name: newStageName,
          url: newStageUrl,
          file_format: newStageFormat || undefined,
          credential_id: credentialId || undefined,
        },
      );

      if (res.success && res.data?.status === "success") {
        // Select the newly created stage and persist database/schema
        onChange(newStageName);
        if (onStageCreated) {
          onStageCreated(newStageName, newStageDb, newStageSchema || "PUBLIC", newStageUrl);
        }
        setShowCreate(false);
        setNewStageName("");
        setNewStageUrl("");
        // Refresh the list
        await fetchStages();
      } else {
        setCreateError(res.data?.error || res.message || "Failed to create stage");
      }
    } catch (e) {
      setCreateError(String(e));
    } finally {
      setCreating(false);
    }
  }, [runtimeId, newStageName, newStageUrl, newStageDb, newStageSchema, newStageFormat, onChange, fetchStages]);

  return (
    <div className="space-y-2">
      <SidebarField label="Stage" error={error}>
        <div className="flex gap-1.5">
          <select
            value={value}
            onChange={(e) => {
              const selectedName = e.target.value;
              onChange(selectedName);
              // Persist the stage's actual database and schema from the fetched metadata
              if (selectedName && onStageCreated) {
                const selectedStage = stages.find((s) => s.name === selectedName);
                if (selectedStage) {
                  onStageCreated(selectedName, selectedStage.database_name, selectedStage.schema_name, selectedStage.url);
                }
              }
            }}
            className="flex-1 rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 truncate focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            title={value || "Select a stage"}
          >
            <option value="">{loading ? "Loading stages..." : "Select a stage..."}</option>
            {stages.map((s, idx) => (
              <option key={`${s.database_name}.${s.schema_name}.${s.name}_${idx}`} value={s.name}>
                {s.name.length > 25 ? s.name.slice(0, 25) + "…" : s.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={fetchStages}
            className="p-2 border border-gray-300 rounded text-gray-500 hover:text-blue-600 hover:border-blue-300 transition-colors"
            title="Refresh stages"
          >
            <Icon name="refresh" size={16} />
          </button>
          <button
            type="button"
            onClick={() => setShowCreate(!showCreate)}
            className="p-2 border border-gray-300 rounded text-gray-500 hover:text-blue-600 hover:border-blue-300 transition-colors"
            title="Create new stage"
          >
            <Icon name="add" size={16} />
          </button>
        </div>
      </SidebarField>

      {/* Create Stage inline form */}
      {showCreate && (
        <div className="border border-blue-200 bg-blue-50/50 rounded p-3 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-700 uppercase tracking-wider">Create New Stage</span>
            <button type="button" onClick={() => setShowCreate(false)} className="text-gray-400 hover:text-gray-600">
              <Icon name="close" size={14} />
            </button>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs text-gray-600">Stage Name *</label>
            <input
              type="text"
              value={newStageName}
              onChange={(e) => setNewStageName(e.target.value)}
              placeholder="e.g. my_s3_stage"
              className="w-full rounded border border-gray-300 bg-white px-2.5 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs text-gray-600">S3 URL *</label>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={newStageUrl}
                onChange={(e) => setNewStageUrl(e.target.value)}
                placeholder="s3://bucket-name/path/"
                className="flex-1 rounded border border-gray-300 bg-white px-2.5 py-1.5 text-sm font-mono focus:border-blue-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowS3Browser(!showS3Browser)}
                className={`p-1.5 border rounded transition-colors shrink-0 ${
                  showS3Browser
                    ? "border-blue-500 bg-blue-50 text-blue-600"
                    : "border-gray-300 text-gray-500 hover:text-blue-600 hover:border-blue-300"
                }`}
                title="Browse S3"
              >
                <Icon name="folder_open" size={16} />
              </button>
            </div>
          </div>

          {/* S3 File Browser */}
          {showS3Browser && s3BrowserCredentialId && (
            <S3FileBrowser
              credentialId={s3BrowserCredentialId}
              fileFilter={["parquet", "csv", "json", "avro", "orc"]}
              onSelect={(s3Url) => {
                setNewStageUrl(s3Url);
                setShowS3Browser(false);
              }}
              onClose={() => setShowS3Browser(false)}
            />
          )}

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5">
              <label className="block text-xs text-gray-600">Database</label>
              <select
                value={newStageDb}
                onChange={(e) => setNewStageDb(e.target.value)}
                className="w-full rounded border border-gray-300 bg-white px-2.5 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
              >
                <option value="">{loadingDbs ? "Loading..." : "Select database..."}</option>
                {databases.map((db) => (
                  <option key={db} value={db}>{db}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs text-gray-600">Schema</label>
              <select
                value={newStageSchema}
                onChange={(e) => setNewStageSchema(e.target.value)}
                className="w-full rounded border border-gray-300 bg-white px-2.5 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
              >
                <option value="">{loadingSchemas ? "Loading..." : "Select schema..."}</option>
                {schemas.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs text-gray-600">File Format</label>
            <select
              value={newStageFormat}
              onChange={(e) => setNewStageFormat(e.target.value)}
              className="w-full rounded border border-gray-300 bg-white px-2.5 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
            >
              <option value="PARQUET">PARQUET</option>
              <option value="CSV">CSV</option>
              <option value="JSON">JSON</option>
              <option value="AVRO">AVRO</option>
              <option value="ORC">ORC</option>
            </select>
          </div>

          {createError && (
            <p className="text-xs text-red-500">{createError}</p>
          )}

          <button
            type="button"
            onClick={handleCreateStage}
            disabled={creating}
            className="w-full rounded bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 transition-colors disabled:opacity-50"
          >
            {creating ? "Creating..." : "Create Stage"}
          </button>
        </div>
      )}
    </div>
  );
}

// ── Column Mapping Editor ───────────────────────────────────────────────────

interface ColumnMapping {
  source: string;  // Parquet column name
  target: string;  // Snowflake column name
  type: string;    // Data type (e.g., VARCHAR, INTEGER)
}

interface ColumnMappingEditorProps {
  mappings: ColumnMapping[];
  onChange: (mappings: ColumnMapping[]) => void;
}

function ColumnMappingEditor({ mappings, onChange }: ColumnMappingEditorProps) {
  const addMapping = useCallback(() => {
    onChange([...mappings, { source: "", target: "", type: "VARCHAR" }]);
  }, [mappings, onChange]);

  const removeMapping = useCallback((index: number) => {
    onChange(mappings.filter((_, i) => i !== index));
  }, [mappings, onChange]);

  const updateMapping = useCallback((index: number, field: keyof ColumnMapping, value: string) => {
    const updated = mappings.map((m, i) => i === index ? { ...m, [field]: value } : m);
    onChange(updated);
  }, [mappings, onChange]);

  return (
    <div className="space-y-2">
      {mappings.length > 0 && (
        <div className="grid grid-cols-[1fr_1fr_80px_24px] gap-1 text-xs text-gray-500 font-semibold uppercase tracking-wider px-0.5">
          <span>Parquet Col</span>
          <span>Snowflake Col</span>
          <span>Type</span>
          <span></span>
        </div>
      )}

      {mappings.map((mapping, index) => (
        <div key={index} className="grid grid-cols-[1fr_1fr_80px_24px] gap-1 items-center">
          <input
            type="text"
            value={mapping.source}
            onChange={(e) => updateMapping(index, "source", e.target.value)}
            placeholder="parquet_col"
            className="rounded border border-gray-300 bg-white px-2 py-1.5 text-xs font-mono focus:border-blue-500 focus:outline-none"
          />
          <input
            type="text"
            value={mapping.target}
            onChange={(e) => updateMapping(index, "target", e.target.value)}
            placeholder="sf_col"
            className="rounded border border-gray-300 bg-white px-2 py-1.5 text-xs font-mono focus:border-blue-500 focus:outline-none"
          />
          <select
            value={mapping.type}
            onChange={(e) => updateMapping(index, "type", e.target.value)}
            className="rounded border border-gray-300 bg-white px-1 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
          >
            <option value="VARCHAR">VARCHAR</option>
            <option value="INTEGER">INTEGER</option>
            <option value="NUMBER">NUMBER</option>
            <option value="FLOAT">FLOAT</option>
            <option value="BOOLEAN">BOOLEAN</option>
            <option value="DATE">DATE</option>
            <option value="TIMESTAMP">TIMESTAMP</option>
            <option value="VARIANT">VARIANT</option>
          </select>
          <button
            type="button"
            onClick={() => removeMapping(index)}
            className="p-0.5 text-gray-400 hover:text-red-500 transition-colors"
            title="Remove"
          >
            <Icon name="close" size={14} />
          </button>
        </div>
      ))}

      <button
        type="button"
        onClick={addMapping}
        className="flex items-center gap-1.5 text-xs text-blue-600 hover:text-blue-700 font-medium py-1"
      >
        <Icon name="add" size={14} />
        Add Column Mapping
      </button>

      {mappings.length === 0 && (
        <p className="text-xs text-gray-400 italic">
          No mappings — Snowflake will load columns by position or use Match by Column Name.
        </p>
      )}
    </div>
  );
}
