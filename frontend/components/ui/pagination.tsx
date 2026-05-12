"use client";

import { useCallback, useEffect } from "react";
import { z } from "zod";
import { Icon } from "@/components/ui/icon";
import { getStorageItem, setStorageItem } from "@/lib/storage";

const PAGE_SIZE_KEY = "dataagentx-page-size";
const PAGE_SIZES = [10, 20, 50, 100] as const;

const pageSizeSchema = z.number().refine((v) => (PAGE_SIZES as readonly number[]).includes(v));

export interface PaginationProps {
  page: number;
  pageSize: number;
  totalCount: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}

export function Pagination({
  page,
  pageSize,
  totalCount,
  onPageChange,
  onPageSizeChange,
}: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const isFirstPage = page <= 1;
  const isLastPage = page >= totalPages;

  // Restore persisted page size on mount
  useEffect(() => {
    const stored = getStorageItem(PAGE_SIZE_KEY, pageSizeSchema, pageSize);
    if (stored !== pageSize) {
      onPageSizeChange(stored);
    }
    // Only run on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePageSizeChange = useCallback(
    (newSize: number) => {
      setStorageItem(PAGE_SIZE_KEY, newSize);
      onPageSizeChange(newSize);
    },
    [onPageSizeChange],
  );

  // Hide pagination entirely when there is no data
  if (totalCount === 0) return null;

  return (
    <div className="flex items-center justify-between gap-4 py-3 px-2 font-label text-[length:var(--text-label-md)] text-on-surface-variant">
      {/* Left: record count */}
      <span className="uppercase tracking-widest">
        {totalCount} {totalCount === 1 ? "record" : "records"}
      </span>

      {/* Center: page navigation */}
      <div className="flex items-center gap-1">
        <NavButton
          icon="first_page"
          label="First page"
          disabled={isFirstPage}
          onClick={() => onPageChange(1)}
        />
        <NavButton
          icon="chevron_left"
          label="Previous page"
          disabled={isFirstPage}
          onClick={() => onPageChange(page - 1)}
        />

        <span className="px-3 uppercase tracking-widest">
          Page {page} of {totalPages}
        </span>

        <NavButton
          icon="chevron_right"
          label="Next page"
          disabled={isLastPage}
          onClick={() => onPageChange(page + 1)}
        />
        <NavButton
          icon="last_page"
          label="Last page"
          disabled={isLastPage}
          onClick={() => onPageChange(totalPages)}
        />
      </div>

      {/* Right: page size selector */}
      <div className="flex items-center gap-2">
        <span className="uppercase tracking-widest">Rows</span>
        <select
          value={pageSize}
          onChange={(e) => handlePageSizeChange(Number(e.target.value))}
          className="bg-surface-container-low border-b-2 border-outline px-2 py-1 font-label text-[length:var(--text-label-md)] text-on-surface focus:border-primary focus:outline-none"
          aria-label="Rows per page"
        >
          {PAGE_SIZES.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

function NavButton({
  icon,
  label,
  disabled,
  onClick,
}: {
  icon: string;
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="p-1 text-on-surface-variant transition-colors hover:text-primary disabled:opacity-30 disabled:cursor-not-allowed"
    >
      <Icon name={icon} size={20} />
    </button>
  );
}
