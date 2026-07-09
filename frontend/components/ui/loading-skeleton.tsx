"use client";

export interface LoadingSkeletonProps {
  /** Number of skeleton rows to render */
  rows?: number;
  /** Number of columns per row */
  columns?: number;
  /** Variant: "table" renders rows, "card" renders card blocks, "text" renders text lines */
  variant?: "table" | "card" | "text";
  className?: string;
}

export function LoadingSkeleton({
  rows = 5,
  columns = 4,
  variant = "table",
  className = "",
}: LoadingSkeletonProps) {
  if (variant === "card") {
    return (
      <div role="status" aria-live="polite" aria-label="Loading content" className={`grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 ${className}`}>
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="h-40 animate-pulse bg-surface-container-low"
          />
        ))}
      </div>
    );
  }

  if (variant === "text") {
    return (
      <div role="status" aria-live="polite" aria-label="Loading content" className={`flex flex-col gap-3 ${className}`}>
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="h-4 animate-pulse bg-surface-container-low"
            style={{ width: `${60 + Math.random() * 40}%` }}
          />
        ))}
      </div>
    );
  }

  // Table variant
  return (
    <div role="status" aria-live="polite" aria-label="Loading content" className={`flex flex-col gap-2 ${className}`}>
      {Array.from({ length: rows }).map((_, rowIdx) => (
        <div key={rowIdx} className="flex gap-3">
          {Array.from({ length: columns }).map((_, colIdx) => (
            <div
              key={colIdx}
              className="h-8 flex-1 animate-pulse bg-surface-container-low"
            />
          ))}
        </div>
      ))}
    </div>
  );
}
