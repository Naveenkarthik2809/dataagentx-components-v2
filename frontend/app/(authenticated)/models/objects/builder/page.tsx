"use client";

import { useState } from "react";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { Icon } from "@/components/ui/icon";

const fieldTypes = ["string", "integer", "bigint", "boolean", "timestamp", "uuid", "jsonb", "float", "text", "date"];

interface FieldDef {
  name: string;
  type: string;
  nullable: boolean;
  description: string;
}

export default function ObjectBuilderPage() {
  const [objectName, setObjectName] = useState("");
  const [namespace, setNamespace] = useState("public");
  const [fields, setFields] = useState<FieldDef[]>([
    { name: "id", type: "uuid", nullable: false, description: "Primary key" },
    { name: "created_at", type: "timestamp", nullable: false, description: "Creation timestamp" },
  ]);

  const addField = () => {
    setFields((prev) => [...prev, { name: "", type: "string", nullable: true, description: "" }]);
  };

  const updateField = (index: number, updates: Partial<FieldDef>) => {
    setFields((prev) => prev.map((f, i) => (i === index ? { ...f, ...updates } : f)));
  };

  const removeField = (index: number) => {
    setFields((prev) => prev.filter((_, i) => i !== index));
  };

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">
        Object Builder
      </h1>

      <div className="max-w-4xl space-y-6">
        {/* Object metadata */}
        <div className="bg-surface-container-lowest shadow-brutalist p-6 space-y-4">
          <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface">
            Object Definition
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">
                Object Name
              </label>
              <input
                type="text"
                value={objectName}
                onChange={(e) => setObjectName(e.target.value)}
                placeholder="e.g. users"
                className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none transition-colors"
              />
            </div>
            <div>
              <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">
                Namespace
              </label>
              <select
                value={namespace}
                onChange={(e) => setNamespace(e.target.value)}
                className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none transition-colors"
              >
                {["public", "analytics", "staging", "raw"].map((ns) => (
                  <option key={ns} value={ns}>{ns}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Field definitions */}
        <div className="bg-surface-container-lowest shadow-brutalist p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface">
              Fields
            </h2>
            <button
              type="button"
              onClick={addField}
              className="flex items-center gap-1.5 bg-primary text-on-primary px-3 py-1.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
            >
              <Icon name="add" size={16} />
              Add Field
            </button>
          </div>

          <div className="space-y-3">
            {fields.map((field, i) => (
              <div key={i} className="flex items-start gap-3 p-3 bg-surface-container-low border border-outline-variant/50">
                <div className="flex-1 grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <input
                    type="text"
                    value={field.name}
                    onChange={(e) => updateField(i, { name: e.target.value })}
                    placeholder="Field name"
                    className="bg-transparent border-b border-outline px-2 py-1 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
                  />
                  <select
                    value={field.type}
                    onChange={(e) => updateField(i, { type: e.target.value })}
                    className="bg-transparent border-b border-outline px-2 py-1 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
                  >
                    {fieldTypes.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                  <label className="flex items-center gap-2 font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                    <input
                      type="checkbox"
                      checked={field.nullable}
                      onChange={(e) => updateField(i, { nullable: e.target.checked })}
                    />
                    Nullable
                  </label>
                  <input
                    type="text"
                    value={field.description}
                    onChange={(e) => updateField(i, { description: e.target.value })}
                    placeholder="Description"
                    className="bg-transparent border-b border-outline px-2 py-1 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => removeField(i)}
                  className="p-1 text-on-surface-variant hover:text-error transition-colors"
                  aria-label="Remove field"
                >
                  <Icon name="close" size={18} />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Save button */}
        <div className="flex justify-end">
          <button
            type="button"
            className="bg-primary text-on-primary px-6 py-2.5 font-label text-[length:var(--text-label-md)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
          >
            Save Object
          </button>
        </div>
      </div>
    </div>
  );
}
