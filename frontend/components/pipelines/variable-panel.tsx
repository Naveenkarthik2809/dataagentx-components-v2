"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Icon } from "@/components/ui/icon";
import { usePipelineProjectsStore } from "@/stores/pipeline-projects-store";

// ── Validation ──────────────────────────────────────────────────────────────

const VARIABLE_NAME_REGEX = /^[a-zA-Z0-9_]+$/;

/**
 * Validates a pipeline variable name.
 * Returns an error message string if invalid, or null if valid.
 */
export function validateVariableName(name: string): string | null {
  if (!name.trim()) return "Variable name is required";
  if (!VARIABLE_NAME_REGEX.test(name))
    return "Only letters, numbers, and underscores allowed";
  return null;
}

// ── Types ───────────────────────────────────────────────────────────────────

interface VariableRow {
  id: string;
  name: string;
  value: string;
  error?: string;
}

interface VariablePanelProps {
  projectId: string;
}

// ── Component ───────────────────────────────────────────────────────────────

export function VariablePanel({ projectId }: VariablePanelProps) {
  const [variables, setVariables] = useState<VariableRow[]>([]);
  const [saving, setSaving] = useState(false);

  const projects = usePipelineProjectsStore((s) => s.data);
  const updateProject = usePipelineProjectsStore((s) => s.updateProject);
  const fetchProjects = usePipelineProjectsStore((s) => s.fetchProjects);

  // ── Load existing variables on mount ────────────────────────────────────

  useEffect(() => {
    const project = projects.find((p) => p.id === projectId);
    if (!project) {
      fetchProjects();
      return;
    }

    const params = (project.settings?.parameters ?? {}) as Record<string, string>;
    const rows: VariableRow[] = Object.entries(params).map(([name, value]) => ({
      id: crypto.randomUUID(),
      name,
      value: String(value),
    }));
    setVariables(rows);
  }, [projectId, projects, fetchProjects]);

  // ── Handlers ────────────────────────────────────────────────────────────

  const addVariable = useCallback(() => {
    setVariables((prev) => [
      ...prev,
      { id: crypto.randomUUID(), name: "", value: "" },
    ]);
  }, []);

  const removeVariable = useCallback((id: string) => {
    setVariables((prev) => prev.filter((v) => v.id !== id));
  }, []);

  const updateRow = useCallback(
    (id: string, field: "name" | "value", newValue: string) => {
      setVariables((prev) =>
        prev.map((v) => {
          if (v.id !== id) return v;
          const updated = { ...v, [field]: newValue };
          // Clear error when user edits the name field
          if (field === "name") {
            updated.error = undefined;
          }
          return updated;
        })
      );
    },
    []
  );

  // ── Save ────────────────────────────────────────────────────────────────

  const handleSave = useCallback(async () => {
    // Validate all rows
    let hasErrors = false;
    const validated = variables.map((v) => {
      const error = validateVariableName(v.name);
      if (error) hasErrors = true;
      return { ...v, error: error ?? undefined };
    });

    if (hasErrors) {
      setVariables(validated);
      return;
    }

    // Convert rows to Record<string, string>
    const parameters: Record<string, string> = {};
    for (const row of validated) {
      parameters[row.name] = row.value;
    }

    setSaving(true);
    try {
      await updateProject(projectId, { settings: { parameters } });
      toast.success("Pipeline variables saved");
    } catch {
      toast.error("Failed to save pipeline variables");
    } finally {
      setSaving(false);
    }
  }, [variables, projectId, updateProject]);

  // ── Render ──────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col gap-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface tracking-tight">
            Pipeline Variables
          </h3>
          <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant mt-0.5">
            Define variables to parameterize transformation SQL using{" "}
            <code className="font-mono bg-surface-container-high px-1 py-0.5 text-xs">
              {"{{variable_name}}"}
            </code>{" "}
            syntax.
          </p>
        </div>
      </div>

      {/* Variable Rows */}
      {variables.length > 0 && (
        <div className="flex flex-col gap-3">
          {/* Column headers */}
          <div className="grid grid-cols-[1fr_1fr_auto] gap-3 px-1">
            <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
              Name
            </span>
            <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
              Value
            </span>
            <span className="w-8" />
          </div>

          {variables.map((variable) => (
            <div key={variable.id} className="flex flex-col gap-1">
              <div className="grid grid-cols-[1fr_1fr_auto] gap-3 items-center">
                <input
                  type="text"
                  value={variable.name}
                  onChange={(e) =>
                    updateRow(variable.id, "name", e.target.value)
                  }
                  placeholder="variable_name"
                  aria-label="Variable name"
                  aria-invalid={!!variable.error}
                  className={`w-full bg-transparent border-b-2 py-2 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none transition-colors ${
                    variable.error
                      ? "border-error focus:border-error"
                      : "border-outline focus:border-primary"
                  }`}
                />
                <input
                  type="text"
                  value={variable.value}
                  onChange={(e) =>
                    updateRow(variable.id, "value", e.target.value)
                  }
                  placeholder="default_value"
                  aria-label="Variable value"
                  className="w-full bg-transparent border-b-2 border-outline py-2 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors"
                />
                <button
                  type="button"
                  onClick={() => removeVariable(variable.id)}
                  className="w-8 h-8 flex items-center justify-center text-on-surface-variant hover:text-error transition-colors"
                  aria-label="Remove variable"
                >
                  <Icon name="close" size={18} />
                </button>
              </div>
              {variable.error && (
                <span
                  role="alert"
                  className="font-label text-[length:var(--text-label-sm)] text-error pl-1"
                >
                  {variable.error}
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Empty state */}
      {variables.length === 0 && (
        <div className="py-8 flex flex-col items-center gap-2 border border-dashed border-outline-variant">
          <Icon
            name="data_object"
            size={32}
            className="text-on-surface-variant/50"
          />
          <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
            No variables defined yet. Add one to get started.
          </p>
        </div>
      )}

      {/* Actions */}
      <div className="flex items-center gap-3 pt-2">
        <button
          type="button"
          onClick={addVariable}
          className="flex items-center gap-1.5 px-4 py-2 border-2 border-outline-variant font-label text-[length:var(--text-label-md)] uppercase tracking-widest text-on-surface-variant hover:border-primary hover:text-primary transition-colors"
        >
          <Icon name="add" size={16} />
          Add Variable
        </button>

        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="px-6 py-2 bg-primary text-on-primary font-label text-[length:var(--text-label-md)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save Variables"}
        </button>
      </div>
    </div>
  );
}
