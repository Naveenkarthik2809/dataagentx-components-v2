"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";

// ---------------------------------------------------------------------------
// Text search input with debounce
// ---------------------------------------------------------------------------

export interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  debounceMs?: number;
  className?: string;
}

export function SearchInput({
  value,
  onChange,
  placeholder = "Search…",
  debounceMs = 300,
  className = "",
}: SearchInputProps) {
  const [local, setLocal] = useState(value);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setLocal(value);
  }, [value]);

  const handleChange = useCallback(
    (v: string) => {
      setLocal(v);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => onChange(v), debounceMs);
    },
    [onChange, debounceMs],
  );

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return (
    <div className={`relative flex items-center ${className}`}>
      <Icon
        name="search"
        size={16}
        className="absolute left-3 text-on-surface-variant/60"
      />
      <input
        type="text"
        value={local}
        onChange={(e) => handleChange(e.target.value)}
        placeholder={placeholder}
        className="w-full bg-surface-container-lowest border border-outline/60 rounded-md py-2 pl-9 pr-3 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-on-surface-variant/50 focus:ring-1 focus:ring-on-surface-variant/10 focus:outline-none transition-all"
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Select filter
// ---------------------------------------------------------------------------

export interface SelectFilterProps {
  label: string;
  value: string;
  options: { label: string; value: string }[];
  onChange: (value: string) => void;
  className?: string;
}

export function SelectFilter({
  label,
  value,
  options,
  onChange,
  className = "",
}: SelectFilterProps) {
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <label className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant whitespace-nowrap">
        {label}
      </label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="bg-surface-container-lowest border border-outline/60 rounded-md px-2.5 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-on-surface-variant/50 focus:ring-1 focus:ring-on-surface-variant/10 focus:outline-none transition-all appearance-none cursor-pointer"
      >
        <option value="">All</option>
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Multi-select filter
// ---------------------------------------------------------------------------

export interface MultiSelectFilterProps {
  label: string;
  values: string[];
  options: { label: string; value: string }[];
  onChange: (values: string[]) => void;
  className?: string;
}

export function MultiSelectFilter({
  label,
  values,
  options,
  onChange,
  className = "",
}: MultiSelectFilterProps) {
  const toggle = (val: string) => {
    onChange(
      values.includes(val)
        ? values.filter((v) => v !== val)
        : [...values, val],
    );
  };

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant whitespace-nowrap">
        {label}
      </span>
      <div className="flex flex-wrap gap-1">
        {options.map((opt) => {
          const selected = values.includes(opt.value);
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => toggle(opt.value)}
              className={`px-2.5 py-1 rounded-md font-label text-[length:var(--text-label-sm)] transition-colors ${
                selected
                  ? "bg-on-surface text-surface"
                  : "bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high"
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Date range filter
// ---------------------------------------------------------------------------

export interface DateRangeFilterProps {
  label: string;
  startDate: string;
  endDate: string;
  onChange: (start: string, end: string) => void;
  className?: string;
}

export function DateRangeFilter({
  label,
  startDate,
  endDate,
  onChange,
  className = "",
}: DateRangeFilterProps) {
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant whitespace-nowrap">
        {label}
      </span>
      <div className="flex items-center gap-1.5">
        <input
          type="date"
          value={startDate}
          onChange={(e) => onChange(e.target.value, endDate)}
          className="bg-surface-container-lowest border border-outline/60 rounded-md px-2 py-1.5 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-on-surface-variant/50 focus:outline-none transition-all"
        />
        <span className="text-on-surface-variant text-xs">to</span>
        <input
          type="date"
          value={endDate}
          onChange={(e) => onChange(startDate, e.target.value)}
          className="bg-surface-container-lowest border border-outline/60 rounded-md px-2 py-1.5 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-on-surface-variant/50 focus:outline-none transition-all"
        />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Composed search + filter bar
// ---------------------------------------------------------------------------

export interface SearchFilterBarProps {
  searchValue: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  children?: React.ReactNode;
  className?: string;
}

export function SearchFilterBar({
  searchValue,
  onSearchChange,
  searchPlaceholder,
  children,
  className = "",
}: SearchFilterBarProps) {
  return (
    <div className={`flex flex-wrap items-center gap-3 ${className}`}>
      <SearchInput
        value={searchValue}
        onChange={onSearchChange}
        placeholder={searchPlaceholder}
        className="min-w-[200px] max-w-sm flex-1"
      />
      {children}
    </div>
  );
}
