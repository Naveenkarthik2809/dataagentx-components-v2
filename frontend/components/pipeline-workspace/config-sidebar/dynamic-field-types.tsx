"use client";

import React, { useState, useCallback, useMemo, useEffect, useRef, KeyboardEvent } from "react";
import { Icon } from "@/components/ui/icon";
import { useConnectorsStore } from "@/stores/connectors-store";
import { useDataSourcesStore } from "@/stores/data-sources-store";
import { useConnectionIntrospectionStore } from "@/stores/connection-introspection-store";
import { useCloudCredentialsStore } from "@/stores/cloud-credentials-store";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import {
  DynamicFormRenderer,
  type DynamicFormRendererHandle,
} from "@/components/data/connection-wizard/dynamic-form-renderer";
import type { AuthField } from "@/lib/mock/generators/connection-wizard";
import type { ConfigField } from "@/lib/pipeline-workspace/types";
import { S3FileBrowser } from "@/components/pipeline-workspace/s3-file-browser";
import { apiClient } from "@/lib/api/client";

// ── Email Tags Input ─────────────────────────────────────────────────────────

export function EmailTagsField({
  field,
  value,
  onChange,
}: {
  field: ConfigField;
  value: string[];
  onChange: (val: string[]) => void;
}) {
  const [inputVal, setInputVal] = useState("");
  const tags = Array.isArray(value) ? value : [];

  const addTag = (raw: string) => {
    const trimmed = raw.trim().replace(/,$/, "").trim();
    if (trimmed && !tags.includes(trimmed)) onChange([...tags, trimmed]);
    setInputVal("");
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addTag(inputVal);
    } else if (e.key === "Backspace" && !inputVal && tags.length > 0) {
      onChange(tags.slice(0, -1));
    }
  };

  return (
    <div className="flex min-h-[38px] flex-wrap gap-1.5 rounded-lg border border-outline/30 bg-surface-container-lowest px-3 py-2 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary transition-colors">
      {tags.map((tag, i) => (
        <span
          key={i}
          className="inline-flex items-center gap-1 rounded bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary"
        >
          {tag}
          <button
            type="button"
            onClick={() => onChange(tags.filter((_, j) => j !== i))}
            className="hover:text-error"
          >
            <Icon name="close" size={11} />
          </button>
        </span>
      ))}
      <input
        type="text"
        value={inputVal}
        onChange={(e) => setInputVal(e.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={() => {
          if (inputVal.trim()) addTag(inputVal);
        }}
        placeholder={
          tags.length === 0
            ? (field.description ?? "Enter value and press Enter")
            : ""
        }
        className="min-w-[140px] flex-1 bg-transparent text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none"
      />
    </div>
  );
}

// ── HTML Textarea ────────────────────────────────────────────────────────────

export function HtmlTextareaField({
  field,
  value,
  onChange,
}: {
  field: ConfigField;
  value: string;
  onChange: (val: string) => void;
}) {
  const [useHtml, setUseHtml] = useState(false);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-end gap-2">
        <label className="flex cursor-pointer items-center gap-1.5 text-xs text-on-surface-variant">
          <input
            type="checkbox"
            checked={useHtml}
            onChange={(e) => setUseHtml(e.target.checked)}
            className="h-3.5 w-3.5 accent-primary"
          />
          HTML mode
        </label>
      </div>
      <textarea
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
        placeholder={(field as any).placeholder ?? field.description ?? ""}
        rows={8}
        className={`w-full resize-y rounded-lg border border-outline/30 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary ${useHtml ? "font-mono text-xs" : ""}`}
      />
    </div>
  );
}

// ── Connection Auth Field ────────────────────────────────────────────────────
// Renders a connector selector + auth method fields + test connection button.
// Replaces the multi-stage wizard approach.

