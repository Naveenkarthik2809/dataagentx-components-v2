"use client";

import React, { useCallback, useState, useMemo, useRef, useEffect } from "react";
import { Icon } from "@/components/ui/icon";
import type {
  ConditionExpression,
  ComparisonOperator,
  Operand,
  OperandType,
} from "@/lib/pipeline-workspace/types";

// ── Types ────────────────────────────────────────────────────────────────────

export interface ExpressionBuilderRowProps {
  expression: ConditionExpression;
  upstreamColumns: string[];
  configParams?: string[];
  onChange: (updated: ConditionExpression) => void;
  onRemove: () => void;
}

// ── Constants ────────────────────────────────────────────────────────────────

const OPERAND_TYPES: { label: string; value: OperandType; icon: string }[] = [
  { label: "Column", value: "column", icon: "view_column" },
  { label: "Value", value: "value", icon: "text_fields" },
  { label: "Function", value: "function", icon: "functions" },
  { label: "Data type cast", value: "cast", icon: "swap_horiz" },
  { label: "Conditional", value: "conditional", icon: "help_outline" },
  { label: "Configuration Parameter", value: "config_param", icon: "settings" },
  { label: "Custom Code", value: "custom_code", icon: "code" },
  { label: "Ask AI", value: "ask_ai", icon: "auto_awesome" },
];

const OPERATORS: { label: string; value: ComparisonOperator; unary?: boolean }[] = [
  { label: "equals", value: "eq" },
  { label: "not equals", value: "neq" },
  { label: "greater than", value: "gt" },
  { label: "less than", value: "lt" },
  { label: "greater than or equal", value: "gte" },
  { label: "less than or equal", value: "lte" },
  { label: "contains", value: "contains" },
  { label: "in", value: "in" },
  { label: "is null", value: "is_null", unary: true },
  { label: "is not null", value: "is_not_null", unary: true },
];

const UNARY_OPERATORS: Set<ComparisonOperator> = new Set(["is_null", "is_not_null"]);

/** Supported SQL functions for the searchable function list */
const SQL_FUNCTIONS: { name: string; description: string; paramCount: number }[] = [
  { name: "UPPER", description: "Convert to uppercase", paramCount: 1 },
  { name: "LOWER", description: "Convert to lowercase", paramCount: 1 },
  { name: "TRIM", description: "Remove leading/trailing whitespace", paramCount: 1 },
  { name: "LTRIM", description: "Remove leading whitespace", paramCount: 1 },
  { name: "RTRIM", description: "Remove trailing whitespace", paramCount: 1 },
  { name: "LENGTH", description: "Get string length", paramCount: 1 },
  { name: "SUBSTRING", description: "Extract substring", paramCount: 3 },
  { name: "REPLACE", description: "Replace occurrences", paramCount: 3 },
  { name: "CONCAT", description: "Concatenate strings", paramCount: 2 },
  { name: "COALESCE", description: "Return first non-null value", paramCount: 2 },
  { name: "NULLIF", description: "Return null if values are equal", paramCount: 2 },
  { name: "ABS", description: "Absolute value", paramCount: 1 },
  { name: "CEIL", description: "Round up to nearest integer", paramCount: 1 },
  { name: "FLOOR", description: "Round down to nearest integer", paramCount: 1 },
  { name: "ROUND", description: "Round to decimal places", paramCount: 2 },
  { name: "MOD", description: "Modulo operation", paramCount: 2 },
  { name: "POWER", description: "Raise to power", paramCount: 2 },
  { name: "SQRT", description: "Square root", paramCount: 1 },
  { name: "NOW", description: "Current timestamp", paramCount: 0 },
  { name: "CURRENT_DATE", description: "Current date", paramCount: 0 },
  { name: "DATE_TRUNC", description: "Truncate date to precision", paramCount: 2 },
  { name: "DATE_PART", description: "Extract date part", paramCount: 2 },
  { name: "TO_CHAR", description: "Format as string", paramCount: 2 },
  { name: "TO_NUMBER", description: "Parse string to number", paramCount: 1 },
  { name: "CAST", description: "Cast to data type", paramCount: 2 },
  { name: "COUNT", description: "Count rows", paramCount: 1 },
  { name: "SUM", description: "Sum values", paramCount: 1 },
  { name: "AVG", description: "Average value", paramCount: 1 },
  { name: "MIN", description: "Minimum value", paramCount: 1 },
  { name: "MAX", description: "Maximum value", paramCount: 1 },
  { name: "LEFT", description: "Left substring", paramCount: 2 },
  { name: "RIGHT", description: "Right substring", paramCount: 2 },
  { name: "LPAD", description: "Left pad string", paramCount: 3 },
  { name: "RPAD", description: "Right pad string", paramCount: 3 },
  { name: "REVERSE", description: "Reverse string", paramCount: 1 },
  { name: "SPLIT_PART", description: "Split and get part", paramCount: 3 },
  { name: "REGEXP_REPLACE", description: "Regex replace", paramCount: 3 },
  { name: "REGEXP_MATCH", description: "Regex match", paramCount: 2 },
  { name: "MD5", description: "MD5 hash", paramCount: 1 },
  { name: "SHA256", description: "SHA-256 hash", paramCount: 1 },
];

