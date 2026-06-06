"use client";

import React, { useState, useCallback, useEffect } from "react";
import { Icon } from "@/components/ui/icon";
import { WorkspaceModal, ModalCancelButton, ModalPrimaryButton } from "./workspace-modal";
import { CodeEditor, type EditorLanguage } from "@/components/ui/code-editor";
import type { BusinessRuleParseResult } from "@/lib/pipeline-workspace/types";
import { apiClient } from "@/lib/api/client";

// ── Types ────────────────────────────────────────────────────────────────────

export interface BusinessRule {
  id: string;
  type: "rule" | "group";
  /** For type === "rule" */
  column?: string;
  operator?: string;
  value?: string;
  name?: string;
  /** Per-rule optional output config */
  outputColumn?: string;
  failAction?: string;
  /** Preserved raw SQL for complex conditions (functions, casts, etc.) */
  rawSql?: string;
  /** For type === "group" */
  combinator?: "and" | "or";
  children?: BusinessRule[];
}

export interface BusinessRulesConfig {
  rules: BusinessRule[];
  combinator: "and" | "or";
  failMessage: string;
  customCode?: { code: string; language: EditorLanguage };
  /** Legacy / backward-compat — kept optional, no longer shown in toolbar */
  failAction?: string;
  outputColumn?: string;
}

const OPERATORS = [
  { label: "Equals", value: "eq" },
  { label: "Not Equals", value: "neq" },
  { label: "Greater Than", value: "gt" },
  { label: "Less Than", value: "lt" },
  { label: "Greater or Equal", value: "gte" },
  { label: "Less or Equal", value: "lte" },
  { label: "Contains", value: "contains" },
  { label: "Not Contains", value: "not_contains" },
  { label: "Starts With", value: "starts_with" },
  { label: "Ends With", value: "ends_with" },
  { label: "In", value: "in" },
  { label: "Not In", value: "not_in" },
  { label: "Is Null", value: "is_null" },
  { label: "Is Not Null", value: "is_not_null" },
  { label: "Between", value: "between" },
  { label: "Matches Regex", value: "regex" },
];

const FAIL_ACTIONS = [
  { label: "Flag Row", value: "flag" },
  { label: "Reject Row", value: "reject" },
];

function newRule(): BusinessRule {
  return { id: genId(), type: "rule", column: "", operator: "eq", value: "" };
}

function newGroup(): BusinessRule {
  return { id: genId(), type: "group", combinator: "and", children: [newRule()] };
}