export function ConnectionAuthField({
  field,
  value,
  onChange,
  nodeId,
}: {
  field: ConfigField;
  value: unknown;
  onChange: (val: unknown) => void;
  nodeId: string;
}) {
  const connectors = useConnectorsStore((s) => s.data);
  const dataSources = useDataSourcesStore((s) => s.data);
  const dataSourcesLoading = useDataSourcesStore((s) => s.loading);
  const fetchIfStale = useDataSourcesStore((s) => s.fetchIfStale);
  const {
    testConnection,
    testResult,
    testLoading,
    testError,
    reset: resetIntrospection,
  } = useConnectionIntrospectionStore();

  const connectorSlug = (field as any).connectorSlug ?? "";
  const currentValue = (value as Record<string, unknown>) ?? {};
  const connectionId = (currentValue.connectionId as string) ?? "";

  const [authConfig, setAuthConfig] = useState<Record<string, unknown>>(
    (currentValue.authConfig as Record<string, unknown>) ?? {},
  );
  const [selectedMethodId, setSelectedMethodId] = useState("");
  const [showExistingConnections, setShowExistingConnections] = useState(true);
  const formRef = useRef<DynamicFormRendererHandle>(null);

  useEffect(() => { fetchIfStale(); }, [fetchIfStale]);

  // Match connector by slug
  const matchedConnector = useMemo(() =>
    connectors.find((c) => {
      const slug = (c as unknown as { slug?: string }).slug ?? "";
      return slug === connectorSlug || c.icon === connectorSlug || c.name.toLowerCase().includes(connectorSlug);
    }) ?? null,
  [connectors, connectorSlug]);

  const authMethods = useMemo(() => {
    if (!matchedConnector) return [];
    const cap = (matchedConnector as unknown as { capabilities?: { auth_methods?: Array<{ id: string; name: string; description: string; fields: AuthField[] }> } }).capabilities;
    return cap?.auth_methods ?? [];
  }, [matchedConnector]);

  useEffect(() => {
    if (authMethods.length > 0 && !selectedMethodId) setSelectedMethodId(authMethods[0].id);
  }, [authMethods, selectedMethodId]);

  const activeMethod = useMemo(
    () => authMethods.find((m) => m.id === selectedMethodId) ?? null,
    [authMethods, selectedMethodId],
  );

  // Existing data sources for this connector type
  const matchingDataSources = useMemo(() =>
    dataSources.filter((ds) => {
      const dsType = ((ds as unknown as Record<string, unknown>).type as string ?? "").toLowerCase();
      const dsCt = (ds.connectorType ?? "").toLowerCase();
      return dsType === connectorSlug || dsCt === connectorSlug || dsCt.includes(connectorSlug);
    }),
  [dataSources, connectorSlug]);

  const handleSelectExisting = (dsId: string) => {
    onChange({ connectionId: dsId, authConfig: {} });
  };

  const handleTestConnection = async () => {
    if (!matchedConnector) return;
    const values = formRef.current?.getValues() ?? authConfig;
    await testConnection(matchedConnector.icon ?? connectorSlug, values);
    setAuthConfig(values);
    onChange({ connectionId: "", authConfig: values, authMethodId: selectedMethodId });
  };

  return (
    <div className="space-y-3 rounded-lg border border-outline/20 bg-surface-container-low/30 p-3">
      <h4 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
        <Icon name="lock" size={13} className="text-primary" />
        {field.label}
      </h4>

      {/* Existing connections toggle */}
      {matchingDataSources.length > 0 && (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setShowExistingConnections(!showExistingConnections)}
            className="flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
          >
            <Icon name={showExistingConnections ? "expand_less" : "expand_more"} size={14} />
            {showExistingConnections ? "Hide" : "Show"} existing connections ({matchingDataSources.length})
          </button>
          {showExistingConnections && (
            <div className="space-y-1.5 max-h-32 overflow-y-auto">
              {matchingDataSources.map((ds) => (
                <button
                  key={ds.id}
                  type="button"
                  onClick={() => handleSelectExisting(ds.id)}
                  className={`w-full flex items-center gap-2 rounded px-2.5 py-2 text-left text-xs transition-colors ${
                    connectionId === ds.id
                      ? "bg-primary/10 border border-primary/40 text-primary"
                      : "bg-surface-container-lowest border border-outline/20 hover:border-primary/30 text-on-surface"
                  }`}
                >
                  <Icon name="database" size={14} />
                  <span className="flex-1 truncate">{ds.name}</span>
                  {connectionId === ds.id && <Icon name="check_circle" size={14} className="text-primary" />}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Auth method selector + fields */}
      {authMethods.length > 1 && (
        <div className="space-y-1">
          <label className="block text-xs font-medium text-on-surface-variant">Auth Method</label>
          <select
            value={selectedMethodId}
            onChange={(e) => setSelectedMethodId(e.target.value)}
            className="w-full rounded border border-outline/30 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          >
            {authMethods.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
        </div>
      )}

      {activeMethod && (
        <DynamicFormRenderer
          ref={formRef}
          fields={activeMethod.fields}
          defaultValues={authConfig}
          onSubmit={(values) => {
            setAuthConfig(values);
            onChange({ connectionId: "", authConfig: values, authMethodId: selectedMethodId });
          }}
        />
      )}

      {/* Test connection button */}
      <button
        type="button"
        onClick={handleTestConnection}
        disabled={testLoading}
        className="w-full flex items-center justify-center gap-2 rounded bg-surface-container-high border border-outline/30 px-3 py-2 text-xs font-medium text-on-surface hover:bg-surface-container-highest transition-colors disabled:opacity-60"
      >
        {testLoading ? (
          <svg className="h-3.5 w-3.5 animate-spin" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
        ) : (
          <Icon name="power" size={14} />
        )}
        {testLoading ? "Testing..." : "Test Connection"}
      </button>

      {/* Test result feedback */}
      {testResult && (
        <div className={`flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs ${
          testResult.success
            ? "bg-green-50 text-green-700 border border-green-200"
            : "bg-red-50 text-red-700 border border-red-200"
        }`}>
          <Icon name={testResult.success ? "check_circle" : "error"} size={14} />
          {testResult.success ? "Connection successful" : (testError ?? "Connection failed")}
        </div>
      )}
    </div>
  );
}

// ── File Browser Field ───────────────────────────────────────────────────────
// Renders a text input with a browse button that opens the S3 file browser.

export function FileBrowserField({
  field,
  value,
  onChange,
  nodeId,
}: {
  field: ConfigField;
  value: string;
  onChange: (val: string) => void;
  nodeId: string;
}) {
  const [browserOpen, setBrowserOpen] = useState(false);
  const nodes = useWorkspaceStore((s) => s.nodes);
  const selectedNode = useMemo(() => nodes.find((n) => n.id === nodeId), [nodes, nodeId]);
  const config = (selectedNode?.config ?? {}) as Record<string, unknown>;

  // Resolve credentialId from the node config (set by connection-auth field)
  const credentialId = (config.credentialId as string) ?? "";
  const fileFilter = (field as any).fileFilter ?? [];

  return (
    <div className="space-y-2">
      <div className="flex gap-1.5">
        <input
          type="text"
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder={(field as any).placeholder ?? field.description ?? ""}
          className="flex-1 rounded-lg border border-outline/30 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />
        {credentialId && (
          <button
            type="button"
            onClick={() => setBrowserOpen(!browserOpen)}
            className={`p-2 border rounded-lg transition-colors shrink-0 ${
              browserOpen
                ? "border-primary bg-primary/10 text-primary"
                : "border-outline/30 text-on-surface-variant hover:text-primary hover:border-primary/30"
            }`}
            title="Browse S3"
          >
            <Icon name="folder_open" size={14} />
          </button>
        )}
      </div>
      {browserOpen && credentialId && (
        <S3FileBrowser
          credentialId={credentialId}
          fileFilter={fileFilter}
          onSelect={(_s3Url, _bucket, prefix) => {
            onChange(prefix);
            setBrowserOpen(false);
          }}
          onClose={() => setBrowserOpen(false)}
        />
      )}
    </div>
  );
}

// ── Stage Selector Field ─────────────────────────────────────────────────────
// Renders a dropdown of available Snowflake stages with option to create new.

interface StageOption {
  name: string;
  url?: string;
}

export function StageSelectorField({
  field,
  value,
  onChange,
  nodeId,
}: {
  field: ConfigField;
  value: string;
  onChange: (val: string) => void;
  nodeId: string;
}) {
  const [stages, setStages] = useState<StageOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [newStageName, setNewStageName] = useState("");
  const [newStageUrl, setNewStageUrl] = useState("");
  const [creating, setCreating] = useState(false);

  const nodes = useWorkspaceStore((s) => s.nodes);
  const selectedNode = useMemo(() => nodes.find((n) => n.id === nodeId), [nodes, nodeId]);
  const config = (selectedNode?.config ?? {}) as Record<string, unknown>;
  const credentialId = (config.credentialId as string) ?? "";
  const currentPipelineId = usePipelineBuilderStore((s) => s.currentPipelineId);

  // Fetch available stages
  const fetchStages = useCallback(async () => {
    if (!currentPipelineId) return;
    setLoading(true);
    try {
      const res = await apiClient.get<{ data: StageOption[] }>(`/pipelines/${currentPipelineId}/stages`);
      if (res.data?.data) {
        setStages(res.data.data);
      }
    } catch {
      // Non-critical — user can still type manually
    } finally {
      setLoading(false);
    }
  }, [currentPipelineId]);

  useEffect(() => { fetchStages(); }, [fetchStages]);

  const handleCreate = async () => {
    if (!newStageName.trim() || !currentPipelineId) return;
    setCreating(true);
    try {
      await apiClient.post(`/pipelines/${currentPipelineId}/stages`, {
        name: newStageName.trim(),
        url: newStageUrl.trim(),
        credential_id: credentialId,
      });
      onChange(newStageName.trim());
      setShowCreate(false);
      setNewStageName("");
      setNewStageUrl("");
      fetchStages();
    } catch {
      // Handle error
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="relative">
        <select
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-lg border border-outline/30 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        >
          <option value="">Select stage...</option>
          {stages.map((s) => (
            <option key={s.name} value={s.name}>{s.name}</option>
          ))}
        </select>
        {loading && (
          <div className="absolute right-8 top-1/2 -translate-y-1/2">
            <svg className="h-3.5 w-3.5 animate-spin text-on-surface-variant/40" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
          </div>
        )}
      </div>

      {!showCreate ? (
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="flex items-center gap-1 text-xs font-medium text-primary hover:underline"
        >
          <Icon name="add" size={14} />
          Create new stage
        </button>
      ) : (
        <div className="space-y-2 rounded border border-outline/20 bg-surface-container-low/50 p-2.5">
          <input
            type="text"
            value={newStageName}
            onChange={(e) => setNewStageName(e.target.value)}
            placeholder="Stage name"
            className="w-full rounded border border-outline/30 bg-surface-container-lowest px-2.5 py-1.5 text-xs text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none"
          />
          <input
            type="text"
            value={newStageUrl}
            onChange={(e) => setNewStageUrl(e.target.value)}
            placeholder="S3 URL (s3://bucket/path)"
            className="w-full rounded border border-outline/30 bg-surface-container-lowest px-2.5 py-1.5 text-xs text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleCreate}
              disabled={creating || !newStageName.trim()}
              className="flex-1 rounded bg-primary px-2.5 py-1.5 text-xs font-medium text-on-primary hover:opacity-90 disabled:opacity-60"
            >
              {creating ? "Creating..." : "Create"}
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded border border-outline/30 px-2.5 py-1.5 text-xs text-on-surface-variant hover:text-on-surface"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
