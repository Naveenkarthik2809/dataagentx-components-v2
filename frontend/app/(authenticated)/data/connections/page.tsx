"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { Pagination } from "@/components/ui/pagination";
import { SourcesSearchFilterBar } from "@/components/data/sources-search-filter-bar";
import { DataPreviewDrawer } from "@/components/data/data-preview-drawer";
import { ConnectionWizardPanel } from "@/components/data/connection-wizard/connection-wizard-panel";
import { useDataSourcesStore } from "@/stores/data-sources-store";
import { useConnectionWizardStore } from "@/stores/connection-wizard-store";
import type { Source } from "@/lib/mock/generators";

export default function ConnectionsPage() {
  const searchParams = useSearchParams();
  const data = useDataSourcesStore((s) => s.data);
  const searchQuery = useDataSourcesStore((s) => s.searchQuery);
  const filters = useDataSourcesStore((s) => s.filters);
  const sortBy = useDataSourcesStore((s) => s.sortBy);
  const page = useDataSourcesStore((s) => s.page);
  const pageSize = useDataSourcesStore((s) => s.pageSize);
  const setPage = useDataSourcesStore((s) => s.setPage);
  const setPageSize = useDataSourcesStore((s) => s.setPageSize);
  const fetchSources = useDataSourcesStore((s) => s.fetch);

  const isOpen = useConnectionWizardStore((s) => s.isOpen);
  const editMode = useConnectionWizardStore((s) => s.editMode);
  const editingConnectionId = useConnectionWizardStore((s) => s.editingConnectionId);
  const openWizard = useConnectionWizardStore((s) => s.openWizard);
  const openWizardForEdit = useConnectionWizardStore((s) => s.openWizardForEdit);
  const closeWizard = useConnectionWizardStore((s) => s.closeWizard);

  // Fetch data sources from backend on mount
  useEffect(() => {
    fetchSources();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-open wizard when ?open={id} query param is present (e.g. from Project Navigator)
  useEffect(() => {
    const openId = searchParams.get("open");
    if (openId && data.length > 0 && !isOpen) {
      openWizardForEdit(openId);
    }
  }, [searchParams, data, isOpen, openWizardForEdit]);

  // Sync URL with wizard state — new → /new, edit → /{id}, closed → base
  useEffect(() => {
    if (isOpen && editMode && editingConnectionId) {
      window.history.pushState(null, "", `/data/connections/${editingConnectionId}`);
    } else if (isOpen) {
      window.history.pushState(null, "", "/data/connections/new");
    } else {
      window.history.replaceState(null, "", "/data/connections");
    }
  }, [isOpen, editMode, editingConnectionId]);

  const handleOpenWizard = () => openWizard();

  const handleOpenForEdit = (id: string) => openWizardForEdit(id);

  const handleCloseWizard = () => closeWizard();

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewSource, setPreviewSource] = useState<Source | null>(null);

  const openPreview = useCallback((source: Source) => {
    setPreviewSource(source);
    setPreviewOpen(true);
  }, []);

  const closePreview = useCallback(() => {
    setPreviewOpen(false);
  }, []);

  const filteredSorted = useMemo(() => {
    let result = [...data];

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter((s) => s.name.toLowerCase().includes(q));
    }
    if (filters.status && filters.status !== "all") {
      result = result.filter((s) => s.status === filters.status);
    }
    if (filters.connectorType && filters.connectorType !== "all") {
      result = result.filter((s) => s.connectorType === filters.connectorType);
    }
    result.sort((a, b) => {
      switch (sortBy) {
        case "nameAsc":
          return a.name.localeCompare(b.name);
        case "nameDesc":
          return b.name.localeCompare(a.name);
        case "mostRecords":
          return b.recordCount - a.recordCount;
        case "newest":
        default:
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
    });

    return result;
  }, [data, searchQuery, filters, sortBy]);

  const paginatedData = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredSorted.slice(start, start + pageSize);
  }, [filteredSorted, page, pageSize]);

  const handlePageChange = useCallback((p: number) => setPage(p), [setPage]);
  const handlePageSizeChange = useCallback(
    (size: number) => setPageSize(size),
    [setPageSize],
  );

  return (
    <div className="p-[var(--content-padding)] min-h-[calc(100vh-var(--topbar-height))] flex flex-col">
      {/* Toolbar: Search + Filters + New Connection — single row */}
      <div className="flex items-center justify-between gap-4 mb-6 flex-wrap">
        <SourcesSearchFilterBar />
        <button
          type="button"
          onClick={handleOpenWizard}
          className="flex items-center gap-2 bg-primary text-on-primary px-4 py-2 font-label text-sm font-medium rounded-lg shadow-sm hover:opacity-90 transition-all shrink-0"
        >
          <Icon name="add" size={18} />
          New Connection
        </button>
      </div>

      {filteredSorted.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center flex-1">
          <div className="w-12 h-12 rounded-xl bg-surface-container-low flex items-center justify-center mb-4">
            <Icon name="cable" size={24} className="text-on-surface-variant/50" />
          </div>
          <h3 className="text-sm font-medium text-on-surface mb-1">No connections found</h3>
          <p className="text-xs text-on-surface-variant max-w-xs">
            No connections match the current criteria.
          </p>
        </div>
      ) : (
        <div className="flex flex-col flex-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5 4xl:grid-cols-6 gap-4 mb-4">
            {paginatedData.map((source) => (
              <div
                key={source.id}
                className={`bg-surface-container-lowest p-4 flex flex-col gap-2 rounded-xl transition-all ${
                  source.status === "failed"
                    ? "border border-error-container shadow-[var(--shadow-error)]"
                    : "border border-outline-variant/15 shadow-card hover:shadow-card-hover"
                }`}
              >
                {/* Name + status + edit on the same row */}
                <div className="flex items-center justify-between gap-2">
                  <span className="font-headline text-[length:var(--text-title-md)] text-on-surface leading-snug truncate">
                    {source.name}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <StatusBadge status={source.status === "paused" ? "stopped" : source.status as StatusType} />
                    <button
                      type="button"
                      onClick={() => handleOpenForEdit(source.id)}
                      className="p-1 rounded-md text-on-surface-variant hover:text-primary hover:bg-primary/5 transition-colors"
                      aria-label={`Open ${source.name}`}
                    >
                      <Icon name="open_in_new" size={14} />
                    </button>
                  </div>
                </div>

                {/* Connector type */}
                <span className="font-label text-sm text-on-surface-variant">
                  {source.type ?? source.connectorType ?? "—"}
                </span>

                {/* Schema count */}
                <div className="flex items-center justify-between text-on-surface-variant border-t border-outline-variant/15 pt-2 mt-auto">
                  <span className="font-label text-sm">
                    <Icon name="schema" size={12} className="inline mr-1" />
                    {(() => {
                      const objs = source.objects ?? [];
                      const schemas = new Set(objs.map((o) => o.schema_name).filter(Boolean));
                      return schemas.size > 0 ? schemas.size : objs.length;
                    })()} schemas
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-auto pt-4">
            <Pagination
              page={page}
              pageSize={pageSize}
              totalCount={filteredSorted.length}
              onPageChange={handlePageChange}
              onPageSizeChange={handlePageSizeChange}
            />
          </div>
        </div>
      )}

      <DataPreviewDrawer
        open={previewOpen}
        onClose={closePreview}
        title={previewSource?.name ?? ""}
        filterKey={previewSource?.connectorType ?? ""}
      />

      <ConnectionWizardPanel open={isOpen} onClose={handleCloseWizard} />
    </div>
  );
}
