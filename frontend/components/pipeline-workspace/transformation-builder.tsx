"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import type { CanvasNode, TransformSubtype } from "@/lib/pipeline-workspace/types";

const transformOptions: { value: TransformSubtype; label: string; icon: string }[] = [
  { value: "deduplication", label: "Deduplication", icon: "filter_list" },
  { value: "type-casting", label: "Type Casting", icon: "swap_horiz" },
  { value: "null-handling", label: "Null Handling", icon: "block" },
  { value: "data-validation", label: "Data Validation", icon: "verified" },
  { value: "standardization", label: "Standardization", icon: "straighten" },
  { value: "pii-masking", label: "PII Masking", icon: "shield" },
  { value: "filter", label: "Filter", icon: "filter_alt" },
  { value: "join", label: "Join", icon: "merge_type" },
  { value: "aggregate", label: "Aggregate", icon: "functions" },
  { value: "custom-expression", label: "Custom Expression", icon: "code" },
];

const mockColumns = ["id", "email", "full_name", "phone", "created_at", "status", "country_code", "amount", "order_id", "user_id"];

interface TransformationBuilderProps {
  node: CanvasNode;
}

export function TransformationBuilder({ node }: TransformationBuilderProps) {
  const { updateNodeConfig } = useWorkspaceStore();
  const currentType = node.config.transformType ?? "filter";
  const config = (node.config.transformConfig ?? {}) as Record<string, string>;

  const setType = (type: TransformSubtype) => {
    updateNodeConfig(node.id, { transformType: type, transformConfig: {} });
  };

  const setConfig = (key: string, value: string) => {
    updateNodeConfig(node.id, {
      transformConfig: { ...config, [key]: value },
    });
  };

  return (
    <div className="space-y-4">
      {/* Transform type selector */}
      <div>
        <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1.5">
          Transform Type
        </label>
        <div className="grid grid-cols-2 gap-1">
          {transformOptions.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setType(opt.value)}
              className={`flex items-center gap-1.5 px-2 py-1.5 text-left font-label text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
                currentType === opt.value
                  ? "bg-primary text-on-primary"
                  : "bg-surface-container-low text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high"
              }`}
            >
              <Icon name={opt.icon} size={12} />
              <span className="truncate">{opt.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Config fields based on type */}
      <div className="border-t border-outline-variant pt-3 space-y-3">
        {currentType === "deduplication" && (
          <DeduplicationFields config={config} setConfig={setConfig} />
        )}
        {currentType === "type-casting" && (
          <TypeCastingFields config={config} setConfig={setConfig} />
        )}
        {currentType === "null-handling" && (
          <NullHandlingFields config={config} setConfig={setConfig} />
        )}
        {currentType === "data-validation" && (
          <DataValidationFields config={config} setConfig={setConfig} />
        )}
        {currentType === "standardization" && (
          <StandardizationFields config={config} setConfig={setConfig} />
        )}
        {currentType === "pii-masking" && (
          <PiiMaskingFields config={config} setConfig={setConfig} />
        )}
        {currentType === "filter" && (
          <FilterFields config={config} setConfig={setConfig} />
        )}
        {currentType === "join" && (
          <JoinFields config={config} setConfig={setConfig} />
        )}
        {currentType === "aggregate" && (
          <AggregateFields config={config} setConfig={setConfig} />
        )}
        {currentType === "custom-expression" && (
          <CustomExpressionFields config={config} setConfig={setConfig} />
        )}
      </div>
    </div>
  );
}

// ── Field Components ────────────────────────────────────────────────────────

function FieldLabel({ children }: { children: React.ReactNode }) {
  return <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant block mb-1">{children}</label>;
}

