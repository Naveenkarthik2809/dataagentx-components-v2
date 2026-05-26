"use client";

import { useState, useCallback, useRef } from "react";

const DEFAULT_WIDTH = 280;
const MIN_WIDTH = 220;
const MAX_WIDTH = 480;

interface WizardSidebarProps {
  children: React.ReactNode;
  className?: string;
  /** Which side the sidebar is on — determines border and handle position */
  side?: "left" | "right";
}

/**
 * Resizable sidebar for semantic wizard steps.
 * Shows a drag handle on hover at the resize edge.
 */
export function WizardSidebar({ children, className = "", side = "left" }: WizardSidebarProps) {
  const [width, setWidth] = useState(DEFAULT_WIDTH);
  const [isHovered, setIsHovered] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const sidebarRef = useRef<HTMLDivElement>(null);

  const clamp = (v: number) => Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, v));

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(true);

      const startX = e.clientX;
      const startWidth = width;

      const onMove = (ev: MouseEvent) => {
        const delta = ev.clientX - startX;
        // For left sidebar: dragging right increases width
        // For right sidebar: dragging left increases width
        const newWidth = clamp(startWidth + (side === "left" ? delta : -delta));
        setWidth(newWidth);
      };

      const onUp = () => {
        setIsDragging(false);
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
      };

      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    },
    [width, side],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      const step = 20;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        setWidth((w) => clamp(w + (side === "left" ? step : -step)));
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setWidth((w) => clamp(w + (side === "left" ? -step : step)));
      }
    },
    [side],
  );

  const borderClass = side === "left" ? "border-r" : "border-l";
  const handlePositionClass = side === "left" ? "right-0" : "left-0";

  return (
    <div
      ref={sidebarRef}
      className={`relative flex shrink-0 ${borderClass} border-outline/10 bg-surface-container-lowest ${className}`}
      style={{ width }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => { if (!isDragging) setIsHovered(false); }}
    >
      {/* Sidebar content */}
      <div className="flex-1 flex flex-col overflow-y-auto overflow-x-hidden">
        {children}
      </div>

      {/* Resize handle — visible on hover or while dragging */}
      <div
        className={`absolute top-0 ${handlePositionClass} bottom-0 w-2 flex items-center justify-center cursor-col-resize z-10 transition-opacity duration-200 ${
          isHovered || isDragging ? "opacity-100" : "opacity-0"
        }`}
        onMouseDown={handleMouseDown}
        onKeyDown={handleKeyDown}
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize sidebar"
        aria-valuenow={width}
        aria-valuemin={MIN_WIDTH}
        aria-valuemax={MAX_WIDTH}
        tabIndex={0}
      >
        {/* Visual indicator */}
        <div
          className={`h-10 w-[3px] rounded-full transition-all duration-200 ${
            isDragging
              ? "bg-primary h-full"
              : "bg-on-surface-variant/25 hover:bg-primary/70"
          }`}
        />
      </div>
    </div>
  );
}
