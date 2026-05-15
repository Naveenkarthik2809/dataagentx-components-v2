"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { Icon } from "@/components/ui/icon";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useVersionStore, type VersionEntry } from "@/stores/version-store";
import { toast } from "sonner";

// ── Props ───────────────────────────────────────────────────────────────────

export interface VersionHistoryPanelProps {
  modelId: string;
  modelType: "semantic" | "domain";
  onRestoreComplete?: () => void;
}

// ── Component ───────────────────────────────────────────────────────────────

export function VersionHistoryPanel({
  modelId,
  modelType,
  onRestoreComplete,
}: VersionHistoryPanelProps) {
  const versions = useVersionStore((s) => s.versions);
  const loading = useVersionStore((s) => s.loading);
  const error = useVersionStore((s) => s.error);
  const fetchVersions = useVersionStore((s) => s.fetchVersions);
  const restoreVersion = useVersionStore((s) => s.restoreVersion);
  const setDefaultVersion = useVersionStore((s) => s.setDefaultVersion);

  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [restoreTarget, setRestoreTarget] = useState<VersionEntry | null>(null);

  useEffect(() => {
    fetchVersions(modelId, modelType);
  }, [modelId, modelType, fetchVersions]);

  // Show error toast when store error changes
  useEffect(() => {
    if (error) {
      toast.error(error);
    }
  }, [error]);

  const handleRestore = useCallback(async () => {
    if (!restoreTarget) return;
    try {
      await restoreVersion(restoreTarget.id);
      setRestoreTarget(null);
      toast.success("Version restored successfully");
      // Refresh versions list
      await fetchVersions(modelId, modelType);
      onRestoreComplete?.();
    } catch {
      toast.error("Failed to restore version");
      setRestoreTarget(null);
    }
  }, [restoreTarget, restoreVersion, fetchVersions, modelId, modelType, onRestoreComplete]);

  const handleSetDefault = useCallback(
    async (versionId: string) => {
      try {
        await setDefaultVersion(versionId);
        setMenuOpenId(null);
        toast.success("Default version updated");
      } catch {
        toast.error("Failed to set default version");
        setMenuOpenId(null);
      }
    },
    [setDefaultVersion],
  );

  // ── Loading State ─────────────────────────────────────────────────────────

  if (loading && versions.length === 0) {
    return (
      <div className="xl:col-span-4 bg-surface-container-lowest border border-outline-variant/15 shadow-brutalist">
        <div className="p-6 border-b border-outline-variant/15 bg-surface-container-low">
          <h2 className="font-headline font-bold text-lg text-on-surface tracking-tight">Version History</h2>
        </div>
        <div className="p-6 flex items-center justify-center">
          <div className="flex items-center gap-2 text-on-surface-variant">
            <Icon name="hourglass_empty" size={18} />
            <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest">Loading...</span>
          </div>
        </div>
      </div>
    );
  }

  // ── Error State ───────────────────────────────────────────────────────────

  if (error && versions.length === 0) {
    return (
      <div className="xl:col-span-4 bg-surface-container-lowest border border-outline-variant/15 shadow-brutalist">
        <div className="p-6 border-b border-outline-variant/15 bg-surface-container-low">
          <h2 className="font-headline font-bold text-lg text-on-surface tracking-tight">Version History</h2>
        </div>
        <div className="p-6 flex items-center justify-center">
          <span className="font-label text-[length:var(--text-label-sm)] text-error uppercase tracking-widest">
            Failed to load versions
          </span>
        </div>
      </div>
    );
  }

  // ── Main Render ───────────────────────────────────────────────────────────

  return (
    <>
      <div className="xl:col-span-4 bg-surface-container-lowest border border-outline-variant/15 shadow-brutalist">
        <div className="p-6 border-b border-outline-variant/15 bg-surface-container-low flex justify-between items-center">
          <h2 className="font-headline font-bold text-lg text-on-surface tracking-tight">Version History</h2>
          {versions.length > 3 && (
            <span className="text-primary font-label text-[length:var(--text-label-sm)] font-bold uppercase tracking-widest">
              {versions.length} versions
            </span>
          )}
        </div>

        <div className="p-6 flex flex-col gap-6">
          {versions.length === 0 ? (
            <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant text-center py-4">
              No version history yet
            </p>
          ) : (
            versions.slice(0, 5).map((entry, index) => (
              <div
                key={entry.id}
                className={`relative pl-6 border-l-2 ${
                  entry.is_default ? "border-primary" : "border-outline-variant/30"
                }`}
              >
                <div
                  className={`absolute w-3 h-3 -left-[7px] top-1 ${
                    entry.is_default ? "bg-primary" : "bg-outline-variant/50"
                  }`}
                />
                <div className="flex justify-between items-start mb-1">
                  <span className="font-label text-sm font-bold text-on-surface">
                    v{entry.version_number}
                    {entry.is_default && (
                      <span className="ml-2 px-2 py-0.5 bg-primary/10 text-primary text-[10px] font-bold uppercase tracking-widest">
                        Default
                      </span>
                    )}
                  </span>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setMenuOpenId(menuOpenId === entry.id ? null : entry.id)}
                      className="p-1 text-on-surface-variant hover:text-on-surface transition-colors"
                      aria-label={`Actions for version ${entry.version_number}`}
                    >
                      <Icon name="more_vert" size={16} />
                    </button>
                    {menuOpenId === entry.id && (
                      <div className="absolute right-0 top-full mt-1 z-20 bg-surface-container-lowest border border-outline-variant/30 shadow-brutalist min-w-[140px]">
                        {!entry.is_default && (
                          <button
                            type="button"
                            onClick={() => {
                              handleSetDefault(entry.id);
                            }}
                            className="w-full text-left px-4 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface hover:bg-surface-container-low transition-colors"
                          >
                            Set as Default
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setRestoreTarget(entry);
                            setMenuOpenId(null);
                          }}
                          className="w-full text-left px-4 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface hover:bg-surface-container-low transition-colors"
                        >
                          Restore
                        </button>
                      </div>
                    )}
                  </div>
                </div>
                {entry.description && (
                  <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
                    {entry.description}
                  </p>
                )}
                <div className="mt-2 flex items-center justify-between">
                  <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                    {new Date(entry.created_at).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </span>
                  {entry.created_by && (
                    <div className="flex items-center gap-1.5">
                      <div className="w-5 h-5 bg-surface-container-highest flex items-center justify-center font-label text-[10px] font-bold">
                        {entry.created_by.charAt(0).toUpperCase()}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Restore Confirmation Dialog */}
      <ConfirmDialog
        open={restoreTarget !== null}
        title="Restore Version"
        description={`Are you sure you want to restore to version ${restoreTarget?.version_number ?? ""}? This will overwrite the current model data with this version's snapshot.`}
        confirmLabel="Restore"
        cancelLabel="Cancel"
        variant="danger"
        onConfirm={handleRestore}
        onCancel={() => setRestoreTarget(null)}
      />
    </>
  );
}
