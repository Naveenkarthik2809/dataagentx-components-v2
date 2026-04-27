"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { type ColumnDef } from "@tanstack/react-table";
import { Icon } from "@/components/ui/icon";
import { DataTable } from "@/components/ui/data-table";
import { useDataObjectsStore } from "@/stores/data-objects-store";
import type { DataObject } from "@/lib/mock/generators";

const typeColors: Record<string, string> = {
  table: "text-primary",
  view: "text-tertiary",
  materialized_view: "text-secondary",
  stream: "text-on-surface-variant",
};

interface DataPreviewDrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  filterKey: string;
}

const MIN_HEIGHT = 200;
const DEFAULT_HEIGHT = 420;
const MAX_HEIGHT_RATIO = 0.85;

export function DataPreviewDrawer({ open, onClose, title, filterKey }: DataPreviewDrawerProps) {
  const data = useDataObjectsStore((s) => s.data);
  const [height, setHeight] = useState(DEFAULT_HEIGHT);
  const [dragging, setDragging] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);
  const startY = useRef(0);
  const startH = useRef(0);
  const [mounted, setMounted] = useState(false);

  // Portal needs to wait for client mount
  useEffect(() => { setMounted(true); }, []);

  // Filter data objects by the filterKey (matches against source field)
  const filteredData = useMemo(() => {
    if (!filterKey) return [];
    const key = filterKey.toLowerCase();
    return data.filter((d) => d.source.toLowerCase().includes(key));
  }, [data, filterKey]);

  const previewData = filteredData.length > 0 ? filteredData : data.slice(0, 10);

  const [page, setPage] = useState(1);
  const pageSize = 5;

  const paginatedData = useMemo(() => {
    const start = (page - 1) * pageSize;
    return previewData.slice(start, start + pageSize);
  }, [previewData, page]);

  useEffect(() => { setPage(1); }, [filterKey]);

  const columns: ColumnDef<DataObject, unknown>[] = useMemo(
    () => [
      { accessorKey: "name", header: "Name" },
      {
        accessorKey: "type",
        header: "Type",
        cell: ({ getValue }) => {
          const t = getValue() as string;
          return (
            <span className={`font-label text-[length:var(--text-label-md)] uppercase tracking-widest ${typeColors[t] ?? ""}`}>
              {t.replace(/_/g, " ")}
            </span>
          );
        },
      },
      { accessorKey: "source", header: "Source" },
      { accessorKey: "fieldCount", header: "Fields" },
      {
        accessorKey: "rowCount",
        header: "Rows",
        cell: ({ getValue }) => (getValue() as number).toLocaleString(),
      },
      {
        accessorKey: "lastUpdatedAt",
        header: "Last Updated",
        cell: ({ getValue }) => new Date(getValue() as string).toLocaleDateString(),
      },
    ],
    [],
  );

  // Drag to resize
  const onDragStart = useCallback(
    (e: React.MouseEvent | React.TouchEvent) => {
      e.preventDefault();
      setDragging(true);
      const clientY = "touches" in e ? e.touches[0].clientY : e.clientY;
      startY.current = clientY;
      startH.current = height;
    },
    [height],
  );

  useEffect(() => {
    if (!dragging) return;
    const maxH = window.innerHeight * MAX_HEIGHT_RATIO;
    const onMove = (e: MouseEvent | TouchEvent) => {
      const clientY = "touches" in e ? e.touches[0].clientY : e.clientY;
      const delta = startY.current - clientY;
      setHeight(Math.min(Math.max(startH.current + delta, MIN_HEIGHT), maxH));
    };
    const onEnd = () => setDragging(false);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onEnd);
    window.addEventListener("touchmove", onMove);
    window.addEventListener("touchend", onEnd);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onEnd);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
    };
  }, [dragging]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, onClose]);

  if (!mounted) return null;

  const drawer = (
    <>
      {/* Backdrop */}
      {open && (
        <div
          className="fixed inset-0 bg-scrim/40 z-[100] transition-opacity"
          onClick={onClose}
          aria-hidden
        />
      )}

      {/* Drawer */}
      <div
        ref={drawerRef}
        role="dialog"
        aria-label="Data Preview"
        className={`fixed bottom-0 left-0 right-0 z-[101] bg-surface-container-lowest border-t-2 border-outline-variant shadow-[0_-4px_24px_rgba(0,0,0,0.15)] transition-transform duration-300 ease-out ${
          open ? "translate-y-0" : "translate-y-full pointer-events-none"
        }`}
        style={{ height }}
      >
        {/* Drag handle — horizontal bar with grip lines */}
        <div
          className="flex items-center justify-center py-2.5 cursor-row-resize select-none touch-none group"
          onMouseDown={onDragStart}
          onTouchStart={onDragStart}
          role="separator"
          aria-orientation="horizontal"
          aria-label="Resize drawer"
          tabIndex={0}
        >
          <div className="flex flex-col items-center gap-[3px]">
            <div className="w-8 h-[2px] rounded-full bg-outline-variant group-hover:bg-on-surface-variant transition-colors" />
            <div className="w-8 h-[2px] rounded-full bg-outline-variant group-hover:bg-on-surface-variant transition-colors" />
          </div>
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-6 pb-3">
          <div className="flex items-center gap-3">
            <Icon name="table_chart" size={22} className="text-primary" />
            <h2 className="font-headline text-[length:var(--text-headline-md)] text-on-surface">
              Data Preview
              {title && (
                <span className="ml-2 font-label text-[length:var(--text-label-md)] text-on-surface-variant">
                  — {title}
                </span>
              )}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-on-surface-variant hover:text-on-surface transition-colors"
            aria-label="Close preview"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        {/* Content */}
        <div className="px-6 overflow-auto" style={{ height: height - 90 }}>
          {previewData.length === 0 ? (
            <div className="text-center py-12 text-on-surface-variant font-body text-[length:var(--text-body-md)]">
              No data objects available for preview.
            </div>
          ) : (
            <DataTable<DataObject>
              title="Data Objects"
              columns={columns}
              data={paginatedData}
              totalCount={previewData.length}
              page={page}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={() => {}}
              emptyMessage="No data objects found"
              emptyIcon="table_chart"
            />
          )}
        </div>
      </div>
    </>
  );

  return createPortal(drawer, document.body);
}
