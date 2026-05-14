"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { useSemanticModelStore } from "@/stores/semantic-model-store";

const statusColorMap: Record<string, string> = {
  active: "bg-tertiary text-on-primary",
  draft: "bg-surface-container-high text-on-surface",
  deprecated: "bg-error text-on-primary",
};

export default function SemanticModelDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const data = useSemanticModelStore((s) => s.data);
  const selectedItem = useSemanticModelStore((s) => s.selectedItem);
  const setSelected = useSemanticModelStore((s) => s.setSelected);
  const remove = useSemanticModelStore((s) => s.remove);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const handleDelete = async () => {
    await remove(id);
    router.push("/models/semantic");
  };

  useEffect(() => {
    const model = data.find((m) => m.id === id) ?? null;
    setSelected(model);
  }, [id, data, setSelected]);

  if (!selectedItem) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4 p-[var(--content-padding)]">
        <p className="font-body text-[length:var(--text-body-lg)] text-on-surface-variant">Model not found</p>
        <Link href="/models/semantic" className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-primary hover:underline">
          ← Back to Semantic Models
        </Link>
      </div>
    );
  }

  const model = selectedItem;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const raw = model as unknown as Record<string, any>;
  const entityCount: number = raw.entity_count ?? model.entityCount ?? 0;
  const team: string = raw.team ?? model.team ?? "—";
  const lastActivity: string = raw.last_activity_at
    ? new Date(raw.last_activity_at as string).toLocaleDateString()
    : model.lastActivity ?? "—";

  return (
    <div className="p-[var(--content-padding)]">
      {/* Page Header */}
      <div className="mb-10 max-w-5xl">
        <div className="flex items-center gap-3 mb-4">
          <span className={`px-3 py-1 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest ${statusColorMap[model.status] ?? "bg-surface-container-high text-on-surface"}`}>
            {model.status}
          </span>
          <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant uppercase tracking-widest">
            {model.version}
          </span>
        </div>
        <h1 className="font-headline text-[length:var(--text-display-lg)] font-bold text-on-surface tracking-tight leading-none mb-6">
          {model.name}
        </h1>
        <p className="font-body text-lg text-on-surface-variant max-w-3xl leading-relaxed border-l-4 border-outline-variant/30 pl-6">
          {model.description}
        </p>
        <div className="mt-6 flex items-center gap-3">
          <button
            type="button"
            onClick={async () => {
              await useSemanticModelStore.getState().loadModelForEdit(model.id);
              router.push(`/models/semantic/tables?mode=edit&id=${model.id}`);
            }}
            className="flex items-center gap-2 bg-primary text-on-primary px-6 py-3 font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist"
          >
            <Icon name="edit" size={18} />
            Edit
          </button>
          {confirmDelete ? (
            <div className="flex items-center gap-2">
              <span className="font-label text-[length:var(--text-label-sm)] text-error uppercase tracking-widest">
                Delete?
              </span>
              <button
                type="button"
                onClick={handleDelete}
                className="flex items-center gap-2 bg-error text-on-primary px-5 py-3 font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="flex items-center gap-2 border border-outline-variant/30 px-5 py-3 font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:bg-surface-container-low"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="flex items-center gap-2 border border-error/40 text-error px-6 py-3 font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest hover:bg-error/5 transition-colors"
            >
              <Icon name="delete" size={18} />
              Delete
            </button>
          )}
        </div>
      </div>

      {/* Bento Grid: Metrics + Version History */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
        {/* Metric Cards */}
        <div className="xl:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-surface-container-lowest p-8 border border-outline-variant/15 hover:shadow-brutalist transition-shadow group">
            <div className="flex justify-between items-start mb-10">
              <h3 className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant group-hover:text-primary transition-colors">
                Entities
              </h3>
              <Icon name="schema" size={22} className="text-on-surface-variant/30" />
            </div>
            <span className="font-headline text-6xl font-bold tracking-tighter text-on-surface">
              {entityCount}
            </span>
          </div>

          <div className="bg-surface-container-lowest p-8 border border-outline-variant/15 hover:shadow-brutalist transition-shadow group">
            <div className="flex justify-between items-start mb-10">
              <h3 className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant group-hover:text-primary transition-colors">
                Team
              </h3>
              <Icon name="group" size={22} className="text-on-surface-variant/30" />
            </div>
            <span className="font-headline text-2xl font-bold tracking-tight text-on-surface">
              {team}
            </span>
          </div>

          <div className="bg-surface-container-lowest p-8 border border-outline-variant/15 hover:shadow-brutalist transition-shadow group">
            <div className="flex justify-between items-start mb-10">
              <h3 className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant group-hover:text-primary transition-colors">
                Status
              </h3>
              <Icon name="check_circle" size={22} className="text-on-surface-variant/30" />
            </div>
            <span className={`px-3 py-1.5 font-label text-[length:var(--text-label-sm)] font-bold uppercase tracking-widest ${statusColorMap[model.status] ?? ""}`}>
              {model.status}
            </span>
          </div>

          <div className="bg-surface-container-lowest p-8 border border-outline-variant/15 hover:shadow-brutalist transition-shadow group">
            <div className="flex justify-between items-start mb-10">
              <h3 className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant group-hover:text-primary transition-colors">
                Last Activity
              </h3>
              <Icon name="schedule" size={22} className="text-on-surface-variant/30" />
            </div>
            <span className="font-headline text-2xl font-bold tracking-tight text-on-surface">
              {lastActivity}
            </span>
          </div>
        </div>

        {/* Version History Panel */}
        <div className="xl:col-span-4 bg-surface-container-lowest border border-outline-variant/15 shadow-brutalist">
          <div className="p-6 border-b border-outline-variant/15 bg-surface-container-low flex justify-between items-center">
            <h2 className="font-headline font-bold text-lg text-on-surface tracking-tight">Version History</h2>
            <button type="button" className="text-primary font-label text-[length:var(--text-label-sm)] font-bold uppercase tracking-widest hover:text-primary/70 transition-colors">
              View All
            </button>
          </div>
          <div className="p-6 flex flex-col gap-6">
            {model.version ? (
              <div className="relative pl-6 border-l-2 border-primary">
                <div className="absolute w-3 h-3 -left-[7px] top-1 bg-primary" />
                <div className="flex justify-between items-start mb-1">
                  <span className="font-label text-sm font-bold text-on-surface">
                    v{model.version} (Current)
                  </span>
                  <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                    {lastActivity}
                  </span>
                </div>
                <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
                  {model.description || "Latest deployed version"}
                </p>
                {team && team !== "—" && (
                  <div className="mt-2 flex items-center gap-2">
                    <div className="w-5 h-5 bg-surface-container-highest flex items-center justify-center font-label text-[10px] font-bold">
                      {team.charAt(0).toUpperCase()}
                    </div>
                    <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                      {team}
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant text-center py-4">
                No version history yet
              </p>
            )}
          </div>
          <div className="p-4 border-t border-outline-variant/15">
            <button type="button" className="w-full bg-surface text-on-surface border border-outline-variant/30 py-3 px-4 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest hover:bg-surface-container-low transition-colors">
              Compare Versions
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
