"use client";

import { useEffect, useState, useMemo } from "react";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { usePipelineProjectsStore } from "@/stores/pipeline-projects-store";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Icon } from "@/components/ui/icon";
import type { PipelineListItem, CreatePipelineFormData } from "@/lib/pipeline-workspace/types";
import type { ColumnDef } from "@tanstack/react-table";

// ── Status mapping ──────────────────────────────────────────────────────────

const STATUS_MAP: Record<PipelineListItem["status"], StatusType> = {
  ACTIVE: "healthy",
  DRAFT: "pending",
  DEPRECATED: "stopped",
};

// ── Constants ───────────────────────────────────────────────────────────────

const ENVIRONMENT_OPTIONS = ["DEV", "STAGING", "PROD"] as const;

const PAGE_SIZE = 5;

// ── Column definitions ──────────────────────────────────────────────────────

const columns: ColumnDef<PipelineListItem, unknown>[] = [
  { accessorKey: "name", header: "Pipeline Name" },
  { accessorKey: "project", header: "Project" },
  { accessorKey: "type", header: "Type" },
  { accessorKey: "version", header: "Version" },
  { accessorKey: "environment", header: "Environment" },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => {
      const status = row.original.status;
      return <StatusBadge status={STATUS_MAP[status]} label={status} />;
    },
  },
  { accessorKey: "lastUpdated", header: "Last Updated" },
];

// ── CreatePipelineForm ──────────────────────────────────────────────────────

const INITIAL_FORM: CreatePipelineFormData = {
  name: "",
  pipelineType: "orchestration",
  environment: "DEV",
  pipelineProjectId: undefined,
};

function CreatePipelineForm() {
  const [form, setForm] = useState<CreatePipelineFormData>(INITIAL_FORM);
  const [creating, setCreating] = useState(false);
  const projects = usePipelineProjectsStore((s) => s.data);
  const fetchProjects = usePipelineProjectsStore((s) => s.fetchProjects);

  // Fetch projects on mount
  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  // Set default project when projects load
  useEffect(() => {
    if (projects.length > 0 && !form.pipelineProjectId) {
      setForm((f) => ({ ...f, pipelineProjectId: projects[0].id }));
    }
  }, [projects, form.pipelineProjectId]);

  const handleCreate = async () => {
    if (!form.name.trim()) return;
    setCreating(true);
    await usePipelineBuilderStore.getState().createPipeline(form);
    setCreating(false);
    setForm({ ...INITIAL_FORM, pipelineProjectId: projects[0]?.id });
  };

  const inputClass =
    "w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none";
  const labelClass =
    "block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1";

  return (
    <div className="bg-surface-container-lowest shadow-brutalist p-6 space-y-4">
      <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface">
        Create Pipeline
      </h2>

      <div className="flex flex-wrap items-end gap-4">
        {/* Project */}
        <div className="flex-1 min-w-[180px]">
          <label className={labelClass}>Project</label>
          <select
            value={form.pipelineProjectId ?? ""}
            onChange={(e) => setForm((f) => ({ ...f, pipelineProjectId: e.target.value || undefined }))}
            className={inputClass}
          >
            <option value="">No project</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        {/* Pipeline Name */}
        <div className="flex-1 min-w-[180px]">
          <label className={labelClass}>Pipeline Name</label>
          <input
            type="text"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            placeholder="e.g. Customer ETL Pipeline"
            className={inputClass}
          />
        </div>

        {/* Pipeline Type */}
        <div className="flex-1 min-w-[140px]">
          <label className={labelClass}>Type</label>
          <select
            value={form.pipelineType ?? "orchestration"}
            onChange={(e) =>
              setForm((f) => ({ ...f, pipelineType: e.target.value as "orchestration" | "transformation" }))
            }
            className={inputClass}
          >
            <option value="orchestration">Orchestration</option>
            <option value="transformation">Transformation</option>
          </select>
        </div>

        {/* Environment */}
        <div className="flex-1 min-w-[120px]">
          <label className={labelClass}>Environment</label>
          <select
            value={form.environment ?? "DEV"}
            onChange={(e) =>
              setForm((f) => ({
                ...f,
                environment: e.target.value as CreatePipelineFormData["environment"],
              }))
            }
            className={inputClass}
          >
            {ENVIRONMENT_OPTIONS.map((env) => (
              <option key={env} value={env}>
                {env}
              </option>
            ))}
          </select>
        </div>

        {/* Submit */}
        <button
          type="button"
          onClick={handleCreate}
          disabled={!form.name.trim() || creating}
          className="bg-primary text-on-primary px-6 py-2.5 font-label text-[length:var(--text-label-md)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform disabled:opacity-50 disabled:pointer-events-none"
        >
          {creating ? "Creating…" : "Create Pipeline"}
        </button>
      </div>
    </div>
  );
}

