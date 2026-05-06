"use client";

import { useCallback, useRef } from "react";

// ── Types ────────────────────────────────────────────────────────────────────

interface ResizablePanelProps {
  direction: "horizontal" | "vertical";
  minSize: number;
  maxSize: number;
  currentSize: number;
  topOffset: number;
  onResize: (newSize: number) => void;
  children: React.ReactNode;
  className?: string;
  handlePosition?: "start" | "end";
}

// ── Component ────────────────────────────────────────────────────────────────

export function ResizablePanel({
  direction,
  minSize,
  maxSize,
  currentSize,
  topOffset,
  onResize,
  children,
  className = "",
  handlePosition = "end",
}: ResizablePanelProps) {
  const isDraggingRef = useRef(false);

  const clamp = (value: number): number =>
    Math.min(maxSize, Math.max(minSize, value));

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      isDraggingRef.current = true;

      const startPos =
        direction === "horizontal" ? e.clientX : e.clientY;
      const startSize = currentSize;

      const handleMouseMove = (ev: MouseEvent) => {
        if (!isDraggingRef.current) return;

        const currentPos =
          direction === "horizontal" ? ev.clientX : ev.clientY;
        const delta = currentPos - startPos;

        // For "start" handle: dragging left/up increases size, right/down decreases
        // For "end" handle: dragging right/down increases size, left/up decreases
        const sizeChange = handlePosition === "end" ? delta : -delta;
        const newSize = clamp(startSize + sizeChange);

        // Guard against invalid values
        if (Number.isNaN(newSize) || !Number.isFinite(newSize) || newSize < 0) {
          return;
        }

        onResize(newSize);
      };

      const handleMouseUp = () => {
        isDraggingRef.current = false;
        window.removeEventListener("mousemove", handleMouseMove);
        window.removeEventListener("mouseup", handleMouseUp);
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
      };

      document.body.style.cursor =
        direction === "horizontal" ? "col-resize" : "row-resize";
      document.body.style.userSelect = "none";

      window.addEventListener("mousemove", handleMouseMove);
      window.addEventListener("mouseup", handleMouseUp);
    },
    [direction, currentSize, handlePosition, minSize, maxSize, onResize],
  );

  // Keyboard accessibility for the drag handle
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      const step = 20;
      let newSize: number | null = null;

      if (direction === "horizontal") {
        if (e.key === "ArrowRight") {
          newSize = clamp(
            currentSize + (handlePosition === "end" ? step : -step),
          );
        } else if (e.key === "ArrowLeft") {
          newSize = clamp(
            currentSize + (handlePosition === "end" ? -step : step),
          );
        }
      } else {
        if (e.key === "ArrowDown") {
          newSize = clamp(
            currentSize + (handlePosition === "end" ? step : -step),
          );
        } else if (e.key === "ArrowUp") {
          newSize = clamp(
            currentSize + (handlePosition === "end" ? -step : step),
          );
        }
      }

      if (newSize !== null) {
        e.preventDefault();
        onResize(newSize);
      }
    },
    [direction, currentSize, handlePosition, minSize, maxSize, onResize],
  );

  // ── Drag handle element ──────────────────────────────────────────────────

  const isHorizontal = direction === "horizontal";

  const dragHandle = (
    <div
      className={
        isHorizontal
          ? "w-1.5 shrink-0 cursor-col-resize group flex items-center justify-center hover:bg-primary/10 active:bg-primary/20 transition-colors"
          : "h-1.5 shrink-0 cursor-row-resize group flex items-center justify-center hover:bg-primary/10 active:bg-primary/20 transition-colors"
      }
      onMouseDown={handleMouseDown}
      onKeyDown={handleKeyDown}
      role="separator"
      aria-orientation={isHorizontal ? "vertical" : "horizontal"}
      aria-label={`Resize panel ${handlePosition === "start" ? "start" : "end"} edge`}
      aria-valuenow={currentSize}
      aria-valuemin={minSize}
      aria-valuemax={maxSize}
      tabIndex={0}
    >
      {/* Visual indicator line */}
      <div
        className={
          isHorizontal
            ? "h-8 w-0.5 bg-outline-variant group-hover:bg-primary group-active:bg-primary rounded-full transition-colors"
            : "w-8 h-0.5 bg-outline-variant group-hover:bg-primary group-active:bg-primary rounded-full transition-colors"
        }
      />
    </div>
  );

  // ── Panel sizing ─────────────────────────────────────────────────────────

  const sizeStyle: React.CSSProperties = isHorizontal
    ? { width: currentSize }
    : { height: currentSize };

  const panelStyle: React.CSSProperties = {
    ...sizeStyle,
    top: topOffset,
  };

  // ── Render ───────────────────────────────────────────────────────────────

  return (
    <div
      className={`flex ${isHorizontal ? "flex-row" : "flex-col"} overflow-hidden ${className}`}
      style={panelStyle}
    >
      {handlePosition === "start" && dragHandle}
      <div className="flex-1 overflow-hidden">{children}</div>
      {handlePosition === "end" && dragHandle}
    </div>
  );
}
