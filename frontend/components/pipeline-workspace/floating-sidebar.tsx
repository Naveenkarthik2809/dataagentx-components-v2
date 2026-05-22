"use client";

import React, { useCallback, useRef, useState } from "react";

interface FloatingSidebarProps {
  children: React.ReactNode;
  side: "left" | "right";
  width: number;
  minWidth?: number;
  maxWidth?: number;
  onResize?: (width: number) => void;
  className?: string;
}

/**
 * FloatingSidebar — Reusable floating panel with rounded corners,
 * theme-token styling, and a draggable resize handle.
 * Positioned at top-[120px] bottom-3, left-3 or right-3.
 */
export function FloatingSidebar({
  children,
  side,
  width,
  minWidth = 280,
  maxWidth = 560,
  onResize,
  className = "",
}: FloatingSidebarProps) {
  const [localWidth, setLocalWidth] = useState(width);
  const currentWidth = onResize ? width : localWidth;
  const dragging = useRef(false);

  const handleResizeStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    dragging.current = true;
    const startX = e.clientX;
    const startWidth = currentWidth;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const delta = side === "left"
        ? moveEvent.clientX - startX
        : startX - moveEvent.clientX;
      const newWidth = Math.min(maxWidth, Math.max(minWidth, startWidth + delta));
      if (onResize) onResize(newWidth);
      else setLocalWidth(newWidth);
    };

    const handleMouseUp = () => {
      dragging.current = false;
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "";
    };

    document.body.style.cursor = "col-resize";
    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);
  }, [currentWidth, side, minWidth, maxWidth, onResize]);

  const positionClasses = side === "left" ? "left-3" : "right-3";
  const handlePosition = side === "left" ? "right-0" : "left-0";
  const handleRounding = side === "left" ? "rounded-r-xl" : "rounded-l-xl";

  return (
    <div
      className={`absolute top-[120px] ${positionClasses} bottom-3 z-30 ${className}`}
      style={{ width: `${currentWidth}px` }}
    >
      <div className="relative h-full bg-surface-container-lowest border border-outline/40 rounded-xl shadow-sm overflow-hidden flex flex-col">
        {/* Resize handle */}
        <div
          className={`absolute ${handlePosition} top-0 bottom-0 w-1.5 cursor-col-resize z-10 ${handleRounding} hover:bg-primary/20 active:bg-primary/30 transition-colors`}
          onMouseDown={handleResizeStart}
        />
        {children}
      </div>
    </div>
  );
}
