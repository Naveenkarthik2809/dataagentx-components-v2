"use client";

import React, { useState, useMemo, useEffect, useCallback } from "react";
import { Icon } from "@/components/ui/icon";

export interface TableComboboxProps {
  value: string;
  onChange: (v: string) => void;
  options: string[];
  disabled?: boolean;
  placeholder?: string;
}

export function TableCombobox({ value, onChange, options, disabled, placeholder }: TableComboboxProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState(value);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const containerRef = React.useRef<HTMLDivElement>(null);

  // Sync external value changes
  useEffect(() => { setSearch(value); }, [value]);

  const filtered = useMemo(() => {
    if (!search) return options;
    const lower = search.toLowerCase();
    return options.filter((o) => o.toLowerCase().includes(lower));
  }, [search, options]);

  const handleSelect = useCallback((v: string) => {
    onChange(v);
    setSearch(v);
    setOpen(false);
    inputRef.current?.blur();
  }, [onChange]);

  // Close on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  return (
    <div ref={containerRef} className="relative">
      <input
        ref={inputRef}
        value={search}
        onChange={(e) => { setSearch(e.target.value); onChange(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        disabled={disabled}
        placeholder={placeholder}
        className="w-full border border-outline/30 bg-surface-container-lowest px-3 py-2 pr-8 text-sm text-on-surface focus:border-primary focus:outline-none disabled:opacity-50"
      />
      <button
        type="button"
        tabIndex={-1}
        onClick={() => { if (!disabled) { setOpen(!open); inputRef.current?.focus(); } }}
        className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-auto text-on-surface-variant/60"
      >
        <Icon name={open ? "expand_less" : "expand_more"} size={16} />
      </button>

      {open && filtered.length > 0 && (
        <ul className="absolute z-50 mt-1 w-full max-h-52 overflow-y-auto border border-black bg-surface-container-lowest shadow-lg">
          {filtered.map((opt) => (
            <li
              key={opt}
              onClick={() => handleSelect(opt)}
              className={`px-3 py-2 text-sm cursor-pointer transition-colors ${
                opt === value
                  ? "bg-primary/10 text-primary font-medium"
                  : "text-on-surface hover:bg-surface-container-low"
              }`}
            >
              {opt}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
