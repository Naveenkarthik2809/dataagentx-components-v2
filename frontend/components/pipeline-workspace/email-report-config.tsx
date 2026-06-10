"use client";

import React, { useState, useMemo, useCallback, useEffect, useRef, KeyboardEvent } from "react";
import { Icon } from "@/components/ui/icon";
import { useConnectorsStore } from "@/stores/connectors-store";
import { useDataSourcesStore } from "@/stores/data-sources-store";
import { useConnectionIntrospectionStore } from "@/stores/connection-introspection-store";
import { usePipelineNodeTypesStore } from "@/stores/pipeline-node-types-store";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import {
  DynamicFormRenderer,
  type DynamicFormRendererHandle,
} from "@/components/data/connection-wizard/dynamic-form-renderer";
import type { AuthField } from "@/lib/mock/generators/connection-wizard";

// ── Types ────────────────────────────────────────────────────────────────────

interface EmailReportConfigProps {
  nodeId: string;
  currentConfig: Record<string, unknown>;
  onFieldChange: (field: string, value: unknown) => void;
}

interface ConfigField {
  name: string;
  type: string;
  label: string;
  description?: string;
  order?: number;
  optional?: boolean;
  defaultValue?: unknown;
  placeholder?: string;
  options?: Array<{ label: string; value: string }>;
  validation?: { required?: boolean };
}

const SMTP_CONNECTOR_SLUG = "smtp";

// ── Email Tags Input ─────────────────────────────────────────────────────────

function EmailTagsInput({
  value,
  onChange,
  placeholder,
}: {
  value: string[];
  onChange: (tags: string[]) => void;
  placeholder?: string;
}) {
  const [inputVal, setInputVal] = useState("");

  const addTag = (raw: string) => {
    const trimmed = raw.trim().replace(/,$/, "").trim();
    if (trimmed && !value.includes(trimmed)) onChange([...value, trimmed]);
    setInputVal("");
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addTag(inputVal); }
    else if (e.key === "Backspace" && !inputVal && value.length > 0) onChange(value.slice(0, -1));
  };

  return (
    <div className="flex min-h-[38px] flex-wrap gap-1.5 border border-outline-variant bg-surface-container-lowest px-3 py-2 focus-within:border-primary transition-colors">
      {value.map((tag, i) => (
        <span key={i} className="inline-flex items-center gap-1 bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
          {tag}
          <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} className="hover:text-error">
            <Icon name="close" size={11} />
          </button>
        </span>
      ))}
      <input
        type="text"
        value={inputVal}
        onChange={(e) => setInputVal(e.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={() => { if (inputVal.trim()) addTag(inputVal); }}
        placeholder={value.length === 0 ? (placeholder ?? "Enter email and press Enter") : ""}
        className="min-w-[140px] flex-1 bg-transparent text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none"
      />
    </div>
  );
}

// ── Main Component ───────────────────────────────────────────────────────────

