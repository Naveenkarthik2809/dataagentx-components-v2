"use client";

import React from "react";

export interface NodeCardProps {
  nodeType: string;
  label: string;
  description: string;
  icon: string;
  defaultConfig: Record<string, unknown>;
  highlighted?: boolean;
  onClick: () => void;
}

/**
 * NodeCard — Reusable card component for the Add Node Sidebar.
 * Displays an icon, label, and brief description in a consistent card format
 * suitable for a 2-column grid layout.
 */
export function NodeCard({
  label,
  description,
  icon,
  highlighted = false,
  onClick,
}: NodeCardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-col items-start w-full h-24 p-3 rounded-lg border text-left transition-colors duration-150 cursor-pointer ${
        highlighted
          ? "border-blue-400 bg-blue-50 dark:bg-blue-900/20 dark:border-blue-500"
          : "border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:border-gray-300 dark:hover:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-750"
      }`}
      aria-label={`Add ${label} node`}
    >
      <span className="text-lg leading-none">{icon}</span>
      <span className="mt-1.5 text-xs font-medium text-gray-900 dark:text-gray-100 leading-tight truncate w-full">
        {label}
      </span>
      <span className="mt-0.5 text-[10px] text-gray-500 dark:text-gray-400 leading-tight line-clamp-2 w-full">
        {description}
      </span>
    </button>
  );
}
