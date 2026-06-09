"use client";

import React from "react";
import { Icon } from "@/components/ui/icon";

export function SidebarHeader({ label, subLabel, onClose }: { label: string; subLabel: string; onClose: () => void }) {
  return (
    <div className="flex items-center justify-between border-b border-outline/20 px-4 py-3 shrink-0">
      <div>
        <h3 className="text-sm font-medium text-on-surface">{label}</h3>
        <p className="text-xs text-on-surface-variant uppercase tracking-wider">{subLabel}</p>
      </div>
      <button type="button" onClick={onClose} className="p-1 text-on-surface-variant hover:text-on-surface transition-colors" aria-label="Close">
        <Icon name="close" size={18} />
      </button>
    </div>
  );
}

export function SidebarField({ label, optional, children }: { label: string; optional?: boolean; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-medium text-on-surface-variant">
        {label}
        {optional && <span className="ml-1 text-on-surface-variant/60 font-normal">(optional)</span>}
      </label>
      {children}
    </div>
  );
}

export function SidebarSelect({ value, onChange, disabled, children }: {
  value: string; onChange: (v: string) => void; disabled?: boolean; children: React.ReactNode;
}) {
  return (
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className="w-full appearance-none rounded-lg border border-outline/30 bg-surface-container-lowest px-3 py-2 pr-8 text-sm text-on-surface focus:border-primary focus:outline-none disabled:bg-surface-container-low disabled:text-on-surface-variant/50"
      >
        {children}
      </select>
      <Icon name="expand_more" size={16} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant/50" />
    </div>
  );
}

export function SidebarTextInput({ value, onChange, placeholder, icon }: {
  value: string; onChange: (v: string) => void; placeholder?: string; icon?: string;
}) {
  return (
    <div className="relative">
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-lg border border-outline/30 bg-surface-container-lowest px-3 py-2 pr-8 text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none"
      />
      {icon && <Icon name={icon} size={14} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant/50" />}
    </div>
  );
}

export function SidebarSubValue({ children }: { children: React.ReactNode }) {
  return <p className="text-xs text-tertiary font-mono mt-0.5">{children}</p>;
}

export function SidebarSaveBtn({ onClick, isLoading }: { onClick: () => void | Promise<void>; isLoading?: boolean }) {
  return (
    <div className="border-t border-outline/20 px-4 py-3 shrink-0">
      <button
        type="button"
        onClick={onClick}
        disabled={isLoading}
        className="w-full rounded-lg bg-primary px-4 py-2 text-sm font-medium text-on-primary hover:opacity-90 transition-opacity focus:outline-none disabled:opacity-70 disabled:cursor-not-allowed flex items-center justify-center gap-2"
      >
        {isLoading && (
          <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
        )}
        {isLoading ? "Saving..." : "Save"}
      </button>
    </div>
  );
}
