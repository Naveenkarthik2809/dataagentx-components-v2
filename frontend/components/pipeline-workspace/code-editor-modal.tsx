"use client";

import React, { useState, useEffect } from "react";
import { Icon } from "@/components/ui/icon";
import { WorkspaceModal, ModalCancelButton, ModalPrimaryButton } from "./workspace-modal";
import { CodeEditor, type EditorLanguage } from "@/components/ui/code-editor";

// ── Types ────────────────────────────────────────────────────────────────────

const LANGUAGE_OPTIONS: { value: EditorLanguage; label: string }[] = [
  { value: "sql", label: "SQL" },
  { value: "python", label: "Python" },
  { value: "javascript", label: "JavaScript" },
  { value: "typescript", label: "TypeScript" },
  { value: "shell", label: "Bash / Shell" },
  { value: "powershell", label: "PowerShell" },
  { value: "r", label: "R" },
  { value: "yaml", label: "YAML" },
  { value: "json", label: "JSON" },
  { value: "markdown", label: "Markdown" },
];

// ── Component ────────────────────────────────────────────────────────────────

interface CodeEditorModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  value: string;
  language?: EditorLanguage;
  onSave: (value: string, language: EditorLanguage) => void;
}

export function CodeEditorModal({
  open,
  onClose,
  title = "Custom Filter",
  value: initialValue,
  language: initialLanguage = "sql",
  onSave,
}: CodeEditorModalProps) {
  const [code, setCode] = useState(initialValue);
  const [language, setLanguage] = useState<EditorLanguage>(initialLanguage);

  // Re-init when modal opens
  useEffect(() => {
    if (open) {
      setCode(initialValue);
      setLanguage(initialLanguage);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handleSave = () => {
    onSave(code, language);
    onClose();
  };

  return (
    <WorkspaceModal
      open={open}
      onClose={onClose}
      title={title}
      icon="code"
      iconColor="text-primary"
      maxWidth="max-w-3xl"
      footer={
        <>
          <ModalCancelButton onClick={onClose} />
          <ModalPrimaryButton onClick={handleSave}>Save</ModalPrimaryButton>
        </>
      }
    >
      {/* Language selector toolbar */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-outline-variant/50 bg-surface-container-low">
        <span className="text-xs font-label uppercase tracking-widest text-on-surface-variant">
          Language
        </span>
        <div className="relative inline-block">
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as EditorLanguage)}
            aria-label="Select code language"
            className="appearance-none pl-2 pr-7 py-1 border border-outline-variant/50 bg-surface-container-lowest text-on-surface-variant font-label text-sm font-medium hover:text-on-surface hover:border-primary focus:border-primary focus:outline-none transition-colors cursor-pointer"
          >
            {LANGUAGE_OPTIONS.map((opt) => (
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
      </div>

      {/* Code editor */}
      <div className="flex-1 min-h-[350px]">
        <CodeEditor
          value={code}
          onChange={(val) => setCode(val)}
          language={language}
          height="350px"
          className="border-0"
        />
      </div>
    </WorkspaceModal>
  );
}