function genId(): string {
  return `r-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

// ── Component ────────────────────────────────────────────────────────────────

interface BusinessRulesModalProps {
  open: boolean;
  onClose: () => void;
  value: BusinessRulesConfig;
  columns: Array<{ name: string; type?: string }>;
  onSave: (config: BusinessRulesConfig) => void;
}

export function BusinessRulesModal({
  open,
  onClose,
  value: initialValue,
  columns,
  onSave,
}: BusinessRulesModalProps) {
  const [config, setConfig] = useState<BusinessRulesConfig>(initialValue);
  const [mode, setMode] = useState<"visual" | "code">("visual");
  const [parseResult, setParseResult] = useState<BusinessRuleParseResult | null>(null);
  const [isParsing, setIsParsing] = useState(false);

  useEffect(() => {
    if (open) {
      setConfig(initialValue);
      setMode("visual");
      setParseResult(null);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const [isGenerating, setIsGenerating] = useState(false);

  const handleSwitchToCode = useCallback(async () => {
    if (mode === "code") return;

    // No rules — show empty code editor, skip API call
    if (!config.rules || config.rules.length === 0) {
      setConfig((prev) => ({
        ...prev,
        customCode: { code: "", language: prev.customCode?.language ?? "sql" },
      }));
      setMode("code");
      setParseResult(null);
      return;
    }

    setIsGenerating(true);
    try {
      const res = await apiClient.post<{ sql: string }>(
        "/code-generation/generate",
        {
          node_type: "rules:business-rule",
          node_label: "Business Rules",
          config: {
            ruleSet: {
              rules: config.rules,
              combinator: config.combinator,
              failAction: config.failAction ?? "flag",
              outputColumn: config.outputColumn ?? "rule_result",
            },
          },
          pipeline_variables: {},
        },
      );
      const sql =
        res.success && res.data
          ? (res.data as Record<string, string>).sql ?? generateCodeFromRules(config)
          : generateCodeFromRules(config);

      setConfig((prev) => ({
        ...prev,
        customCode: { code: sql, language: prev.customCode?.language ?? "sql" },
      }));
    } catch {
      // Fallback to frontend generation if API fails
      setConfig((prev) => ({
        ...prev,
        customCode: { code: generateCodeFromRules(prev), language: prev.customCode?.language ?? "sql" },
      }));
    } finally {
      setIsGenerating(false);
      setMode("code");
      setParseResult(null);
    }
  }, [mode, config]);

  const handleSwitchToVisual = useCallback(async () => {
    if (mode !== "code") { setMode("visual"); return; }

    const sql = config.customCode?.code ?? "";

    if (!sql.trim()) {
      // Nothing to parse — just switch to visual with empty config
      setConfig((prev) => ({
        ...prev,
        rules: [],
        combinator: prev.combinator,
        customCode: undefined,
      }));
      setParseResult(null);
      setMode("visual");
      return;
    }

    setIsParsing(true);
    try {
      const res = await apiClient.post<BusinessRuleParseResult>(
        "/code-generation/parse-business-rule-sql",
        { sql, dialect: "postgres" },
      );
      if (!res.success || !res.data) {
        setParseResult({
          status: "unparseable",
          config: {},
          parsed_count: 0,
          warnings: [],
          errors: [res.message ?? "Server error — could not parse SQL."],
        });
        return;
      }
      const result = res.data;
      setParseResult(result);
      if (result.status === "unparseable") return;
      setConfig((prev) => ({
        ...prev,
        rules: result.config.rules ?? prev.rules,
        combinator: result.config.combinator ?? prev.combinator,
        failAction: result.config.failAction ?? prev.failAction,
        outputColumn: result.config.outputColumn ?? prev.outputColumn,
        customCode: undefined, // Clear so Visual→Code regenerates fresh SQL
      }));
      setMode("visual");
    } catch {
      setParseResult({
        status: "unparseable",
        config: {},
        parsed_count: 0,
        warnings: [],
        errors: ["Network error — could not reach the parse service."],
      });
    } finally {
      setIsParsing(false);
    }
  }, [mode, config]);

  const updateRules = useCallback((rules: BusinessRule[]) => {
    setConfig((prev) => ({ ...prev, rules }));
  }, []);

  const handleSave = () => {
    onSave(config);
    onClose();
  };

  return (
    <WorkspaceModal
      open={open}
      onClose={onClose}
      title="Business Rules"
      icon="checklist_rtl"
      iconColor="text-primary"
      maxWidth="max-w-5xl"
      footer={
        <>
          <ModalCancelButton onClick={onClose} />
          <ModalPrimaryButton onClick={handleSave}>Save</ModalPrimaryButton>
        </>
      }
    >
      {/* Toolbar — mode toggle only */}
      <div className="flex items-center justify-end px-4 py-2 border-b border-outline-variant/50 bg-surface-container-low">
        <div className="flex items-center gap-1 border border-outline-variant/50 rounded overflow-hidden">
          <button
            type="button"
            onClick={handleSwitchToVisual}
            disabled={isParsing}
            className={`flex items-center gap-1 px-3 py-1 text-xs font-medium transition-colors disabled:opacity-60 ${mode === "visual" ? "bg-primary text-on-primary" : "text-on-surface-variant hover:bg-surface-container-high"}`}
          >
            {isParsing && <Icon name="progress_activity" size={12} className="animate-spin" />}
            Visual
          </button>
          <button
            type="button"
            onClick={handleSwitchToCode}
            disabled={isGenerating}
            className={`flex items-center gap-1 px-3 py-1 text-xs font-medium transition-colors disabled:opacity-60 ${mode === "code" ? "bg-primary text-on-primary" : "text-on-surface-variant hover:bg-surface-container-high"}`}
          >
            {isGenerating && <Icon name="progress_activity" size={12} className="animate-spin" />}
            Code
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto min-h-[400px]">
        {mode === "visual" ? (
          <div className="p-4">
            <RuleGroupEditor
              rules={config.rules}
              combinator={config.combinator}
              columns={columns}
              depth={0}
              onRulesChange={updateRules}
              onCombinatorChange={(c) => setConfig((p) => ({ ...p, combinator: c }))}
            />
          </div>
        ) : (
          <div className="h-[400px] flex flex-col">
            {parseResult && (
              <ParseStatusBanner result={parseResult} onDismiss={() => setParseResult(null)} />
            )}
            <div className="flex-1 min-h-0">
              <CodeEditor
                value={config.customCode?.code ?? generateCodeFromRules(config)}
                onChange={(val) => {
                  setConfig((p) => ({ ...p, customCode: { code: val, language: p.customCode?.language ?? "sql" } }));
                  setParseResult(null);
                }}
                language={config.customCode?.language ?? "sql"}
                height="100%"
                className="border-0"
              />
            </div>
          </div>
        )}
      </div>

      {/* Fail message */}
      <div className="px-4 py-2 border-t border-outline-variant/50">
        <div className="flex items-center gap-2">
          <span className="text-xs font-label uppercase tracking-widest text-on-surface-variant shrink-0">Fail Message:</span>
          <input
            type="text"
            value={config.failMessage}
            onChange={(e) => setConfig((p) => ({ ...p, failMessage: e.target.value }))}
            placeholder="e.g. Row failed validation: {{rule_name}}"
            className="flex-1 border border-outline-variant/50 bg-surface-container-lowest px-2 py-1 text-xs text-on-surface focus:border-primary focus:outline-none"
          />
        </div>
      </div>
    </WorkspaceModal>
  );
}

// ── Parse Status Banner ───────────────────────────────────────────────────────

function ParseStatusBanner({
  result,
  onDismiss,
}: {
  result: BusinessRuleParseResult;
  onDismiss: () => void;
}) {
  const { status, parsed_count, warnings, errors } = result;
  const [expanded, setExpanded] = React.useState(false);

  const variants = {
    ok: {
      bar: "bg-green-50 border-green-200 text-green-800",
      icon: "check_circle",
      iconCls: "text-green-600",
      message: `Visual sync ready — ${parsed_count} rule${parsed_count !== 1 ? "s" : ""} configured`,
    },
    partial: {
      bar: "bg-amber-50 border-amber-200 text-amber-800",
      icon: "warning",
      iconCls: "text-amber-500",
      message: `Partial sync — ${parsed_count} rule${parsed_count !== 1 ? "s" : ""} configured, ${warnings.length} condition${warnings.length !== 1 ? "s" : ""} skipped`,
    },
    unparseable: {
      bar: "bg-red-50 border-red-200 text-red-800",
      icon: "error",
      iconCls: "text-red-500",
      message: errors[0] ?? "SQL could not be parsed — staying in Code mode.",
    },
  } as const;

  const v = variants[status];
  const details = status === "partial" ? warnings : errors;

  return (
    <div className={`border-b px-3 py-2 text-xs shrink-0 ${v.bar}`}>
      <div className="flex items-start gap-2">
        <Icon name={v.icon} size={14} className={`${v.iconCls} mt-0.5 shrink-0`} />
        <span className="flex-1">{v.message}</span>
        {details.length > 1 && (
          <button type="button" onClick={() => setExpanded((p) => !p)} className="underline text-[10px] shrink-0">
            {expanded ? "hide" : "details"}
          </button>
        )}
        <button type="button" onClick={onDismiss} className="shrink-0 hover:opacity-70 transition-opacity" aria-label="Dismiss">
          <Icon name="close" size={12} />
        </button>
      </div>
      {expanded && details.length > 0 && (
        <ul className="mt-1.5 ml-5 space-y-0.5 list-disc">
          {details.map((d, i) => <li key={i} className="text-[10px] opacity-80">{d}</li>)}
        </ul>
      )}
    </div>
  );
}

// ── Rule Group Editor (recursive) ────────────────────────────────────────────

function RuleGroupEditor({
  rules,
  combinator,
  columns,
  depth,
  onRulesChange,
  onCombinatorChange,
}: {
  rules: BusinessRule[];
  combinator: "and" | "or";
  columns: Array<{ name: string; type?: string }>;
  depth: number;
  onRulesChange: (rules: BusinessRule[]) => void;
  onCombinatorChange: (c: "and" | "or") => void;
}) {
  const [collapsed, setCollapsed] = useState(false);

  const addRule = () => onRulesChange([...rules, newRule()]);
  const addGroup = () => onRulesChange([...rules, newGroup()]);

  const updateItem = (id: string, patch: Partial<BusinessRule>) =>
    onRulesChange(rules.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const removeItem = (id: string) => {
    const filtered = rules.filter((r) => r.id !== id);
    onRulesChange(filtered.length > 0 ? filtered : [newRule()]);
  };

  const updateGroupChildren = (id: string, children: BusinessRule[]) =>
    onRulesChange(rules.map((r) => (r.id === id ? { ...r, children } : r)));

  const updateGroupCombinator = (id: string, c: "and" | "or") =>
    onRulesChange(rules.map((r) => (r.id === id ? { ...r, combinator: c } : r)));

  const borderColor = depth === 0 ? "border-primary/30" : depth === 1 ? "border-blue-300/50" : "border-purple-300/50";
  const bgColor = depth === 0 ? "bg-primary/5" : depth === 1 ? "bg-blue-50/50" : "bg-purple-50/30";

  const ruleCount = rules.length;
  const groupCount = rules.filter((r) => r.type === "group").length;
  const collapsedSummary = `${ruleCount} condition${ruleCount !== 1 ? "s" : ""}${groupCount > 0 ? ` (${groupCount} group${groupCount !== 1 ? "s" : ""})` : ""}`;

  return (
    <div className={`border ${borderColor} ${bgColor} rounded-lg p-3 space-y-2`}>
      {/* Combinator toggle */}
      <div className="flex items-center gap-2 mb-2">
        {depth > 0 && (
          <button
            type="button"
            onClick={() => setCollapsed((p) => !p)}
            className="shrink-0 w-5 h-5 flex items-center justify-center text-on-surface-variant hover:text-primary transition-colors rounded"
            aria-label={collapsed ? "Expand group" : "Collapse group"}
          >
            <Icon name={collapsed ? "chevron_right" : "expand_more"} size={16} />
          </button>
        )}
        <CombinatorToggle value={combinator} onChange={onCombinatorChange} />
        <span className="text-xs text-on-surface-variant">
          {combinator === "and" ? "All conditions must match" : "Any condition must match"}
        </span>
        {collapsed && depth > 0 && (
          <span className="text-[10px] text-on-surface-variant/70 ml-auto font-mono">{collapsedSummary}</span>
        )}
      </div>

      {!collapsed && (
        <>
          {rules.map((rule, idx) => (
            <div key={rule.id}>
              {idx > 0 && (
                <div className="flex items-center gap-2 py-1">
                  <div className="flex-1 border-t border-outline-variant/30" />
                  <span className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant/60">{combinator}</span>
                  <div className="flex-1 border-t border-outline-variant/30" />
                </div>
              )}

              {rule.type === "rule" ? (
                <RuleRow
                  rule={rule}
                  columns={columns}
                  onUpdate={(patch) => updateItem(rule.id, patch)}
                  onRemove={() => removeItem(rule.id)}
                />
              ) : (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => removeItem(rule.id)}
                    className="absolute -top-1 -right-1 z-10 w-5 h-5 flex items-center justify-center rounded-full bg-error/10 text-error hover:bg-error/20 transition-colors"
                    aria-label="Remove group"
                  >
                    <Icon name="close" size={12} />
                  </button>
                  <RuleGroupEditor
                    rules={rule.children ?? [newRule()]}
                    combinator={rule.combinator ?? "and"}
                    columns={columns}
                    depth={depth + 1}
                    onRulesChange={(children) => updateGroupChildren(rule.id, children)}
                    onCombinatorChange={(c) => updateGroupCombinator(rule.id, c)}
                  />
                </div>
              )}
            </div>
          ))}

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={addRule}
              className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-primary hover:bg-primary/10 rounded transition-colors"
            >
              <Icon name="add" size={14} />
              Add Rule
            </button>
            <button
              type="button"
              onClick={addGroup}
              className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-on-surface-variant hover:bg-surface-container-high rounded transition-colors"
            >
              <Icon name="add_circle_outline" size={14} />
              Add Group
            </button>
          </div>
        </>
      )}
    </div>
  );
}

// ── Single Rule Row ──────────────────────────────────────────────────────────

function RuleRow({
  rule,
  columns,
  onUpdate,
  onRemove,
}: {
  rule: BusinessRule;
  columns: Array<{ name: string; type?: string }>;
  onUpdate: (patch: Partial<BusinessRule>) => void;
  onRemove: () => void;
}) {
  const noValueOps = ["is_null", "is_not_null"];
  const showValue = !noValueOps.includes(rule.operator ?? "");

  return (
    <div className="group rounded border border-outline-variant/20 bg-surface-container-lowest/50 hover:border-outline-variant/40 transition-colors">
      {/* Main rule row */}
      <div className="flex items-center gap-2 px-2 pt-2 pb-1">
        {/* Column */}
        <div className="relative flex-1 min-w-[130px]">
          <select
            value={rule.column ?? ""}
            onChange={(e) => onUpdate({ column: e.target.value })}
            className="w-full appearance-none border border-outline-variant bg-surface-container-lowest px-2 py-1.5 pr-7 text-sm text-on-surface focus:border-primary focus:outline-none rounded"
          >
            <option value="">Select column</option>
            {columns.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
          </select>
          <Icon name="expand_more" size={14} className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-on-surface-variant" />
        </div>

        {/* Operator */}
        <div className="relative min-w-[140px]">
          <select
            value={rule.operator ?? "eq"}
            onChange={(e) => onUpdate({ operator: e.target.value })}
            className="w-full appearance-none border border-outline-variant bg-surface-container-lowest px-2 py-1.5 pr-7 text-sm text-on-surface focus:border-primary focus:outline-none rounded"
          >
            {OPERATORS.map((op) => <option key={op.value} value={op.value}>{op.label}</option>)}
          </select>
          <Icon name="expand_more" size={14} className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-on-surface-variant" />
        </div>

        {/* Value */}
        {showValue && (
          <input
            type="text"
            value={rule.value ?? ""}
            onChange={(e) => onUpdate({ value: e.target.value })}
            placeholder="Value"
            className="flex-1 min-w-[120px] border border-outline-variant bg-surface-container-lowest px-2 py-1.5 text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none rounded"
          />
        )}

        {/* Remove */}
        <button
          type="button"
          onClick={onRemove}
          className="shrink-0 w-6 h-6 flex items-center justify-center text-on-surface-variant/40 hover:text-error transition-colors opacity-0 group-hover:opacity-100 rounded"
          aria-label="Remove rule"
        >
          <Icon name="close" size={15} />
        </button>
      </div>

      {/* Always-visible per-rule output & fail settings */}
      <div className="flex items-center gap-4 px-2 pb-2 pt-0.5">
        {/* Output Column */}
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-label uppercase tracking-widest text-on-surface-variant/60 shrink-0">Output:</span>
          <input
            type="text"
            value={rule.outputColumn ?? ""}
            onChange={(e) => onUpdate({ outputColumn: e.target.value || undefined })}
            placeholder={`${rule.column || "rule"}_result`}
            className="w-36 border border-outline-variant/40 bg-surface-container-lowest px-2 py-0.5 text-xs text-on-surface placeholder:text-on-surface-variant/30 focus:border-primary focus:outline-none rounded"
          />
        </div>

        {/* On Failure */}
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-label uppercase tracking-widest text-on-surface-variant/60 shrink-0">On Failure:</span>
          <div className="relative">
            <select
              value={rule.failAction ?? "flag"}
              onChange={(e) => onUpdate({ failAction: e.target.value })}
              className="appearance-none border border-outline-variant/40 bg-surface-container-lowest px-2 py-0.5 pr-6 text-xs text-on-surface focus:border-primary focus:outline-none rounded"
            >
              {FAIL_ACTIONS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
            </select>
            <Icon name="expand_more" size={12} className="pointer-events-none absolute right-1 top-1/2 -translate-y-1/2 text-on-surface-variant" />
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Combinator Toggle ────────────────────────────────────────────────────────

function CombinatorToggle({ value, onChange }: { value: "and" | "or"; onChange: (v: "and" | "or") => void }) {
  return (
    <div className="inline-flex items-center border border-outline-variant/50 rounded overflow-hidden">
      <button
        type="button"
        onClick={() => onChange("and")}
        className={`px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider transition-colors ${value === "and" ? "bg-primary text-on-primary" : "text-on-surface-variant hover:bg-surface-container-high"}`}
      >
        AND
      </button>
      <button
        type="button"
        onClick={() => onChange("or")}
        className={`px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider transition-colors ${value === "or" ? "bg-primary text-on-primary" : "text-on-surface-variant hover:bg-surface-container-high"}`}
      >
        OR
      </button>
    </div>
  );
}

// ── Code Generation ──────────────────────────────────────────────────────────

function generateCodeFromRules(config: BusinessRulesConfig): string {
  const { rules, combinator } = config;
  if (rules.length === 0) return "-- No rules defined";

  // Separate rules by their fail action mode:
  // - Flag rules get individual CASE WHEN expressions
  // - Reject rules go into a WHERE clause
  const flagRules: BusinessRule[] = [];
  const rejectRules: BusinessRule[] = [];

  for (const rule of rules) {
    const action = rule.failAction ?? "flag";
    if (action === "reject") {
      rejectRules.push(rule);
    } else {
      flagRules.push(rule);
    }
  }

  const lines: string[] = ["SELECT *"];

  // Flag mode: each rule becomes a CASE WHEN expression
  for (const rule of flagRules) {
    if (rule.type === "group") {
      const condition = rulesToSQL(rule.children ?? [], rule.combinator ?? "and");
      const alias = rule.outputColumn || rule.name || "rule_result";
      lines.push(`  CASE WHEN (${condition}) THEN 'pass' ELSE 'fail' END AS "${alias}"`);
    } else {
      const condition = ruleToSQL(rule);
      const alias = rule.outputColumn || rule.name || `${rule.column || "rule"}_result`;
      lines.push(`  CASE WHEN (${condition}) THEN 'pass' ELSE 'fail' END AS "${alias}"`);
    }
  }

  lines.push("FROM source_data");

  // Reject mode: combined into WHERE clause
  if (rejectRules.length > 0) {
    lines.push(`WHERE ${rulesToSQL(rejectRules, combinator)}`);
  }

  return lines.join(",\n").replace(",\nFROM", "\nFROM").replace(",\nWHERE", "\nWHERE") + ";";
}

function rulesToSQL(rules: BusinessRule[], combinator: "and" | "or"): string {
  const joiner = ` ${combinator.toUpperCase()} `;
  const parts = rules
    .map((r) => {
      if (r.type === "group") {
        const inner = rulesToSQL(r.children ?? [], r.combinator ?? "and");
        return `(${inner})`;
      }
      return ruleToSQL(r);
    })
    .filter(Boolean);
  return parts.length > 0 ? parts.join(joiner) : "1=1";
}

function ruleToSQL(rule: BusinessRule): string {
  // If the rule has preserved raw SQL (complex expression like LENGTH, DATEDIFF, etc.), use it directly
  if (rule.rawSql) return rule.rawSql;

  const col = `"${rule.column || "column"}"`;
  const val = rule.value ?? "";
  const opMap: Record<string, string> = {
    eq: `${col} = ${isNaN(Number(val)) ? `'${val}'` : val}`,
    neq: `${col} != ${isNaN(Number(val)) ? `'${val}'` : val}`,
    gt: `${col} > ${isNaN(Number(val)) ? `'${val}'` : val}`,
    lt: `${col} < ${isNaN(Number(val)) ? `'${val}'` : val}`,
    gte: `${col} >= ${isNaN(Number(val)) ? `'${val}'` : val}`,
    lte: `${col} <= ${isNaN(Number(val)) ? `'${val}'` : val}`,
    contains: `${col} LIKE '%${val}%'`,
    not_contains: `${col} NOT LIKE '%${val}%'`,
    starts_with: `${col} LIKE '${val}%'`,
    ends_with: `${col} LIKE '%${val}'`,
    in: `${col} IN (${formatInValues(val)})`,
    not_in: `${col} NOT IN (${formatInValues(val)})`,
    is_null: `${col} IS NULL`,
    is_not_null: `${col} IS NOT NULL`,
    between: `${col} BETWEEN ${val}`,
    regex: `${col} RLIKE '${val}'`,
  };
  return opMap[rule.operator ?? "eq"] ?? `${col} = '${val}'`;
}

/** Format comma-separated values for IN clause, adding quotes around non-numeric values. */
function formatInValues(val: string): string {
  return val
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean)
    .map((v) => (isNaN(Number(v)) ? `'${v}'` : v))
    .join(", ");
}

// ── Default Config ───────────────────────────────────────────────────────────

export function defaultBusinessRulesConfig(): BusinessRulesConfig {
  return {
    rules: [newRule()],
    combinator: "and",
    failMessage: "",
  };
}
