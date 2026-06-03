"use client";

import React, { useState, useCallback, useEffect } from "react";
import { Icon } from "@/components/ui/icon";
import { WorkspaceModal, ModalCancelButton, ModalPrimaryButton } from "./workspace-modal";
import { CodeEditor, type EditorLanguage } from "@/components/ui/code-editor";

// ── Types ────────────────────────────────────────────────────────────────────

export interface BusinessRule {
  id: string;
  type: "rule" | "group";
  /** For type === "rule" */
  column?: string;
  operator?: string;
  value?: string;
  name?: string;
  /** For type === "group" */
  combinator?: "and" | "or";
  children?: BusinessRule[];
}

export interface BusinessRulesConfig {
  rules: BusinessRule[];
  combinator: "and" | "or";
  failAction: string;
  outputColumn: string;
  failMessage: string;
  customCode?: { code: string; language: EditorLanguage };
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
  const [config, setConfig] = useState<BusinessRulesConfig>({ outputColumn: "rule_result", ...initialValue });
  const [mode, setMode] = useState<"visual" | "code">("visual");

  useEffect(() => {
    if (open) {
      setConfig({ outputColumn: "rule_result", ...initialValue });
      setMode("visual");
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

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
      {/* Toolbar */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-outline-variant/50 bg-surface-container-low">
        <div className="flex items-center gap-3">
          {/* Fail action */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-label uppercase tracking-widest text-on-surface-variant">On Failure:</span>
            <select
              value={config.failAction}
              onChange={(e) => setConfig((p) => ({ ...p, failAction: e.target.value }))}
              className="appearance-none border border-outline-variant/50 bg-surface-container-lowest px-2 py-1 text-xs text-on-surface focus:border-primary focus:outline-none"
            >
              {FAIL_ACTIONS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
            </select>
          </div>
          {/* Output column */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-label uppercase tracking-widest text-on-surface-variant">Output:</span>
            <input
              type="text"
              value={config.outputColumn ?? ""}
              onChange={(e) => setConfig((p) => ({ ...p, outputColumn: e.target.value }))}
              placeholder="rule_result"
              className="w-28 border border-outline-variant/50 bg-surface-container-lowest px-2 py-1 text-xs text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
        </div>
        {/* Mode toggle */}
        <div className="flex items-center gap-1 border border-outline-variant/50 rounded overflow-hidden">
          <button
            type="button"
            onClick={() => setMode("visual")}
            className={`px-3 py-1 text-xs font-medium transition-colors ${mode === "visual" ? "bg-primary text-on-primary" : "text-on-surface-variant hover:bg-surface-container-high"}`}
          >
            Visual
          </button>
          <button
            type="button"
            onClick={() => setMode("code")}
            className={`px-3 py-1 text-xs font-medium transition-colors ${mode === "code" ? "bg-primary text-on-primary" : "text-on-surface-variant hover:bg-surface-container-high"}`}
          >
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
          <div className="h-[400px]">
            <CodeEditor
              value={config.customCode?.code ?? generateCodeFromRules(config)}
              onChange={(val) => setConfig((p) => ({ ...p, customCode: { code: val, language: p.customCode?.language ?? "sql" } }))}
              language={config.customCode?.language ?? "sql"}
              height="100%"
              className="border-0"
            />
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

  const updateItem = (id: string, patch: Partial<BusinessRule>) => {
    onRulesChange(rules.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const removeItem = (id: string) => {
    const filtered = rules.filter((r) => r.id !== id);
    onRulesChange(filtered.length > 0 ? filtered : [newRule()]);
  };

  const updateGroupChildren = (id: string, children: BusinessRule[]) => {
    onRulesChange(rules.map((r) => (r.id === id ? { ...r, children } : r)));
  };

  const updateGroupCombinator = (id: string, c: "and" | "or") => {
    onRulesChange(rules.map((r) => (r.id === id ? { ...r, combinator: c } : r)));
  };

  const borderColor = depth === 0 ? "border-primary/30" : depth === 1 ? "border-blue-300/50" : "border-purple-300/50";
  const bgColor = depth === 0 ? "bg-primary/5" : depth === 1 ? "bg-blue-50/50" : "bg-purple-50/30";

  // Summary for collapsed state
  const ruleCount = rules.length;
  const groupCount = rules.filter((r) => r.type === "group").length;
  const collapsedSummary = `${ruleCount} condition${ruleCount !== 1 ? "s" : ""}${groupCount > 0 ? ` (${groupCount} group${groupCount !== 1 ? "s" : ""})` : ""}`;

  return (
    <div className={`border ${borderColor} ${bgColor} rounded-lg p-3 space-y-2`}>
      {/* Combinator toggle + collapse control */}
      <div className="flex items-center gap-2 mb-2">
        {/* Collapse toggle for nested groups (depth > 0) */}
        {depth > 0 && (
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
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
        {/* Show summary when collapsed */}
        {collapsed && depth > 0 && (
          <span className="text-[10px] text-on-surface-variant/70 ml-auto font-mono">
            {collapsedSummary}
          </span>
        )}
      </div>

      {/* Collapsible content */}
      {!collapsed && (
        <>
          {/* Rules */}
          {rules.map((rule, idx) => (
            <div key={rule.id}>
              {idx > 0 && (
                <div className="flex items-center gap-2 py-1">
                  <div className="flex-1 border-t border-outline-variant/30" />
                  <span className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant/60">
                    {combinator}
                  </span>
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

          {/* Add buttons */}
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
    <div className="flex items-center gap-2 group">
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
  );
}

// ── Combinator Toggle ────────────────────────────────────────────────────────

function CombinatorToggle({
  value,
  onChange,
}: {
  value: "and" | "or";
  onChange: (v: "and" | "or") => void;
}) {
  return (
    <div className="inline-flex items-center border border-outline-variant/50 rounded overflow-hidden">
      <button
        type="button"
        onClick={() => onChange("and")}
        className={`px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider transition-colors ${
          value === "and" ? "bg-primary text-on-primary" : "text-on-surface-variant hover:bg-surface-container-high"
        }`}
      >
        AND
      </button>
      <button
        type="button"
        onClick={() => onChange("or")}
        className={`px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider transition-colors ${
          value === "or" ? "bg-primary text-on-primary" : "text-on-surface-variant hover:bg-surface-container-high"
        }`}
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

  const lines = rulesToSQL(rules, combinator);
  return `SELECT *\nFROM source_data\nWHERE ${lines}`;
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
  const col = rule.column || "column";
  const val = rule.value ?? "";
  const opMap: Record<string, string> = {
    eq: `${col} = '${val}'`,
    neq: `${col} != '${val}'`,
    gt: `${col} > '${val}'`,
    lt: `${col} < '${val}'`,
    gte: `${col} >= '${val}'`,
    lte: `${col} <= '${val}'`,
    contains: `${col} LIKE '%${val}%'`,
    not_contains: `${col} NOT LIKE '%${val}%'`,
    starts_with: `${col} LIKE '${val}%'`,
    ends_with: `${col} LIKE '%${val}'`,
    in: `${col} IN (${val})`,
    not_in: `${col} NOT IN (${val})`,
    is_null: `${col} IS NULL`,
    is_not_null: `${col} IS NOT NULL`,
    between: `${col} BETWEEN ${val}`,
    regex: `${col} RLIKE '${val}'`,
  };
  return opMap[rule.operator ?? "eq"] ?? `${col} = '${val}'`;
}

// ── Default Config ───────────────────────────────────────────────────────────

export function defaultBusinessRulesConfig(): BusinessRulesConfig {
  return {
    rules: [newRule()],
    combinator: "and",
    failAction: "flag",
    outputColumn: "rule_result",
    failMessage: "",
  };
}