/** Supported SQL data types for the cast type selector */
const CAST_TYPES: { label: string; value: string }[] = [
  { label: "INTEGER", value: "INTEGER" },
  { label: "BIGINT", value: "BIGINT" },
  { label: "SMALLINT", value: "SMALLINT" },
  { label: "FLOAT", value: "FLOAT" },
  { label: "DOUBLE", value: "DOUBLE" },
  { label: "DECIMAL", value: "DECIMAL" },
  { label: "NUMERIC", value: "NUMERIC" },
  { label: "VARCHAR", value: "VARCHAR" },
  { label: "TEXT", value: "TEXT" },
  { label: "CHAR", value: "CHAR" },
  { label: "BOOLEAN", value: "BOOLEAN" },
  { label: "DATE", value: "DATE" },
  { label: "TIMESTAMP", value: "TIMESTAMP" },
  { label: "TIME", value: "TIME" },
  { label: "JSON", value: "JSON" },
  { label: "JSONB", value: "JSONB" },
  { label: "UUID", value: "UUID" },
  { label: "BYTEA", value: "BYTEA" },
];

// ── Helpers ──────────────────────────────────────────────────────────────────

function createDefaultOperand(type: OperandType): Operand {
  return { type, value: "" };
}

// ── Component ────────────────────────────────────────────────────────────────

