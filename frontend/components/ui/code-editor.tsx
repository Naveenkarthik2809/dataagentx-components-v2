"use client";

import { useCallback } from "react";
import dynamic from "next/dynamic";

// Lazy-load Monaco to avoid SSR issues
const MonacoEditor = dynamic(() => import("@monaco-editor/react").then((m) => m.default), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center bg-surface-container-lowest">
      <span className="font-label text-[length:var(--text-label-md)] text-on-surface-variant animate-pulse">
        Loading editor…
      </span>
    </div>
  ),
});

export type EditorLanguage = "python" | "sql" | "json" | "yaml" | "javascript" | "markdown" | "shell" | "powershell" | "typescript" | "r";

export interface CodeEditorProps {
  value: string;
  onChange?: (value: string) => void;
  language?: EditorLanguage;
  readOnly?: boolean;
  showMinimap?: boolean;
  showLineNumbers?: boolean;
  height?: string;
  className?: string;
}

export function CodeEditor({
  value,
  onChange,
  language = "python",
  readOnly = false,
  showMinimap = false,
  showLineNumbers = true,
  height = "400px",
  className = "",
}: CodeEditorProps) {
  const handleChange = useCallback(
    (val: string | undefined) => {
      if (onChange && val !== undefined) {
        onChange(val);
      }
    },
    [onChange],
  );

  return (
    <div className={`overflow-hidden border border-outline-variant ${className}`} style={{ height }}>
      <MonacoEditor
        height="100%"
        language={language}
        value={value}
        onChange={handleChange}
        theme="vs-dark"
        options={{
          readOnly,
          minimap: { enabled: showMinimap },
          lineNumbers: showLineNumbers ? "on" : "off",
          fontFamily: "var(--font-mono)",
          fontSize: 13,
          scrollBeyondLastLine: false,
          automaticLayout: true,
          padding: { top: 12 },
          renderLineHighlight: "gutter",
        }}
      />
    </div>
  );
}
