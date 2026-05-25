"use client";

import React, { useState, useCallback, useMemo } from "react";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { useCloudCredentialsStore } from "@/stores/cloud-credentials-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { usePipelineComponentsStore } from "@/stores/pipeline-components-store";
import { Icon } from "@/components/ui/icon";
import { s3LoadConfigSchema } from "@/lib/pipeline-workspace/schemas/s3-load-schema";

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

  if (!selectedNode) return null;

  const str  = (k: string) => config[k] as string ?? "";
  const bool = (k: string) => config[k] as boolean ?? false;
  const num  = (k: string) => config[k] as number | undefined;

  const credentialOptions = credentials.map((c) => ({
    label: `${c.credential_name} (${c.aws_access_key_id.slice(0, 8)}...)`,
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

        <SectionGroup title="Stage" icon="storage" />

        <SidebarField label="Stage Name" error={errors.stageName}>
          <SidebarTextInput value={str("stageName")} onChange={(v) => handleFieldChange("stageName", v)}
            placeholder="e.g. my_s3_stage" icon="storage" />
        </SidebarField>

        <SidebarField label="S3 Object Prefix" optional>
          <SidebarTextInput value={str("s3Prefix")} onChange={(v) => handleFieldChange("s3Prefix", v)}
            placeholder="e.g. data/2024/" />
        </SidebarField>

        <SidebarField label="Pattern (regex)" optional>
          <SidebarTextInput value={str("pattern")} onChange={(v) => handleFieldChange("pattern", v)}
            placeholder="e.g. .*\\.csv" />
        </SidebarField>

        <SectionGroup title="Authentication" icon="key" />

        <SidebarField label="Cloud Credential">
          <SidebarSelect value={str("credentialId")} onChange={(v) => handleFieldChange("credentialId", v)}>
            <option value="">Select credential...</option>
            {credentialOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </SidebarSelect>
        </SidebarField>

        <SectionGroup title="Encryption" icon="lock" />

        <SidebarField label="Encryption Type" optional>
          <SidebarTextInput value={str("encryptionType")} onChange={(v) => handleFieldChange("encryptionType", v)}
            placeholder="e.g. AWS_SSE_S3" />
        </SidebarField>

        <SidebarField label="Encryption Key" optional>
          <SidebarTextInput value={str("encryptionKey")} onChange={(v) => handleFieldChange("encryptionKey", v)}
            placeholder="Encryption key" />
        </SidebarField>

        <SectionGroup title="Target" icon="table_chart" />

        <SidebarField label="Warehouse" error={errors.warehouse}>
          <SidebarTextInput value={str("warehouse")} onChange={(v) => handleFieldChange("warehouse", v)}
            placeholder="e.g. COMPUTE_WH" icon="corporate_fare" />
        </SidebarField>

        <SidebarField label="Database" error={errors.database}>
          <SidebarTextInput value={str("database")} onChange={(v) => handleFieldChange("database", v)}
            placeholder="e.g. MY_DB" icon="database" />
        </SidebarField>

        <SidebarField label="Schema" error={errors.schema}>
          <SidebarTextInput value={str("schema")} onChange={(v) => handleFieldChange("schema", v)}
            placeholder="e.g. PUBLIC" icon="schema" />
        </SidebarField>

        <SidebarField label="Target Table" error={errors.targetTable}>
          <SidebarTextInput value={str("targetTable")} onChange={(v) => handleFieldChange("targetTable", v)}
            placeholder="e.g. my_table" icon="table_rows" />
        </SidebarField>

        <SidebarField label="Load Columns" optional>
          <SidebarTextInput value={str("loadColumns")} onChange={(v) => handleFieldChange("loadColumns", v)}
            placeholder="e.g. col1, col2, col3" />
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

        <SidebarField label="Field Delimiter" optional>
          <SidebarTextInput value={str("fieldDelimiter")} onChange={(v) => handleFieldChange("fieldDelimiter", v)}
            placeholder="e.g. ," />
        </SidebarField>

        <SidebarField label="Record Delimiter" optional>
          <SidebarTextInput value={str("recordDelimiter")} onChange={(v) => handleFieldChange("recordDelimiter", v)}
            placeholder="e.g. \\n" />
        </SidebarField>

        <SidebarField label="Skip Header Rows" optional>
          <div className="relative">
            <input type="number" value={num("skipHeader") ?? ""} min={0}
              onChange={(e) => handleFieldChange("skipHeader", e.target.value ? Number(e.target.value) : undefined)}
              placeholder="0"
              className="w-full border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none" />
          </div>
        </SidebarField>

        <SidebarCheckbox id="skipBlankLines" label="Skip Blank Lines"
          checked={bool("skipBlankLines")} onChange={(v) => handleFieldChange("skipBlankLines", v)} />

        <SidebarField label="Date Format" optional>
          <SidebarTextInput value={str("dateFormat")} onChange={(v) => handleFieldChange("dateFormat", v)}
            placeholder="e.g. YYYY-MM-DD" />
        </SidebarField>

        <SidebarField label="Null If" optional>
          <SidebarTextInput value={str("nullIf")} onChange={(v) => handleFieldChange("nullIf", v)}
            placeholder="e.g. \\N, NULL" />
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

        <SidebarCheckbox id="errorOnColumnCountMismatch" label="Error on Column Count Mismatch"
          checked={bool("errorOnColumnCountMismatch")} onChange={(v) => handleFieldChange("errorOnColumnCountMismatch", v)} />

        <SidebarCheckbox id="emptyFieldAsNull" label="Empty Field as Null"
          checked={bool("emptyFieldAsNull")} onChange={(v) => handleFieldChange("emptyFieldAsNull", v)} />

        <SidebarCheckbox id="replaceInvalidCharacters" label="Replace Invalid Characters"
          checked={bool("replaceInvalidCharacters")} onChange={(v) => handleFieldChange("replaceInvalidCharacters", v)} />

        <SidebarField label="Encoding Type" optional>
          <SidebarTextInput value={str("encodingType")} onChange={(v) => handleFieldChange("encodingType", v)}
            placeholder="e.g. UTF8" />
        </SidebarField>

        <SectionGroup title="Options" icon="tune" />

        <SidebarCheckbox id="purge" label="Purge Files after Load"
          checked={bool("purge")} onChange={(v) => handleFieldChange("purge", v)} />

        <SidebarCheckbox id="truncateColumns" label="Truncate Columns"
          checked={bool("truncateColumns")} onChange={(v) => handleFieldChange("truncateColumns", v)} />

        <SidebarCheckbox id="force" label="Force Load"
          checked={bool("force")} onChange={(v) => handleFieldChange("force", v)} />

      </div>

      {/* ── Save button — identical to RewriteTableConfig ── */}
      <SidebarSaveBtn onClick={() => useWorkspaceStore.getState().deselectAll()} />

    </div>
  );
}