export function ExpressionBuilderRow({
  expression,
  upstreamColumns,
  configParams,
  onChange,
  onRemove,
}: ExpressionBuilderRowProps) {
  const isUnary = UNARY_OPERATORS.has(expression.operator);

  // ── Left operand type change ─────────────────────────────────────────────

  const handleLeftOperandTypeChange = useCallback(
    (newType: OperandType) => {
      onChange({
        ...expression,
        left_operand: createDefaultOperand(newType),
      });
    },
    [expression, onChange],
  );

  // ── Left operand change (full operand update) ────────────────────────────

  const handleLeftOperandChange = useCallback(
    (operand: Operand) => {
      onChange({
        ...expression,
        left_operand: operand,
      });
    },
    [expression, onChange],
  );

  // ── Operator change ──────────────────────────────────────────────────────

  const handleOperatorChange = useCallback(
    (operator: ComparisonOperator) => {
      const nowUnary = UNARY_OPERATORS.has(operator);
      onChange({
        ...expression,
        operator,
        right_operand: nowUnary ? null : expression.right_operand ?? createDefaultOperand("value"),
      });
    },
    [expression, onChange],
  );

  // ── Right operand type change ────────────────────────────────────────────

  const handleRightOperandTypeChange = useCallback(
    (newType: OperandType) => {
      onChange({
        ...expression,
        right_operand: createDefaultOperand(newType),
      });
    },
    [expression, onChange],
  );

  // ── Right operand change (full operand update) ───────────────────────────

  const handleRightOperandChange = useCallback(
    (operand: Operand) => {
      onChange({
        ...expression,
        right_operand: operand,
      });
    },
    [expression, onChange],
  );

  // ── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="group flex items-start gap-2 px-2 py-2 rounded-md border border-outline-variant/30 hover:border-outline-variant/60 bg-surface-container-lowest transition-colors">
      {/* Left operand */}
      <div className="flex flex-col gap-1 flex-1 min-w-0">
        {/* Left operand type selector */}
        <div className="relative">
          <select
            value={expression.left_operand.type}
            onChange={(e) => handleLeftOperandTypeChange(e.target.value as OperandType)}
            className="w-full appearance-none border border-outline-variant bg-surface-container-lowest px-2 py-1.5 pr-7 text-sm text-on-surface focus:border-primary focus:outline-none rounded"
            aria-label="Left operand type"
          >
            {OPERAND_TYPES.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <Icon
            name="expand_more"
            size={14}
            className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-on-surface-variant"
          />
        </div>

        {/* Left operand value input */}
        <OperandValueInput
          operand={expression.left_operand}
          upstreamColumns={upstreamColumns}
          configParams={configParams}
          onOperandChange={handleLeftOperandChange}
          side="left"
        />
      </div>

      {/* Operator selector */}
      <div className="shrink-0 w-[140px]">
        <div className="relative">
          <select
            value={expression.operator}
            onChange={(e) => handleOperatorChange(e.target.value as ComparisonOperator)}
            className="w-full appearance-none border border-outline-variant bg-surface-container-lowest px-2 py-1.5 pr-7 text-sm text-on-surface focus:border-primary focus:outline-none rounded"
            aria-label="Comparison operator"
          >
            {OPERATORS.map((op) => (
              <option key={op.value} value={op.value}>
                {op.label}
              </option>
            ))}
          </select>
          <Icon
            name="expand_more"
            size={14}
            className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-on-surface-variant"
          />
        </div>
      </div>

      {/* Right operand (hidden for unary operators) */}
      {!isUnary && (
        <div className="flex flex-col gap-1 flex-1 min-w-0">
          {/* Right operand type selector */}
          <div className="relative">
            <select
              value={expression.right_operand?.type ?? "value"}
              onChange={(e) => handleRightOperandTypeChange(e.target.value as OperandType)}
              className="w-full appearance-none border border-outline-variant bg-surface-container-lowest px-2 py-1.5 pr-7 text-sm text-on-surface focus:border-primary focus:outline-none rounded"
              aria-label="Right operand type"
            >
              {OPERAND_TYPES.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <Icon
              name="expand_more"
              size={14}
              className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-on-surface-variant"
            />
          </div>

          {/* Right operand value input */}
          <OperandValueInput
            operand={expression.right_operand ?? { type: "value", value: "" }}
            upstreamColumns={upstreamColumns}
            configParams={configParams}
            onOperandChange={handleRightOperandChange}
            side="right"
          />
        </div>
      )}

      {/* Remove button */}
      <button
        type="button"
        onClick={onRemove}
        className="shrink-0 mt-1.5 text-on-surface-variant/40 hover:text-error transition-colors opacity-0 group-hover:opacity-100"
        aria-label="Remove condition"
      >
        <Icon name="close" size={16} />
      </button>
    </div>
  );
}

// ── Operand Value Input ──────────────────────────────────────────────────────

interface OperandValueInputProps {
  operand: Operand;
  upstreamColumns: string[];
  configParams?: string[];
  onOperandChange: (operand: Operand) => void;
  side: "left" | "right";
}

function OperandValueInput({
  operand,
  upstreamColumns,
  configParams,
  onOperandChange,
  side,
}: OperandValueInputProps) {
  const handleValueChange = useCallback(
    (value: string) => {
      onOperandChange({ ...operand, value });
    },
    [operand, onOperandChange],
  );

  switch (operand.type) {
    case "column":
      return (
        <div className="relative">
          <select
            value={operand.value}
            onChange={(e) => handleValueChange(e.target.value)}
            className="w-full appearance-none border border-outline-variant bg-surface-container-lowest px-2 py-1.5 pr-7 text-sm text-on-surface focus:border-primary focus:outline-none rounded"
            aria-label={`${side} column`}
          >
            <option value="">Select column…</option>
            {upstreamColumns.map((col) => (
              <option key={col} value={col}>
                {col}
              </option>
            ))}
          </select>
          <Icon
            name="expand_more"
            size={14}
            className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-on-surface-variant"
          />
        </div>
      );

    case "value":
      return (
        <input
          type="text"
          value={operand.value}
          onChange={(e) => handleValueChange(e.target.value)}
          placeholder="Enter value"
          className="w-full border border-outline-variant bg-surface-container-lowest px-2 py-1.5 text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none rounded"
          aria-label={`${side} value`}
        />
      );

    case "function":
      return (
        <FunctionOperandInput
          operand={operand}
          onOperandChange={onOperandChange}
          side={side}
        />
      );

    case "cast":
      return (
        <CastOperandInput
          operand={operand}
          upstreamColumns={upstreamColumns}
          configParams={configParams}
          onOperandChange={onOperandChange}
          side={side}
        />
      );

    case "conditional":
      return (
        <input
          type="text"
          value={operand.value}
          onChange={(e) => handleValueChange(e.target.value)}
          placeholder="Conditional expression"
          className="w-full border border-outline-variant bg-surface-container-lowest px-2 py-1.5 text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none rounded"
          aria-label={`${side} conditional expression`}
        />
      );

    case "config_param":
      return (
        <ConfigParamInput
          operand={operand}
          configParams={configParams}
          onValueChange={handleValueChange}
          side={side}
        />
      );

    case "custom_code":
      return (
        <div className="relative">
          <div className="absolute top-1.5 left-2 flex items-center gap-1 text-on-surface-variant/40 pointer-events-none">
            <Icon name="code" size={12} />
            <span className="text-[10px] uppercase tracking-wider font-label">SQL</span>
          </div>
          <textarea
            value={operand.value}
            onChange={(e) => handleValueChange(e.target.value)}
            placeholder="-- SQL expression returning boolean&#10;column_a > 100 AND column_b IS NOT NULL"
            rows={3}
            className="w-full border border-outline-variant bg-surface-container-high/30 pl-2 pr-2 pt-6 pb-1.5 text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none rounded font-mono resize-y leading-relaxed"
            aria-label={`${side} custom code`}
            spellCheck={false}
          />
        </div>
      );

    case "ask_ai":
      return (
        <div className="relative">
          <input
            type="text"
            value={operand.value}
            onChange={(e) => handleValueChange(e.target.value)}
            placeholder="Describe condition in natural language…"
            className="w-full border border-outline-variant bg-surface-container-lowest pl-2 pr-8 py-1.5 text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none rounded"
            aria-label={`${side} AI prompt`}
          />
          <Icon
            name="auto_awesome"
            size={14}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-primary/60"
          />
        </div>
      );

    default:
      return (
        <input
          type="text"
          value={operand.value}
          onChange={(e) => handleValueChange(e.target.value)}
          placeholder="Enter value"
          className="w-full border border-outline-variant bg-surface-container-lowest px-2 py-1.5 text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none rounded"
          aria-label={`${side} operand value`}
        />
      );
  }
}

// ── Function Operand Input ───────────────────────────────────────────────────

interface FunctionOperandInputProps {
  operand: Operand;
  onOperandChange: (operand: Operand) => void;
  side: "left" | "right";
}

function FunctionOperandInput({
  operand,
  onOperandChange,
  side,
}: FunctionOperandInputProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedFunction = useMemo(
    () => SQL_FUNCTIONS.find((f) => f.name === operand.function_name),
    [operand.function_name],
  );

  const filteredFunctions = useMemo(() => {
    if (!searchQuery.trim()) return SQL_FUNCTIONS;
    const q = searchQuery.toLowerCase();
    return SQL_FUNCTIONS.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q),
    );
  }, [searchQuery]);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [isOpen]);

  const handleFunctionSelect = useCallback(
    (fn: (typeof SQL_FUNCTIONS)[number]) => {
      const args = new Array(fn.paramCount).fill("");
      onOperandChange({
        ...operand,
        function_name: fn.name,
        function_args: args,
        value: fn.paramCount === 0 ? `${fn.name}()` : "",
      });
      setIsOpen(false);
      setSearchQuery("");
    },
    [operand, onOperandChange],
  );

  const handleArgChange = useCallback(
    (idx: number, value: string) => {
      const args = [...(operand.function_args ?? [])];
      args[idx] = value;
      const fnName = operand.function_name ?? "";
      onOperandChange({
        ...operand,
        function_args: args,
        value: `${fnName}(${args.join(", ")})`,
      });
    },
    [operand, onOperandChange],
  );

  return (
    <div ref={containerRef} className="flex flex-col gap-1">
      {/* Function selector with search */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="w-full flex items-center justify-between border border-outline-variant bg-surface-container-lowest px-2 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none rounded"
          aria-label={`${side} function selector`}
          aria-expanded={isOpen}
        >
          <span className={operand.function_name ? "text-on-surface" : "text-on-surface-variant/50"}>
            {operand.function_name ?? "Select function…"}
          </span>
          <Icon name={isOpen ? "expand_less" : "expand_more"} size={14} className="text-on-surface-variant" />
        </button>

        {/* Dropdown with search */}
        {isOpen && (
          <div className="absolute z-50 top-full left-0 right-0 mt-0.5 border border-outline-variant bg-surface-container-lowest rounded shadow-md max-h-48 flex flex-col">
            <div className="p-1.5 border-b border-outline-variant/30">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search functions…"
                className="w-full bg-transparent px-1.5 py-1 text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none"
                aria-label="Search SQL functions"
                autoFocus
              />
            </div>
            <div className="overflow-y-auto flex-1">
              {filteredFunctions.length === 0 ? (
                <div className="px-3 py-2 text-sm text-on-surface-variant/50">
                  No functions found
                </div>
              ) : (
                filteredFunctions.map((fn) => (
                  <button
                    key={fn.name}
                    type="button"
                    onClick={() => handleFunctionSelect(fn)}
                    className={`w-full text-left px-3 py-1.5 text-sm hover:bg-primary/5 transition-colors flex items-center justify-between gap-2 ${
                      fn.name === operand.function_name ? "bg-primary/10 text-primary" : "text-on-surface"
                    }`}
                  >
                    <span className="font-mono text-xs">{fn.name}</span>
                    <span className="text-[10px] text-on-surface-variant/60 truncate">
                      {fn.description}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Parameter inputs when a function is selected */}
      {selectedFunction && selectedFunction.paramCount > 0 && (
        <div className="flex flex-col gap-0.5 pl-2 border-l-2 border-primary/20">
          {Array.from({ length: selectedFunction.paramCount }, (_, idx) => (
            <input
              key={idx}
              type="text"
              value={operand.function_args?.[idx] ?? ""}
              onChange={(e) => handleArgChange(idx, e.target.value)}
              placeholder={`Parameter ${idx + 1}`}
              className="w-full border border-outline-variant/60 bg-surface-container-lowest px-2 py-1 text-xs text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none rounded font-mono"
              aria-label={`${side} function parameter ${idx + 1}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ── Cast Operand Input ───────────────────────────────────────────────────────

interface CastOperandInputProps {
  operand: Operand;
  upstreamColumns: string[];
  configParams?: string[];
  onOperandChange: (operand: Operand) => void;
  side: "left" | "right";
}

function CastOperandInput({
  operand,
  upstreamColumns,
  configParams,
  onOperandChange,
  side,
}: CastOperandInputProps) {
  const handleCastTypeChange = useCallback(
    (castType: string) => {
      onOperandChange({
        ...operand,
        cast_type: castType,
        value: castType,
      });
    },
    [operand, onOperandChange],
  );

  const handleSourceOperandChange = useCallback(
    (sourceOperand: Operand) => {
      onOperandChange({
        ...operand,
        source_operand: sourceOperand,
      });
    },
    [operand, onOperandChange],
  );

  const handleSourceValueChange = useCallback(
    (value: string) => {
      const source = operand.source_operand ?? { type: "column" as OperandType, value: "" };
      onOperandChange({
        ...operand,
        source_operand: { ...source, value },
      });
    },
    [operand, onOperandChange],
  );

  const handleSourceTypeChange = useCallback(
    (type: OperandType) => {
      onOperandChange({
        ...operand,
        source_operand: { type, value: "" },
      });
    },
    [operand, onOperandChange],
  );

  const sourceOperand = operand.source_operand ?? { type: "column" as OperandType, value: "" };

  return (
    <div className="flex flex-col gap-1.5">
      {/* Target type selector */}
      <div className="relative">
        <select
          value={operand.cast_type ?? ""}
          onChange={(e) => handleCastTypeChange(e.target.value)}
          className="w-full appearance-none border border-outline-variant bg-surface-container-lowest px-2 py-1.5 pr-7 text-sm text-on-surface focus:border-primary focus:outline-none rounded"
          aria-label={`${side} target cast type`}
        >
          <option value="">Select target type…</option>
          {CAST_TYPES.map((ct) => (
            <option key={ct.value} value={ct.value}>
              {ct.label}
            </option>
          ))}
        </select>
        <Icon
          name="expand_more"
          size={14}
          className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-on-surface-variant"
        />
      </div>

      {/* Nested source operand */}
      <div className="pl-2 border-l-2 border-primary/20">
        <span className="text-[10px] uppercase tracking-wider text-on-surface-variant/60 font-label mb-0.5 block">
          Source
        </span>

        {/* Source operand type selector */}
        <div className="relative mb-1">
          <select
            value={sourceOperand.type}
            onChange={(e) => handleSourceTypeChange(e.target.value as OperandType)}
            className="w-full appearance-none border border-outline-variant/60 bg-surface-container-lowest px-2 py-1 pr-7 text-xs text-on-surface focus:border-primary focus:outline-none rounded"
            aria-label={`${side} cast source type`}
          >
            <option value="column">Column</option>
            <option value="value">Value</option>
            <option value="config_param">Config Parameter</option>
          </select>
          <Icon
            name="expand_more"
            size={12}
            className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-on-surface-variant"
          />
        </div>

        {/* Source operand value input (simplified — not recursive to avoid deep nesting) */}
        {sourceOperand.type === "column" ? (
          <div className="relative">
            <select
              value={sourceOperand.value}
              onChange={(e) => handleSourceValueChange(e.target.value)}
              className="w-full appearance-none border border-outline-variant/60 bg-surface-container-lowest px-2 py-1 pr-7 text-xs text-on-surface focus:border-primary focus:outline-none rounded"
              aria-label={`${side} cast source column`}
            >
              <option value="">Select column…</option>
              {upstreamColumns.map((col) => (
                <option key={col} value={col}>
                  {col}
                </option>
              ))}
            </select>
            <Icon
              name="expand_more"
              size={12}
              className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-on-surface-variant"
            />
          </div>
        ) : sourceOperand.type === "config_param" ? (
          <ConfigParamInput
            operand={sourceOperand}
            configParams={configParams}
            onValueChange={handleSourceValueChange}
            side={side}
            compact
          />
        ) : (
          <input
            type="text"
            value={sourceOperand.value}
            onChange={(e) => handleSourceValueChange(e.target.value)}
            placeholder="Enter value"
            className="w-full border border-outline-variant/60 bg-surface-container-lowest px-2 py-1 text-xs text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none rounded"
            aria-label={`${side} cast source value`}
          />
        )}
      </div>
    </div>
  );
}

// ── Configuration Parameter Input ────────────────────────────────────────────

interface ConfigParamInputProps {
  operand: Operand;
  configParams?: string[];
  onValueChange: (value: string) => void;
  side: "left" | "right";
  compact?: boolean;
}

function ConfigParamInput({
  operand,
  configParams,
  onValueChange,
  side,
  compact,
}: ConfigParamInputProps) {
  const inputClasses = compact
    ? "w-full border border-outline-variant/60 bg-surface-container-lowest px-2 py-1 text-xs text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none rounded"
    : "w-full border border-outline-variant bg-surface-container-lowest px-2 py-1.5 text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none rounded";

  const selectClasses = compact
    ? "w-full appearance-none border border-outline-variant/60 bg-surface-container-lowest px-2 py-1 pr-7 text-xs text-on-surface focus:border-primary focus:outline-none rounded"
    : "w-full appearance-none border border-outline-variant bg-surface-container-lowest px-2 py-1.5 pr-7 text-sm text-on-surface focus:border-primary focus:outline-none rounded";

  // If configParams are provided, render as a dropdown
  if (configParams && configParams.length > 0) {
    return (
      <div className="relative">
        <select
          value={operand.value}
          onChange={(e) => onValueChange(e.target.value)}
          className={selectClasses}
          aria-label={`${side} configuration parameter`}
        >
          <option value="">Select parameter…</option>
          {configParams.map((param) => (
            <option key={param} value={param}>
              {param}
            </option>
          ))}
        </select>
        <Icon
          name="expand_more"
          size={compact ? 12 : 14}
          className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-on-surface-variant"
        />
      </div>
    );
  }

  // Fallback to text input when no configParams are available
  return (
    <input
      type="text"
      value={operand.value}
      onChange={(e) => onValueChange(e.target.value)}
      placeholder="{{parameter_name}}"
      className={inputClasses}
      aria-label={`${side} configuration parameter`}
    />
  );
}
