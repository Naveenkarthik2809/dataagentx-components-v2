"use client";

import { useState } from "react";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { Icon } from "@/components/ui/icon";
import { schemas } from "@/lib/mock/generators";

export default function SchemaPage() {
  const [selectedSchema, setSelectedSchema] = useState(schemas[0]);
  const [selectedVersion, setSelectedVersion] = useState(selectedSchema.versions.length - 1);

  const handleSchemaSelect = (id: string) => {
    const s = schemas.find((n) => n.id === id) ?? schemas[0];
    setSelectedSchema(s);
    setSelectedVersion(s.versions.length - 1);
  };

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">
        Schema Versioning
      </h1>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        {/* Schema tree */}
        <div className="lg:col-span-1 bg-surface-container-lowest shadow-brutalist p-4 max-h-[600px] overflow-y-auto">
          <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-3">
            Schemas
          </h2>
          <div className="space-y-0.5">
            {schemas.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => handleSchemaSelect(s.id)}
                className={`w-full text-left px-3 py-2 flex items-center gap-2 transition-colors ${
                  selectedSchema.id === s.id
                    ? "bg-surface-dim text-primary border-l-2 border-primary"
                    : "text-on-surface hover:bg-surface-container-low"
                }`}
              >
                <Icon name="schema" size={16} />
                <div className="flex flex-col">
                  <span className="font-body text-[length:var(--text-body-md)]">{s.name}</span>
                  <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">{s.namespace} · v{s.currentVersion}</span>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Field details panel */}
        <div className="lg:col-span-2 bg-surface-container-lowest shadow-brutalist p-4 max-h-[600px] overflow-y-auto">
          <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-3">
            {selectedSchema.name} — Fields
          </h2>
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-outline-variant">
                <th scope="col" className="px-3 py-2 text-left font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Name</th>
                <th scope="col" className="px-3 py-2 text-left font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Type</th>
                <th scope="col" className="px-3 py-2 text-left font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Nullable</th>
                <th scope="col" className="px-3 py-2 text-left font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Description</th>
              </tr>
            </thead>
            <tbody>
              {selectedSchema.fields.map((f) => (
                <tr key={f.name} className="border-b border-outline-variant/50 hover:bg-surface-container-low transition-colors">
                  <td className="px-3 py-2 font-mono text-[length:var(--text-body-md)] text-on-surface">{f.name}</td>
                  <td className="px-3 py-2">
                    <span className="px-1.5 py-0.5 bg-surface-container-high font-label text-[length:var(--text-label-sm)] text-on-surface-variant">{f.type}</span>
                  </td>
                  <td className="px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface-variant">{f.nullable ? "Yes" : "No"}</td>
                  <td className="px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface-variant">{f.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Version history + diff */}
        <div className="lg:col-span-1 bg-surface-container-lowest shadow-brutalist p-4 max-h-[600px] overflow-y-auto">
          <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-3">
            Versions
          </h2>
          <div className="space-y-2">
            {selectedSchema.versions.map((v, i) => (
              <button
                key={v.version}
                type="button"
                onClick={() => setSelectedVersion(i)}
                className={`w-full text-left p-3 transition-colors ${
                  selectedVersion === i
                    ? "bg-surface-dim border-l-2 border-primary"
                    : "hover:bg-surface-container-low border-l-2 border-transparent"
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">v{v.version}</span>
                  <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">{v.fieldCount} fields</span>
                </div>
                <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">{v.changeDescription}</p>
                <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                  {new Date(v.createdAt).toLocaleDateString()}
                </span>
              </button>
            ))}
          </div>

          {/* Diff view */}
          {selectedSchema.versions.length > 1 && selectedVersion > 0 && (
            <div className="mt-4 p-3 bg-surface-container-low border border-outline-variant">
              <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-2 block">
                Diff: v{selectedSchema.versions[selectedVersion - 1].version} → v{selectedSchema.versions[selectedVersion].version}
              </span>
              <div className="font-mono text-[length:var(--text-body-sm)] space-y-1">
                <div className="text-tertiary">+ {selectedSchema.versions[selectedVersion].changeDescription}</div>
                <div className="text-on-surface-variant">
                  Fields: {selectedSchema.versions[selectedVersion - 1].fieldCount} → {selectedSchema.versions[selectedVersion].fieldCount}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