export function EmailReportConfig({ nodeId, currentConfig, onFieldChange }: EmailReportConfigProps) {
  // ── Stores ──────────────────────────────────────────────────────────────
  const connectors = useConnectorsStore((s) => s.data);
  const dataSources = useDataSourcesStore((s) => s.data);
  const dataSourcesLoading = useDataSourcesStore((s) => s.loading);
  const fetchIfStale = useDataSourcesStore((s) => s.fetchIfStale);
  const { getConfigSchema, configSchemas } = usePipelineNodeTypesStore();
  const {
    testConnection,
    testResult,
    testLoading,
    testError,
    reset: resetIntrospection,
  } = useConnectionIntrospectionStore();

  // ── Stage state ──────────────────────────────────────────────────────────
  const [stage, setStage] = useState<1 | 2>(() =>
    currentConfig.smtpConnectionId ? 2 : 1
  );
  const [authConfig, setAuthConfig] = useState<Record<string, unknown>>(
    (currentConfig.smtpAuthConfig as Record<string, unknown>) ?? {}
  );
  const [selectedMethodId, setSelectedMethodId] = useState("");
  const [showExistingConnections, setShowExistingConnections] = useState(true);
  const [showCcBcc, setShowCcBcc] = useState(
    !!(currentConfig.emailCc || currentConfig.emailBcc)
  );

  const formRef = useRef<DynamicFormRendererHandle>(null);

  // ── Fetch ────────────────────────────────────────────────────────────────
  useEffect(() => { fetchIfStale(); }, [fetchIfStale]);
  useEffect(() => { getConfigSchema("custom:email-report"); }, [getConfigSchema]);

  // ── SMTP connector capabilities ───────────────────────────────────────────
  const smtpConnector = useMemo(() =>
    connectors.find((c) => {
      const slug = (c as unknown as { slug?: string }).slug ?? "";
      return slug === SMTP_CONNECTOR_SLUG || c.icon === SMTP_CONNECTOR_SLUG || c.name.toLowerCase().includes("smtp");
    }) ?? null,
  [connectors]);

  const authMethods = useMemo(() => {
    if (!smtpConnector) return [];
    const cap = (smtpConnector as unknown as { capabilities?: { auth_methods?: Array<{ id: string; name: string; description: string; fields: AuthField[] }> } }).capabilities;
    return cap?.auth_methods ?? [];
  }, [smtpConnector]);

  useEffect(() => {
    if (authMethods.length > 0 && !selectedMethodId) setSelectedMethodId(authMethods[0].id);
  }, [authMethods, selectedMethodId]);

  const activeMethod = useMemo(() =>
    authMethods.find((m) => m.id === selectedMethodId) ?? null,
  [authMethods, selectedMethodId]);

  // ── Existing SMTP data sources ────────────────────────────────────────────
  const smtpDataSources = useMemo(() =>
    dataSources.filter((ds) => {
      const t = ((ds as unknown as Record<string, unknown>).type as string ?? "").toLowerCase();
      const ct = (ds.connectorType ?? "").toLowerCase();
      const slug = ((ds as unknown as Record<string, unknown>).connector_slug as string ?? "").toLowerCase();
      return t === SMTP_CONNECTOR_SLUG || ct === SMTP_CONNECTOR_SLUG || slug === SMTP_CONNECTOR_SLUG;
    }),
  [dataSources]);

  // ── Compose schema fields from backend ───────────────────────────────────
  const composeFields = useMemo((): ConfigField[] => {
    const schema = configSchemas["custom:email-report"];
    if (!schema?.fields) return [];
    return [...(schema.fields as ConfigField[])].sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
  }, [configSchemas]);

  // ── Handlers ─────────────────────────────────────────────────────────────
  const handleSelectExisting = useCallback((ds: (typeof dataSources)[number]) => {
    const auth = ((ds as unknown as Record<string, unknown>).auth_config as Record<string, unknown>) ?? {};
    setAuthConfig(auth);
    onFieldChange("smtpConnectionId", ds.id);
    onFieldChange("smtpAuthConfig", auth);
    resetIntrospection();
    setStage(2);
  }, [onFieldChange, resetIntrospection]);

  const handleAuthFormChange = useCallback((values: Record<string, unknown>) => {
    setAuthConfig(values);
  }, []);

  const handleTestConnection = useCallback(async () => {
    const current = formRef.current?.getValues?.() ?? authConfig;
    setAuthConfig(current);
    await testConnection(SMTP_CONNECTOR_SLUG, current);
  }, [testConnection, authConfig]);

  const handleNext = useCallback(() => {
    const current = formRef.current?.getValues?.() ?? authConfig;
    setAuthConfig(current);
    onFieldChange("smtpAuthConfig", current);
    setStage(2);
  }, [authConfig, onFieldChange]);

  const handleSave = useCallback(() => {
    onFieldChange("action", "email-report");
    onFieldChange("subtype", "email-report");
    onFieldChange("nodeConfigured", true);
    useWorkspaceStore.getState().deselectAll();
  }, [onFieldChange]);

  const canAdvance = stage === 1 ? Object.keys(authConfig).length > 0 || !!currentConfig.smtpConnectionId : true;

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col h-full">
      {/* Step indicator — matches source-config-wizard exactly */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-outline-variant bg-surface-container-lowest shrink-0">
        <div className="flex items-center gap-1">
          {[{ id: 1, label: "Connect" }, { id: 2, label: "Compose" }].map((s, idx) => {
            const isActive = s.id === stage;
            const isCompleted = s.id < stage;
            return (
              <div key={s.id} className="flex items-center gap-1 relative">
                {idx > 0 && <div className={`w-4 h-px ${isCompleted ? "bg-primary" : "bg-outline-variant"}`} />}
                <button
                  type="button"
                  onClick={() => { if (isCompleted) setStage(s.id as 1 | 2); }}
                  disabled={!isCompleted && !isActive}
                  title={s.label}
                  className={`w-6 h-6 flex items-center justify-center text-xs font-headline font-bold transition-colors ${
                    isActive ? "bg-primary text-on-primary" : isCompleted ? "bg-tertiary text-on-primary cursor-pointer" : "bg-surface-container-high text-on-surface-variant opacity-50"
                  }`}
                >
                  {isCompleted ? "✓" : s.id}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Stage content */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
        {stage === 1 && renderStage1()}
        {stage === 2 && renderStage2()}
      </div>

      {/* Navigation footer — matches source-config-wizard */}
      <div className="flex items-center justify-between px-4 py-3 border-t border-outline-variant bg-surface-container-lowest shrink-0">
        <button
          type="button"
          onClick={() => setStage(1)}
          disabled={stage === 1}
          className="px-3 py-1.5 text-xs font-label text-on-surface-variant border border-outline-variant hover:bg-surface-container-high disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
        >
          Back
        </button>
        {stage === 1 ? (
          <button
            type="button"
            onClick={handleNext}
            disabled={!canAdvance}
            className="px-3 py-1.5 text-xs font-label text-on-primary bg-primary hover:bg-primary/90 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            Next
          </button>
        ) : (
          <button
            type="button"
            onClick={handleSave}
            className="px-3 py-1.5 text-xs font-label text-on-primary bg-primary hover:bg-primary/90 transition-colors"
          >
            Save
          </button>
        )}
      </div>
    </div>
  );

  // ── Stage 1: Connect ──────────────────────────────────────────────────────
  function renderStage1() {
    return (
      <div className="space-y-4">
        {/* SELECT EXISTING CONNECTION */}
        <div className="border border-outline-variant">
          <button
            type="button"
            onClick={() => setShowExistingConnections((v) => !v)}
            className="flex items-center justify-between w-full px-3 py-2 hover:bg-surface-container-high transition-colors"
          >
            <span className="text-xs font-label uppercase tracking-widest text-on-surface-variant">
              Select Existing Connection
            </span>
            <div className="flex items-center gap-2">
              {dataSourcesLoading && <Icon name="sync" size={14} className="text-on-surface-variant animate-spin" />}
              <Icon name={showExistingConnections ? "expand_less" : "expand_more"} size={16} className="text-on-surface-variant" />
            </div>
          </button>
          {showExistingConnections && (
            <div className="border-t border-outline-variant">
              {dataSourcesLoading && smtpDataSources.length === 0 ? (
                <div className="flex items-center gap-2 px-3 py-2 justify-center">
                  <Icon name="sync" size={14} className="text-on-surface-variant animate-spin" />
                  <span className="text-xs text-on-surface-variant">Loading connections…</span>
                </div>
              ) : smtpDataSources.length === 0 ? (
                <p className="px-3 py-2 text-xs text-on-surface-variant">No existing SMTP connections found.</p>
              ) : (
                <div className="max-h-32 overflow-y-auto">
                  {smtpDataSources.map((ds) => {
                    const status = ((ds as unknown as Record<string, unknown>).status as string) ?? "";
                    const isSelected = currentConfig.smtpConnectionId === ds.id;
                    return (
                      <button
                        key={ds.id}
                        type="button"
                        onClick={() => handleSelectExisting(ds)}
                        className={`flex items-center gap-2 w-full px-3 py-2 hover:bg-surface-container-high transition-colors text-left ${isSelected ? "bg-primary/5" : ""}`}
                      >
                        <Icon name="link" size={14} className="text-primary shrink-0" />
                        <span className="text-sm text-on-surface truncate flex-1">{ds.name}</span>
                        <span className={`w-2 h-2 rounded-full shrink-0 ${status === "active" || status === "healthy" ? "bg-green-500" : "bg-gray-400"}`} />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Divider */}
        <div className="flex items-center gap-2">
          <div className="flex-1 h-px bg-outline-variant" />
          <span className="text-xs text-on-surface-variant font-label">or configure new</span>
          <div className="flex-1 h-px bg-outline-variant" />
        </div>

        {/* AUTH METHOD dropdown (shown if multiple methods) */}
        {authMethods.length > 1 && (
          <div>
            <label className="block text-xs font-label uppercase tracking-widest text-on-surface-variant mb-1">
              Auth Method
            </label>
            <select
              value={selectedMethodId}
              onChange={(e) => { setSelectedMethodId(e.target.value); setAuthConfig({}); }}
              className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            >
              {authMethods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
            {activeMethod?.description && (
              <p className="mt-1 text-xs text-on-surface-variant">{activeMethod.description}</p>
            )}
          </div>
        )}

        {/* Dynamic form from backend connector definition */}
        {activeMethod ? (
          <DynamicFormRenderer
            key={`smtp-${selectedMethodId}`}
            ref={formRef}
            fields={activeMethod.fields as AuthField[]}
            onSubmit={handleAuthFormChange}
            defaultValues={Object.keys(authConfig).length > 0 ? authConfig : undefined}
          />
        ) : (
          <p className="text-xs text-on-surface-variant">Loading SMTP configuration…</p>
        )}

        {/* Test Connection */}
        <div className="pt-2">
          <div className="flex flex-nowrap items-center gap-3">
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testLoading || Object.keys(authConfig).length === 0}
              className="flex items-center gap-2 px-3 py-1.5 text-xs font-label border border-outline-variant text-on-surface hover:bg-surface-container-high disabled:opacity-40 disabled:cursor-not-allowed transition-colors shrink-0 whitespace-nowrap"
            >
              {testLoading ? <Icon name="sync" size={14} className="animate-spin" /> : <Icon name="cable" size={14} />}
              <span>{testLoading ? "Testing…" : "Test Connection"}</span>
            </button>
            {testResult && !testLoading && (
              <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${testResult.success ? "text-green-700" : "text-red-700"}`}>
                <Icon name={testResult.success ? "check_circle" : "error"} size={14} className="shrink-0" />
                {testResult.success ? `Connected (${testResult.latency_ms}ms)` : testResult.message}
              </span>
            )}
            {testError && !testLoading && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 whitespace-nowrap">
                <Icon name="error" size={14} className="shrink-0" />
                {testError}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ── Stage 2: Compose ──────────────────────────────────────────────────────
  function renderStage2() {
    const emailSubject = (currentConfig.emailSubject as string) ?? "";
    const emailSubjectUseColumn = !!(currentConfig.emailSubjectUseColumn);
    const attachInput = !!(currentConfig.attachInput);
    const attachFormat = (currentConfig.attachFormat as string) ?? "xlsx";
    const attachFilename = (currentConfig.attachFilename as string) ?? "";
    const skipIfZeroRows = !!(currentConfig.skipIfZeroRows);

    const formatOptions = composeFields.find((f) => f.name === "attachFormat")?.options ?? [
      { label: "XLSX", value: "xlsx" },
      { label: "CSV", value: "csv" },
      { label: "JSON", value: "json" },
    ];

    return (
      <div className="space-y-4">
        {composeFields.length === 0 && (
          <div className="flex items-center gap-2 justify-center py-4">
            <Icon name="sync" size={14} className="text-on-surface-variant animate-spin" />
            <span className="text-xs text-on-surface-variant">Loading compose fields…</span>
          </div>
        )}

        {/* To */}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-label uppercase tracking-widest text-on-surface-variant">
              To <span className="text-error">*</span>
            </label>
            <label className="flex cursor-pointer items-center gap-1.5 text-xs text-on-surface-variant">
              <input type="checkbox" checked={!!(currentConfig.emailToUseColumn)} onChange={(e) => onFieldChange("emailToUseColumn", e.target.checked)} className="h-3.5 w-3.5 accent-primary" />
              Use column
            </label>
          </div>
          <EmailTagsInput
            value={Array.isArray(currentConfig.emailTo) ? (currentConfig.emailTo as string[]) : []}
            onChange={(v) => onFieldChange("emailTo", v)}
            placeholder="recipient@example.com"
          />
        </div>

        {/* Cc / Bcc */}
        {!showCcBcc ? (
          <button type="button" onClick={() => setShowCcBcc(true)} className="flex items-center gap-1 text-xs font-label text-primary hover:opacity-80">
            <Icon name="add" size={14} />Add Cc/Bcc
          </button>
        ) : (
          <>
            <div className="space-y-1">
              <label className="block text-xs font-label uppercase tracking-widest text-on-surface-variant">Cc</label>
              <EmailTagsInput value={Array.isArray(currentConfig.emailCc) ? (currentConfig.emailCc as string[]) : []} onChange={(v) => onFieldChange("emailCc", v)} placeholder="cc@example.com" />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-label uppercase tracking-widest text-on-surface-variant">Bcc</label>
              <EmailTagsInput value={Array.isArray(currentConfig.emailBcc) ? (currentConfig.emailBcc as string[]) : []} onChange={(v) => onFieldChange("emailBcc", v)} placeholder="bcc@example.com" />
            </div>
          </>
        )}

        {/* Subject */}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-label uppercase tracking-widest text-on-surface-variant">
              Subject <span className="text-error">*</span>
            </label>
            <label className="flex cursor-pointer items-center gap-1.5 text-xs text-on-surface-variant">
              <input type="checkbox" checked={emailSubjectUseColumn} onChange={(e) => onFieldChange("emailSubjectUseColumn", e.target.checked)} className="h-3.5 w-3.5 accent-primary" />
              Use column
            </label>
          </div>
          <input
            type="text"
            value={emailSubject}
            onChange={(e) => onFieldChange("emailSubject", e.target.value)}
            placeholder="Pipeline Summary: Data Quality Report"
            className="w-full border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors"
          />
        </div>

        {/* Body */}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-label uppercase tracking-widest text-on-surface-variant">
              Body <span className="text-error">*</span>
            </label>
            <label className="flex cursor-pointer items-center gap-1.5 text-xs text-on-surface-variant">
              <input type="checkbox" checked={!!(currentConfig.emailUseCustomHtml)} onChange={(e) => onFieldChange("emailUseCustomHtml", e.target.checked)} className="h-3.5 w-3.5 accent-primary" />
              Use Custom HTML
            </label>
          </div>
          <textarea
            value={(currentConfig.emailBody as string) ?? ""}
            onChange={(e) => onFieldChange("emailBody", e.target.value)}
            placeholder={currentConfig.emailUseCustomHtml ? "<h2>Hello</h2>\n<p>Your report is ready.</p>" : "Enter email body…"}
            rows={6}
            className="w-full resize-y border border-outline-variant bg-surface-container-lowest px-3 py-2 font-mono text-xs text-on-surface placeholder:text-on-surface-variant/40 focus:border-primary focus:outline-none transition-colors"
          />
        </div>

        {/* Attachments */}
        <div className="space-y-2 border border-outline-variant p-3">
          <p className="text-xs font-label uppercase tracking-widest text-on-surface-variant">Attachments</p>
          <label className="flex flex-wrap items-center gap-2 text-sm text-on-surface">
            <input type="checkbox" checked={attachInput} onChange={(e) => onFieldChange("attachInput", e.target.checked)} className="h-4 w-4 accent-primary" />
            Attach input data as
            {attachInput && (
              <>
                <div className="relative">
                  <select value={attachFormat} onChange={(e) => onFieldChange("attachFormat", e.target.value)} className="appearance-none border border-outline-variant bg-surface-container px-2 py-1 pr-6 text-xs text-on-surface focus:border-primary focus:outline-none">
                    {formatOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                  <Icon name="expand_more" size={12} className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-on-surface-variant/50" />
                </div>
                <span className="text-xs text-on-surface-variant">named</span>
                <input type="text" value={attachFilename} onChange={(e) => onFieldChange("attachFilename", e.target.value)} placeholder="report.xlsx" className="w-28 border border-outline-variant bg-surface-container px-2 py-1 text-xs text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none" />
              </>
            )}
          </label>
          <label className="flex items-center gap-2 text-sm text-on-surface">
            <input type="checkbox" checked={skipIfZeroRows} onChange={(e) => onFieldChange("skipIfZeroRows", e.target.checked)} className="h-4 w-4 accent-primary" />
            Skip if zero input rows
          </label>
        </div>

        {/* Port Usage Info */}
        <div className="border border-outline-variant/50 bg-surface-container-lowest p-3 text-xs text-on-surface-variant">
          <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-on-surface">
            <Icon name="info" size={14} className="text-primary" />
            Port Usage Information
          </div>
          <ul className="space-y-1 pl-1">
            <li><span className="font-medium text-on-surface">Single Port:</span> The same dataframe is used for both email recipients and attachment data</li>
            <li><span className="font-medium text-on-surface">Multiple Ports:</span> First port contains recipient information, second port contains data to attach</li>
          </ul>
        </div>
      </div>
    );
  }
}
