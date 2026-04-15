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

  // Sync external value changes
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
        size={18}
        className="absolute left-2 text-on-surface-variant"
      />
      <input
        type="text"
        value={local}
        onChange={(e) => handleChange(e.target.value)}
        placeholder={placeholder}
        className="w-full bg-surface-container-low border-b-2 border-outline py-2 pl-8 pr-3 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors"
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
    <div className={`flex flex-col gap-1 ${className}`}>
      <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
        {label}
      </label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="bg-surface-container-low border-b-2 border-outline px-2 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none transition-colors"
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
    <div className={`flex flex-col gap-1 ${className}`}>
      <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
        {label}
      </span>
      <div className="flex flex-wrap gap-1.5">
        {options.map((opt) => {
          const selected = values.includes(opt.value);
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => toggle(opt.value)}
              className={`px-2.5 py-1 font-label text-[length:var(--text-label-md)] uppercase tracking-widest transition-colors ${
                selected
                  ? "bg-primary text-on-primary"
                  : "bg-surface-container-high text-on-surface-variant hover:bg-surface-container-highest"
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
    <div className={`flex flex-col gap-1 ${className}`}>
      <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
        {label}
      </span>
      <div className="flex items-center gap-2">
        <input
          type="date"
          value={startDate}
          onChange={(e) => onChange(e.target.value, endDate)}
          className="bg-surface-container-low border-b-2 border-outline px-2 py-1.5 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none transition-colors"
        />
        <span className="text-on-surface-variant">—</span>
        <input
          type="date"
          value={endDate}
          onChange={(e) => onChange(startDate, e.target.value)}
          className="bg-surface-container-low border-b-2 border-outline px-2 py-1.5 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none transition-colors"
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
    <div className={`flex flex-wrap items-end gap-4 ${className}`}>
      <SearchInput
        value={searchValue}
        onChange={onSearchChange}
        placeholder={searchPlaceholder}
        className="min-w-[200px] flex-1"
      />
      {children}
    </div>
  );
}
