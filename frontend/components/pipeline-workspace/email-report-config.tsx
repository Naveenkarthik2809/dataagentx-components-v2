"use client";

import React, { useState, useMemo, useCallback, useEffect, useRef, KeyboardEvent, useLayoutEffect } from "react";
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
import { WorkspaceModal, ModalCancelButton, ModalPrimaryButton } from "./workspace-modal";
import { resolveUpstreamColumns } from "./config-sidebar/helpers";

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

// ── Column Picker Button ─────────────────────────────────────────────────────

function ColumnPickerButton({
  columns,
  onSelect,
}: {
  columns: string[];
  onSelect: (col: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const btnRef = useRef<HTMLButtonElement>(null);
  const dropRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(
    () => columns.filter((c) => c.toLowerCase().includes(search.toLowerCase())),
    [columns, search]
  );

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (
        !btnRef.current?.contains(e.target as Node) &&
        !dropRef.current?.contains(e.target as Node)
      ) {
        setOpen(false);
        setSearch("");
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  // Focus search on open
  useLayoutEffect(() => {
    if (open) searchRef.current?.focus();
  }, [open]);

  const handleSelect = (col: string) => {
    onSelect(col);
    setOpen(false);
    setSearch("");
  };

  return (
    <div className="relative">
      <button
        ref={btnRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Insert column"
        className="inline-flex items-center gap-1 px-2 py-1 text-xs text-primary border border-primary/30 bg-primary/5 hover:bg-primary/10 transition-colors"
      >
        <Icon name="data_object" size={12} />
        <span>Insert column</span>
        <Icon name={open ? "expand_less" : "expand_more"} size={12} />
      </button>

      {open && (
        <div
          ref={dropRef}
          className="absolute z-50 top-full mt-1 left-0 w-52 bg-surface-container border border-outline-variant shadow-lg"
        >
          {columns.length > 6 && (
            <div className="px-2 pt-2 pb-1 border-b border-outline-variant">
              <input
                ref={searchRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search columns…"
                className="w-full bg-surface-container-lowest border border-outline-variant px-2 py-1 text-xs text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none"
              />
            </div>
          )}
          <div className="max-h-48 overflow-y-auto">
            {filtered.length === 0 ? (
              <p className="px-3 py-2 text-xs text-on-surface-variant">No columns found.</p>
            ) : (
              filtered.map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => handleSelect(col)}
                  className="flex items-center gap-2 w-full px-3 py-1.5 text-xs text-on-surface hover:bg-primary/5 hover:text-primary transition-colors text-left"
                >
                  <Icon name="data_object" size={11} className="text-primary/60 shrink-0" />
                  <span className="truncate">{col}</span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Email Content Modal ──────────────────────────────────────────────────────

interface EmailContentModalProps {
  open: boolean;
  config: Record<string, unknown>;
  upstreamColumns: string[];
  onSave: (updates: Record<string, unknown>) => void;
  onCancel: () => void;
}

function EmailContentModal({ open, config, upstreamColumns, onSave, onCancel }: EmailContentModalProps) {
  const [subject, setSubject] = useState((config.emailSubject as string) ?? "");
  const [body, setBody] = useState((config.emailBody as string) ?? "");
  const [useSubjectColumn, setUseSubjectColumn] = useState(!!(config.emailSubjectUseColumn));
  const [useBodyColumn, setUseBodyColumn] = useState(!!(config.emailBodyUseColumn));
  const [useCustomHtml, setUseCustomHtml] = useState(!!(config.emailUseCustomHtml));

  const subjectInputRef = useRef<HTMLInputElement>(null);
  const bodyTextareaRef = useRef<HTMLTextAreaElement>(null);

  // Sync local state when modal opens with new config
  useEffect(() => {
    if (open) {
      setSubject((config.emailSubject as string) ?? "");
      setBody((config.emailBody as string) ?? "");
      setUseSubjectColumn(!!(config.emailSubjectUseColumn));
      setUseBodyColumn(!!(config.emailBodyUseColumn));
      setUseCustomHtml(!!(config.emailUseCustomHtml));
    }
  }, [open, config]);

  // Insert a column placeholder at cursor position
  const insertColumnInSubject = useCallback((col: string) => {
    const input = subjectInputRef.current;
    const placeholder = `{{${col}}}`;
    if (input) {
      const start = input.selectionStart ?? subject.length;
      const end = input.selectionEnd ?? subject.length;
      const newValue = subject.slice(0, start) + placeholder + subject.slice(end);
      setSubject(newValue);
      // Restore cursor after the inserted placeholder
      setTimeout(() => {
        input.focus();
        input.setSelectionRange(start + placeholder.length, start + placeholder.length);
      }, 0);
    } else {
      setSubject(subject + placeholder);
    }
  }, [subject]);

  const insertColumnInBody = useCallback((col: string) => {
    const textarea = bodyTextareaRef.current;
    const placeholder = `{{${col}}}`;
    if (textarea) {
      const start = textarea.selectionStart ?? body.length;
      const end = textarea.selectionEnd ?? body.length;
      const newValue = body.slice(0, start) + placeholder + body.slice(end);
      setBody(newValue);
      setTimeout(() => {
        textarea.focus();
        textarea.setSelectionRange(start + placeholder.length, start + placeholder.length);
      }, 0);
    } else {
      setBody(body + placeholder);
    }
  }, [body]);

  const handleSave = () => {
    onSave({
      emailSubject: subject,
      emailSubjectUseColumn: useSubjectColumn,
      emailBody: body,
      emailBodyUseColumn: useBodyColumn,
      emailUseCustomHtml: useCustomHtml,
    });
  };

  return (
    <WorkspaceModal
      open={open}
      onClose={onCancel}
      title="Email Content"
      icon="edit_note"
      footer={
        <>
          <ModalCancelButton onClick={onCancel} />
          <ModalPrimaryButton onClick={handleSave}>Save</ModalPrimaryButton>
        </>
      }
    >
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
        {/* Subject section */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-label uppercase tracking-widest text-on-surface-variant">
              Subject <span className="text-error">*</span>
            </label>
            <div className="flex items-center gap-2">
              {useSubjectColumn && upstreamColumns.length > 0 && (
                <ColumnPickerButton columns={upstreamColumns} onSelect={insertColumnInSubject} />
              )}
              <label className="flex cursor-pointer items-center gap-1.5 text-xs text-on-surface-variant">
                <input
                  type="checkbox"
                  checked={useSubjectColumn}
                  onChange={(e) => setUseSubjectColumn(e.target.checked)}
                  className="h-3.5 w-3.5 accent-primary"
                />
                Use column
              </label>
            </div>
          </div>
          <input
            ref={subjectInputRef}
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder={useSubjectColumn ? `Type text and click "Insert column" to add a column placeholder` : "Pipeline Summary: Data Quality Report"}
            className="w-full border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors"
          />
          {useSubjectColumn && upstreamColumns.length === 0 && (
            <p className="text-[11px] text-on-surface-variant/50 pt-1">No upstream columns available. Connect an upstream node first.</p>
          )}
        </div>

        {/* Body section */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-label uppercase tracking-widest text-on-surface-variant">
              Body <span className="text-error">*</span>
            </label>
            <div className="flex items-center gap-3">
              {useBodyColumn && upstreamColumns.length > 0 && (
                <ColumnPickerButton columns={upstreamColumns} onSelect={insertColumnInBody} />
              )}
              <label className="flex cursor-pointer items-center gap-1.5 text-xs text-on-surface-variant">
                <input
                  type="checkbox"
                  checked={useBodyColumn}
                  onChange={(e) => setUseBodyColumn(e.target.checked)}
                  className="h-3.5 w-3.5 accent-primary"
                />
                Use column
              </label>
              <label className="flex cursor-pointer items-center gap-1.5 text-xs text-on-surface-variant">
                <input
                  type="checkbox"
                  checked={useCustomHtml}
                  onChange={(e) => setUseCustomHtml(e.target.checked)}
                  className="h-3.5 w-3.5 accent-primary"
                />
                Custom HTML
              </label>
            </div>
          </div>
          <textarea
            ref={bodyTextareaRef}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={useBodyColumn
              ? `Type content and click "Insert column" to add a column. E.g: Hello {{name}}, your report is ready.`
              : useCustomHtml
                ? "<h2>Hello</h2>\n<p>Your report is ready.</p>"
                : "Enter email body…"
            }
            rows={10}
            className={`w-full resize-y border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs text-on-surface placeholder:text-on-surface-variant/40 focus:border-primary focus:outline-none transition-colors ${useCustomHtml ? "font-mono" : ""}`}
          />
          {useBodyColumn && upstreamColumns.length === 0 && (
            <p className="text-[11px] text-on-surface-variant/50 pt-1">No upstream columns available. Connect an upstream node first.</p>
          )}
        </div>
      </div>
    </WorkspaceModal>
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

  // ── Content modal state ──────────────────────────────────────────────────
  const [contentModalOpen, setContentModalOpen] = useState(false);

  // ── Upstream columns ─────────────────────────────────────────────────────
  const nodes = useWorkspaceStore((s) => s.nodes);
  const connections = useWorkspaceStore((s) => s.connections);

  const upstreamColumns = useMemo(() => {
    return resolveUpstreamColumns(nodeId).map((o) =>
      typeof o === "string" ? o : o.value
    );
  }, [nodeId, nodes, connections]);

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
    const attachInput = !!(currentConfig.attachInput);
    const attachFormat = (currentConfig.attachFormat as string) ?? "xlsx";
    const attachFilename = (currentConfig.attachFilename as string) ?? "";
    const skipIfZeroRows = !!(currentConfig.skipIfZeroRows);

    const formatOptions = composeFields.find((f) => f.name === "attachFormat")?.options ?? [
      { label: "XLSX", value: "xlsx" },
      { label: "CSV", value: "csv" },
      { label: "JSON", value: "json" },
    ];

    const subjectPreview = (currentConfig.emailSubject as string) || "Not configured";
    const bodyRaw = (currentConfig.emailBody as string) || "";
    const bodyPreview = bodyRaw ? (bodyRaw.length > 50 ? bodyRaw.slice(0, 50) + "…" : bodyRaw) : "Not configured";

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
          <label className="block text-xs font-label uppercase tracking-widest text-on-surface-variant">
            To <span className="text-error">*</span>
          </label>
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

        {/* Content — clickable card that opens modal */}
        <button
          type="button"
          onClick={() => setContentModalOpen(true)}
          className="w-full border border-outline-variant hover:border-primary/50 bg-surface-container-lowest p-3 text-left transition-colors group"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-label uppercase tracking-widest text-on-surface-variant">Content</span>
            <Icon name="edit" size={14} className="text-on-surface-variant group-hover:text-primary transition-colors" />
          </div>
          <div className="space-y-1">
            <p className="text-xs text-on-surface truncate">
              <span className="font-medium">Subject:</span> {subjectPreview}
            </p>
            <p className="text-xs text-on-surface-variant truncate">
              <span className="font-medium">Body:</span> {bodyPreview}
            </p>
          </div>
        </button>

        {/* Content Modal */}
        <EmailContentModal
          open={contentModalOpen}
          config={currentConfig}
          upstreamColumns={upstreamColumns}
          onSave={(updates) => {
            Object.entries(updates).forEach(([field, value]) => {
              onFieldChange(field, value);
            });
            setContentModalOpen(false);
          }}
          onCancel={() => setContentModalOpen(false)}
        />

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