function SelectField({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <div>
      <FieldLabel>{label}</FieldLabel>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="w-full bg-surface-container-low border border-outline-variant px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none">
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

function ColumnSelect({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <SelectField label={label} value={value} onChange={onChange} options={mockColumns.map((c) => ({ value: c, label: c }))} />
  );
}

function TextField({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div>
      <FieldLabel>{label}</FieldLabel>
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="w-full bg-surface-container-low border border-outline-variant px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none" />
    </div>
  );
}

// ── Transform-specific fields ───────────────────────────────────────────────

function DeduplicationFields({ config, setConfig }: { config: Record<string, string>; setConfig: (k: string, v: string) => void }) {
  return (
    <>
      <ColumnSelect label="Deduplicate By" value={config.column ?? "email"} onChange={(v) => setConfig("column", v)} />
      <SelectField label="Keep Strategy" value={config.keepStrategy ?? "last"} onChange={(v) => setConfig("keepStrategy", v)} options={[
        { value: "first", label: "First" }, { value: "last", label: "Last" }, { value: "min", label: "Min" }, { value: "max", label: "Max" },
      ]} />
      <ColumnSelect label="Order By" value={config.orderBy ?? "created_at"} onChange={(v) => setConfig("orderBy", v)} />
    </>
  );
}

function TypeCastingFields({ config, setConfig }: { config: Record<string, string>; setConfig: (k: string, v: string) => void }) {
  return (
    <>
      <ColumnSelect label="Column" value={config.column ?? "id"} onChange={(v) => setConfig("column", v)} />
      <SelectField label="From Type" value={config.fromType ?? "VARCHAR"} onChange={(v) => setConfig("fromType", v)} options={[
        { value: "VARCHAR", label: "VARCHAR" }, { value: "INTEGER", label: "INTEGER" }, { value: "DECIMAL", label: "DECIMAL" }, { value: "TIMESTAMP", label: "TIMESTAMP" }, { value: "BOOLEAN", label: "BOOLEAN" },
      ]} />
      <SelectField label="To Type" value={config.toType ?? "INTEGER"} onChange={(v) => setConfig("toType", v)} options={[
        { value: "VARCHAR", label: "VARCHAR" }, { value: "INTEGER", label: "INTEGER" }, { value: "DECIMAL", label: "DECIMAL" }, { value: "TIMESTAMP", label: "TIMESTAMP" }, { value: "BOOLEAN", label: "BOOLEAN" },
      ]} />
    </>
  );
}

function NullHandlingFields({ config, setConfig }: { config: Record<string, string>; setConfig: (k: string, v: string) => void }) {
  return (
    <>
      <ColumnSelect label="Column" value={config.column ?? "phone"} onChange={(v) => setConfig("column", v)} />
      <SelectField label="Strategy" value={config.strategy ?? "static"} onChange={(v) => setConfig("strategy", v)} options={[
        { value: "static", label: "Static Value" }, { value: "mean", label: "Mean" }, { value: "median", label: "Median" }, { value: "drop", label: "Drop Rows" },
      ]} />
      {(config.strategy ?? "static") === "static" && (
        <TextField label="Static Value" value={config.staticValue ?? ""} onChange={(v) => setConfig("staticValue", v)} placeholder="Replacement value" />
      )}
    </>
  );
}

function DataValidationFields({ config, setConfig }: { config: Record<string, string>; setConfig: (k: string, v: string) => void }) {
  return (
    <>
      <ColumnSelect label="Column" value={config.column ?? "email"} onChange={(v) => setConfig("column", v)} />
      <SelectField label="Rule" value={config.rule ?? "not_null"} onChange={(v) => setConfig("rule", v)} options={[
        { value: "not_null", label: "Not Null" }, { value: "unique", label: "Unique" }, { value: "regex", label: "Regex" }, { value: "range", label: "Range" }, { value: "custom_sql", label: "Custom SQL" },
      ]} />
      {["regex", "range", "custom_sql"].includes(config.rule ?? "") && (
        <TextField label="Rule Value" value={config.ruleValue ?? ""} onChange={(v) => setConfig("ruleValue", v)} placeholder={config.rule === "regex" ? "^[a-zA-Z0-9+_.-]+@[a-zA-Z0-9.-]+$" : "Enter value"} />
      )}
    </>
  );
}

function StandardizationFields({ config, setConfig }: { config: Record<string, string>; setConfig: (k: string, v: string) => void }) {
  return (
    <>
      <ColumnSelect label="Column" value={config.column ?? "full_name"} onChange={(v) => setConfig("column", v)} />
      <SelectField label="Operation" value={config.operation ?? "trim"} onChange={(v) => setConfig("operation", v)} options={[
        { value: "trim", label: "Trim Whitespace" }, { value: "lowercase", label: "Lowercase" }, { value: "uppercase", label: "Uppercase" },
        { value: "date_format", label: "Date Format" }, { value: "phone_format", label: "Phone Format" }, { value: "country_code", label: "Country Code" },
      ]} />
      {config.operation === "date_format" && (
        <TextField label="Format" value={config.format ?? ""} onChange={(v) => setConfig("format", v)} placeholder="YYYY-MM-DD" />
      )}
    </>
  );
}

function PiiMaskingFields({ config, setConfig }: { config: Record<string, string>; setConfig: (k: string, v: string) => void }) {
  return (
    <>
      <ColumnSelect label="Column" value={config.column ?? "email"} onChange={(v) => setConfig("column", v)} />
      <SelectField label="Strategy" value={config.strategy ?? "hash"} onChange={(v) => setConfig("strategy", v)} options={[
        { value: "full_mask", label: "Full Mask (***)" }, { value: "partial_mask", label: "Partial Mask (j***@...)" },
        { value: "hash", label: "Hash (SHA-256)" }, { value: "tokenize", label: "Tokenize" },
      ]} />
    </>
  );
}

function FilterFields({ config, setConfig }: { config: Record<string, string>; setConfig: (k: string, v: string) => void }) {
  return (
    <>
      <ColumnSelect label="Column" value={config.column ?? "status"} onChange={(v) => setConfig("column", v)} />
      <SelectField label="Operator" value={config.operator ?? "eq"} onChange={(v) => setConfig("operator", v)} options={[
        { value: "eq", label: "Equals" }, { value: "neq", label: "Not Equals" }, { value: "gt", label: "Greater Than" },
        { value: "lt", label: "Less Than" }, { value: "gte", label: ">=" }, { value: "lte", label: "<=" },
        { value: "contains", label: "Contains" }, { value: "in", label: "In" },
      ]} />
      <TextField label="Value" value={config.value ?? ""} onChange={(v) => setConfig("value", v)} placeholder="Filter value" />
    </>
  );
}

function JoinFields({ config, setConfig }: { config: Record<string, string>; setConfig: (k: string, v: string) => void }) {
  return (
    <>
      <SelectField label="Join Type" value={config.joinType ?? "inner"} onChange={(v) => setConfig("joinType", v)} options={[
        { value: "inner", label: "Inner Join" }, { value: "left", label: "Left Join" }, { value: "right", label: "Right Join" },
        { value: "full", label: "Full Outer Join" }, { value: "cross", label: "Cross Join" },
      ]} />
      <ColumnSelect label="Left Key" value={config.leftKey ?? "id"} onChange={(v) => setConfig("leftKey", v)} />
      <ColumnSelect label="Right Key" value={config.rightKey ?? "user_id"} onChange={(v) => setConfig("rightKey", v)} />
    </>
  );
}

function AggregateFields({ config, setConfig }: { config: Record<string, string>; setConfig: (k: string, v: string) => void }) {
  return (
    <>
      <ColumnSelect label="Group By" value={config.groupBy ?? "user_id"} onChange={(v) => setConfig("groupBy", v)} />
      <ColumnSelect label="Aggregate Column" value={config.aggColumn ?? "amount"} onChange={(v) => setConfig("aggColumn", v)} />
      <SelectField label="Function" value={config.aggFunction ?? "SUM"} onChange={(v) => setConfig("aggFunction", v)} options={[
        { value: "SUM", label: "SUM" }, { value: "COUNT", label: "COUNT" }, { value: "AVG", label: "AVG" },
        { value: "MIN", label: "MIN" }, { value: "MAX", label: "MAX" },
      ]} />
    </>
  );
}

function CustomExpressionFields({ config, setConfig }: { config: Record<string, string>; setConfig: (k: string, v: string) => void }) {
  return (
    <>
      <SelectField label="Language" value={config.language ?? "sql"} onChange={(v) => setConfig("language", v)} options={[
        { value: "sql", label: "SQL" }, { value: "python", label: "Python" },
      ]} />
      <div>
        <FieldLabel>Expression</FieldLabel>
        <textarea
          value={config.expression ?? ""}
          onChange={(e) => setConfig("expression", e.target.value)}
          rows={6}
          placeholder={config.language === "python" ? "# Python expression\ndf['new_col'] = df['amount'] * 1.1" : "-- SQL expression\nCASE WHEN amount > 100 THEN 'high' ELSE 'low' END"}
          className="w-full bg-surface-container-low border border-outline-variant px-2 py-1.5 text-xs font-mono text-on-surface focus:border-primary focus:outline-none resize-none"
        />
      </div>
    </>
  );
}
