"use client";

import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";

export function ColumnMapper() {
  const {
    columnMapperOpen, setColumnMapperOpen,
    columnMappings, toggleColumnMapping,
    loadType, setLoadType,
  } = useWorkspaceStore();

  if (!columnMapperOpen) return null;

  const mappedCount = columnMappings.filter((m) => m.mapped).length;
  const unmappedCount = columnMappings.length - mappedCount;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-surface/80 backdrop-blur-sm" onClick={() => setColumnMapperOpen(false)} />

      {/* Modal */}
      <div className="relative bg-surface-container-lowest border border-outline-variant shadow-brutalist w-full max-w-2xl max-h-[80vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-outline-variant">
          <div className="flex items-center gap-2">
            <Icon name="swap_horiz" size={20} className="text-primary" />
            <h2 className="font-headline text-[length:var(--text-title-md)] text-on-surface">Column Mapping</h2>
          </div>
          <button type="button" onClick={() => setColumnMapperOpen(false)} className="p-1 hover:bg-surface-container-high transition-colors" aria-label="Close">
            <Icon name="close" size={18} />
          </button>
        </div>

        {/* Stats bar */}
        <div className="flex items-center justify-between px-4 py-2 bg-surface-container-low border-b border-outline-variant">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-tertiary">
              <Icon name="check_circle" size={14} />
              {mappedCount} Mapped
            </span>
            <span className="flex items-center gap-1 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
              <Icon name="help" size={14} />
              {unmappedCount} Unmapped
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Load Type:</span>
            <select
              value={loadType}
              onChange={(e) => setLoadType(e.target.value as typeof loadType)}
              className="bg-surface-container-lowest border border-outline-variant px-2 py-1 text-sm text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="append">Append</option>
              <option value="overwrite">Overwrite</option>
              <option value="incremental">Incremental</option>
            </select>
          </div>
        </div>

        {/* Mapping table */}
        <div className="flex-1 overflow-y-auto">
          {/* Header row */}
          <div className="grid grid-cols-[1fr_40px_1fr_60px] gap-2 px-4 py-2 bg-surface-container-high border-b border-outline-variant sticky top-0">
            <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Source Column</span>
            <span />
            <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">Destination Column</span>
            <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant text-center">Status</span>
          </div>

          {/* Mapping rows */}
          {columnMappings.map((mapping) => (
            <div
              key={mapping.sourceColumn}
              className={`grid grid-cols-[1fr_40px_1fr_60px] gap-2 px-4 py-2.5 border-b border-outline-variant/50 items-center transition-colors ${
                mapping.mapped ? "bg-surface-container-lowest" : "bg-surface-container-low/50"
              }`}
            >
              {/* Source */}
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-sm text-on-surface truncate">{mapping.sourceColumn}</span>
                <span className="font-mono text-[length:var(--text-label-sm)] text-on-surface-variant shrink-0">{mapping.sourceType}</span>
              </div>

              {/* Arrow */}
              <div className="flex justify-center">
                <Icon
                  name={mapping.mapped ? "arrow_forward" : "remove"}
                  size={16}
                  className={mapping.mapped ? "text-primary" : "text-on-surface-variant"}
                />
              </div>

              {/* Destination */}
              <div className="flex items-center gap-2 min-w-0">
                {mapping.mapped ? (
                  <>
                    <span className="text-sm text-on-surface truncate">{mapping.destinationColumn}</span>
                    <span className="font-mono text-[length:var(--text-label-sm)] text-on-surface-variant shrink-0">{mapping.destinationType}</span>
                  </>
                ) : (
                  <span className="text-sm text-on-surface-variant italic">Not mapped</span>
                )}
              </div>

              {/* Toggle */}
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => toggleColumnMapping(mapping.sourceColumn)}
                  className={`w-8 h-5 relative transition-colors ${mapping.mapped ? "bg-primary" : "bg-surface-container-highest border border-outline-variant"}`}
                  aria-label={`Toggle mapping for ${mapping.sourceColumn}`}
                  role="switch"
                  aria-checked={mapping.mapped}
                >
                  <span className={`absolute top-0.5 w-4 h-4 bg-on-primary transition-all ${mapping.mapped ? "left-3.5" : "left-0.5"}`} />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-4 py-3 border-t border-outline-variant">
          <button
            type="button"
            onClick={() => setColumnMapperOpen(false)}
            className="px-4 py-2 border border-outline-variant font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-on-surface transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => setColumnMapperOpen(false)}
            className="px-4 py-2 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
          >
            Apply Mapping
          </button>
        </div>
      </div>
    </div>
  );
}
