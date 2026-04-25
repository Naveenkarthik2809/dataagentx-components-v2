"use client";

import { useState, useCallback, useMemo } from "react";
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
  type RowSelectionState,
  type ColumnFiltersState,
} from "@tanstack/react-table";
import { Icon } from "@/components/ui/icon";
import { Pagination } from "@/components/ui/pagination";
import { LoadingSkeleton } from "@/components/ui/loading-skeleton";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface DataTableProps<T> {
  /** Section header text (rendered uppercase with left primary border) */
  title?: string;
  /** Column definitions for TanStack Table */
  columns: ColumnDef<T, unknown>[];
  /** Data rows */
  data: T[];
  /** Total record count (for server-side pagination) */
  totalCount?: number;
  /** Current page (1-indexed) */
  page?: number;
  /** Page size */
  pageSize?: number;
  /** Callback when page changes */
  onPageChange?: (page: number) => void;
  /** Callback when page size changes */
  onPageSizeChange?: (pageSize: number) => void;
  /** Whether data is loading */
  loading?: boolean;
  /** Enable row selection */
  enableRowSelection?: boolean;
  /** Callback when row selection changes */
  onRowSelectionChange?: (selection: RowSelectionState) => void;
  /** Row action renderer */
  renderRowActions?: (row: T) => React.ReactNode;
  /** Callback when a row is clicked */
  onRowClick?: (row: T) => void;
  /** Empty state message */
  emptyMessage?: string;
  /** Empty state icon */
  emptyIcon?: string;
  className?: string;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function DataTable<T>({
  title,
  columns,
  data,
  totalCount,
  page = 1,
  pageSize = 20,
  onPageChange,
  onPageSizeChange,
  loading = false,
  enableRowSelection = false,
  onRowSelectionChange,
  renderRowActions,
  onRowClick,
  emptyMessage = "No data found",
  emptyIcon = "inbox",
  className = "",
}: DataTableProps<T>) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});

  const handleColumnFiltersChange = useCallback(
    (updater: ColumnFiltersState | ((old: ColumnFiltersState) => ColumnFiltersState)) => {
      setColumnFilters(updater);
      // Reset to page 1 on filter change
      onPageChange?.(1);
    },
    [onPageChange],
  );

  const handleRowSelectionChange = useCallback(
    (updater: RowSelectionState | ((old: RowSelectionState) => RowSelectionState)) => {
      const next = typeof updater === "function" ? updater(rowSelection) : updater;
      setRowSelection(next);
      onRowSelectionChange?.(next);
    },
    [rowSelection, onRowSelectionChange],
  );

  // Build columns with optional selection + actions
  const allColumns = useMemo(() => {
    const cols: ColumnDef<T, unknown>[] = [];

    if (enableRowSelection) {
      cols.push({
        id: "_select",
        header: ({ table }) => (
          <input
            type="checkbox"
            checked={table.getIsAllPageRowsSelected()}
            onChange={table.getToggleAllPageRowsSelectedHandler()}
            aria-label="Select all rows"
          />
        ),
        cell: ({ row }) => (
          <input
            type="checkbox"
            checked={row.getIsSelected()}
            onChange={row.getToggleSelectedHandler()}
            aria-label="Select row"
          />
        ),
        size: 40,
      });
    }

    cols.push(...columns);

    if (renderRowActions) {
      cols.push({
        id: "_actions",
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => renderRowActions(row.original),
        size: 80,
      });
    }

    return cols;
  }, [columns, enableRowSelection, renderRowActions]);

  const table = useReactTable({
    data,
    columns: allColumns,
    state: { sorting, columnFilters, rowSelection },
    onSortingChange: setSorting,
    onColumnFiltersChange: handleColumnFiltersChange,
    onRowSelectionChange: handleRowSelectionChange,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    enableRowSelection,
    manualPagination: true,
    pageCount: totalCount ? Math.ceil(totalCount / pageSize) : -1,
  });

  const effectiveTotalCount = totalCount ?? data.length;

  return (
    <div className={`flex flex-col gap-0 ${className}`}>
      {/* Section header */}
      {title && (
        <h2 className="border-l-4 border-primary pl-3 py-2 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
          {title}
        </h2>
      )}

      {/* Table */}
      {loading ? (
        <LoadingSkeleton
          variant="table"
          rows={pageSize > 10 ? 10 : pageSize}
          columns={allColumns.length}
        />
      ) : data.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 py-16 text-on-surface-variant">
          <Icon name={emptyIcon} size={48} className="opacity-40" />
          <span className="font-label text-[length:var(--text-label-md)] uppercase tracking-widest">
            {emptyMessage}
          </span>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-outline-variant">
                {table.getHeaderGroups().map((headerGroup) =>
                  headerGroup.headers.map((header) => (
                    <th
                      key={header.id}
                      scope="col"
                      className="px-3 py-2.5 text-left font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant"
                      style={header.getSize() !== 150 ? { width: header.getSize() } : undefined}
                    >
                      {header.isPlaceholder ? null : (
                        <button
                          type="button"
                          className={`inline-flex items-center gap-1 ${
                            header.column.getCanSort() ? "cursor-pointer select-none" : ""
                          }`}
                          onClick={header.column.getToggleSortingHandler()}
                          disabled={!header.column.getCanSort()}
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          {header.column.getIsSorted() === "asc" && (
                            <Icon name="arrow_upward" size={14} />
                          )}
                          {header.column.getIsSorted() === "desc" && (
                            <Icon name="arrow_downward" size={14} />
                          )}
                        </button>
                      )}
                    </th>
                  )),
                )}
              </tr>
            </thead>
            <tbody>
              {table.getRowModel().rows.map((row) => (
                <tr
                  key={row.id}
                  onClick={() => onRowClick?.(row.original)}
                  className={`border-b border-outline-variant/50 bg-surface-container-lowest transition-colors hover:bg-surface-container-low${onRowClick ? " cursor-pointer" : ""}`}
                >
                  {row.getVisibleCells().map((cell) => (
                    <td
                      key={cell.id}
                      className="px-3 py-2.5 font-body text-[length:var(--text-body-md)] text-on-surface"
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {onPageChange && onPageSizeChange && (
        <Pagination
          page={page}
          pageSize={pageSize}
          totalCount={effectiveTotalCount}
          onPageChange={onPageChange}
          onPageSizeChange={onPageSizeChange}
        />
      )}
    </div>
  );
}