// ── PipelineListTable ───────────────────────────────────────────────────────

function PipelineListTable() {
  const pipelines = usePipelineBuilderStore((s) => s.pipelines);
  const openPipeline = usePipelineBuilderStore((s) => s.openPipeline);
  const deletePipeline = usePipelineBuilderStore((s) => s.deletePipeline);
  const [deleteTarget, setDeleteTarget] = useState<PipelineListItem | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZE);

  // Filter pipelines by search query
  const filtered = useMemo(() => {
    if (!search.trim()) return pipelines;
    const q = search.toLowerCase();
    return pipelines.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.project ?? "").toLowerCase().includes(q) ||
        (p.type ?? "").toLowerCase().includes(q) ||
        p.environment.toLowerCase().includes(q) ||
        p.status.toLowerCase().includes(q),
    );
  }, [pipelines, search]);

  // Paginate
  const totalCount = filtered.length;
  const paged = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  // Reset to page 1 when search changes
  useEffect(() => {
    setPage(1);
  }, [search]);

  return (
    <>
      {/* Header row: title + search */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="border-l-4 border-primary pl-3 py-2 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface">
          Pipelines
        </h2>
        <div className="relative">
          <Icon
            name="search"
            size={16}
            className="absolute left-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none"
          />
          <input
            type="text"
            placeholder="Search pipelines…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8 pr-3 py-1.5 w-64 bg-surface-container-low border border-outline-variant font-body text-[length:var(--text-body-sm)] text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none transition-colors"
          />
        </div>
      </div>

      <DataTable<PipelineListItem>
        columns={columns}
        data={paged}
        totalCount={totalCount}
        page={page}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(size) => { setPageSize(size); setPage(1); }}
        emptyMessage="No pipelines found"
        emptyIcon="route"
        onRowClick={(row) => openPipeline(row.id)}
        renderRowActions={(row) => (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); setDeleteTarget(row); }}
            className="p-1.5 text-on-surface-variant hover:text-error hover:bg-error/10 transition-colors"
            aria-label={`Delete ${row.name}`}
          >
            <Icon name="delete" size={16} />
          </button>
        )}
      />

      {/* Clickable row overlay — we handle row clicks via a wrapper */}
      <style>{`
        /* Make pipeline table rows clickable */
        .pipeline-list-table tbody tr { cursor: pointer; }
      `}</style>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete Pipeline"
        description={`Are you sure you want to delete "${deleteTarget?.name ?? ""}"? This action cannot be undone.`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        variant="danger"
        onConfirm={() => {
          if (deleteTarget) deletePipeline(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}

// ── BuilderLandingPage ──────────────────────────────────────────────────────

export function BuilderLandingPage() {
  const loadPipelines = usePipelineBuilderStore((s) => s.loadPipelines);

  useEffect(() => {
    loadPipelines();
  }, [loadPipelines]);

  return (
    <div className="flex flex-col gap-8 p-6">
      <CreatePipelineForm />
      <PipelineListTable />
    </div>
  );
}
