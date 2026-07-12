"use client";

import React, { useState, useCallback } from "react";
import { Icon } from "@/components/ui/icon";
import { apiClient } from "@/lib/api/client";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";

// ── Types ────────────────────────────────────────────────────────────────────

interface WebhookPostConfigProps {
  nodeId: string;
  currentConfig: Record<string, unknown>;
  onFieldChange: (field: string, value: unknown) => void;
}

const PAYLOAD_TEMPLATES = [
  { label: "Custom", value: "custom" },
  { label: "Slack", value: "slack" },
  { label: "Microsoft Teams", value: "teams" },
  { label: "Discord", value: "discord" },
  { label: "PagerDuty", value: "pagerduty" },
];

const HTTP_METHODS = [
  { label: "POST", value: "POST" },
  { label: "PUT", value: "PUT" },
  { label: "PATCH", value: "PATCH" },
];

// ── Main Component ───────────────────────────────────────────────────────────

export function WebhookPostConfig({ nodeId, currentConfig, onFieldChange }: WebhookPostConfigProps) {
  const [testLoading, setTestLoading] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; status?: number; message?: string } | null>(null);

  const url = (currentConfig.url as string) ?? "";
  const httpMethod = (currentConfig.httpMethod as string) ?? "POST";
  const payloadTemplate = (currentConfig.payloadTemplate as string) ?? "custom";
  const headers = (currentConfig.headers as string) ?? "";
  const body = (currentConfig.body as string) ?? "";
  const timeout = (currentConfig.timeout as number) ?? 30;

  const handleTestWebhook = useCallback(async () => {
    if (!url) return;
    setTestLoading(true);
    setTestResult(null);
    try {
      const res = await apiClient.post<{ status_code: number; response_body: string }>(
        "/webhooks/test",
        {
          url,
          method: httpMethod,
          headers: headers ? JSON.parse(headers) : {},
          body,
          timeout,
        },
      );
      if (res.success && res.data) {
        setTestResult({
          success: res.data.status_code < 400,
          status: res.data.status_code,
          message: `HTTP ${res.data.status_code}`,
        });
      } else {
        setTestResult({ success: false, message: res.message || "Test failed" });
      }
    } catch (err) {
      setTestResult({ success: false, message: (err as Error).message });
    } finally {
      setTestLoading(false);
    }
  }, [url, httpMethod, headers, body, timeout]);

  const handleSave = useCallback(() => {
    onFieldChange("action", "webhook-post");
    onFieldChange("nodeConfigured", true);
    useWorkspaceStore.getState().deselectAll();
  }, [onFieldChange]);

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
        {/* URL */}
        <div className="space-y-1">
          <label className="block text-xs font-label uppercase tracking-widest text-on-surface-variant">
            URL <span className="text-error">*</span>
          </label>
          <input
            type="text"
            value={url}
            onChange={(e) => onFieldChange("url", e.target.value)}
            placeholder="https://hooks.example.com/webhook"
            className="w-full border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors"
          />
        </div>

        {/* HTTP Method */}
        <div className="space-y-1">
          <label className="block text-xs font-label uppercase tracking-widest text-on-surface-variant">
            HTTP Method
          </label>
          <select
            value={httpMethod}
            onChange={(e) => onFieldChange("httpMethod", e.target.value)}
            className="w-full bg-surface-container-lowest border border-outline-variant px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none transition-colors"
          >
            {HTTP_METHODS.map((m) => (
              <option key={m.value} value={m.value}>{m.label}</option>
            ))}
          </select>
        </div>

        {/* Payload Template */}
        <div className="space-y-1">
          <label className="block text-xs font-label uppercase tracking-widest text-on-surface-variant">
            Payload Template
          </label>
          <select
            value={payloadTemplate}
            onChange={(e) => onFieldChange("payloadTemplate", e.target.value)}
            className="w-full bg-surface-container-lowest border border-outline-variant px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none transition-colors"
          >
            {PAYLOAD_TEMPLATES.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
          <p className="text-xs text-on-surface-variant/60">
            Select a pre-built format or use Custom for full control.
          </p>
        </div>

        {/* Headers */}
        <div className="space-y-1">
          <label className="block text-xs font-label uppercase tracking-widest text-on-surface-variant">
            Headers (JSON)
          </label>
          <textarea
            value={headers}
            onChange={(e) => onFieldChange("headers", e.target.value)}
            placeholder={'{"Authorization": "Bearer token", "X-Custom": "value"}'}
            rows={3}
            className="w-full resize-y border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs font-mono text-on-surface placeholder:text-on-surface-variant/40 focus:border-primary focus:outline-none transition-colors"
          />
        </div>

        {/* Body */}
        <div className="space-y-1">
          <label className="block text-xs font-label uppercase tracking-widest text-on-surface-variant">
            Body
          </label>
          <textarea
            value={body}
            onChange={(e) => onFieldChange("body", e.target.value)}
            placeholder={payloadTemplate === "slack" ? "Your notification message here..." : '{"key": "value"}'}
            rows={5}
            className="w-full resize-y border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs font-mono text-on-surface placeholder:text-on-surface-variant/40 focus:border-primary focus:outline-none transition-colors"
          />
          {payloadTemplate !== "custom" && (
            <p className="text-xs text-on-surface-variant/60">
              This text will be inserted into the {payloadTemplate} template as the message.
            </p>
          )}
        </div>

        {/* Timeout */}
        <div className="space-y-1">
          <label className="block text-xs font-label uppercase tracking-widest text-on-surface-variant">
            Timeout (seconds)
          </label>
          <input
            type="number"
            value={timeout}
            onChange={(e) => onFieldChange("timeout", parseInt(e.target.value, 10) || 30)}
            min={1}
            max={120}
            className="w-full border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none transition-colors"
          />
        </div>

        {/* Test Webhook */}
        <div className="pt-2 border-t border-outline-variant">
          <div className="flex flex-nowrap items-center gap-3">
            <button
              type="button"
              onClick={handleTestWebhook}
              disabled={testLoading || !url}
              className="flex items-center gap-2 px-3 py-1.5 text-xs font-label border border-outline-variant text-on-surface hover:bg-surface-container-high disabled:opacity-40 disabled:cursor-not-allowed transition-colors shrink-0 whitespace-nowrap"
            >
              {testLoading ? <Icon name="sync" size={14} className="animate-spin" /> : <Icon name="send" size={14} />}
              <span>{testLoading ? "Sending…" : "Test Webhook"}</span>
            </button>
            {testResult && !testLoading && (
              <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${testResult.success ? "text-green-700" : "text-red-700"}`}>
                <Icon name={testResult.success ? "check_circle" : "error"} size={14} className="shrink-0" />
                {testResult.message}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Save button */}
      <div className="border-t border-outline/20 px-4 py-3 shrink-0">
        <button
          type="button"
          onClick={handleSave}
          disabled={!url}
          className="w-full rounded bg-primary px-4 py-2 text-sm font-medium text-on-primary hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 disabled:opacity-70 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          Save
        </button>
      </div>
    </div>
  );
}
