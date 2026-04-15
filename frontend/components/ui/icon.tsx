import React from "react";

export interface IconProps {
  /** Material Symbols Outlined icon name (e.g. "dashboard", "database") */
  name: string;
  /** Render the filled variant via font-variation-settings: 'FILL' 1 */
  filled?: boolean;
  /** Additional CSS classes */
  className?: string;
  /** Hide from assistive technology (defaults to true for decorative icons) */
  ariaHidden?: boolean;
  /** Custom icon size in pixels */
  size?: number;
}

export function Icon({
  name,
  filled = false,
  className = "",
  ariaHidden = true,
  size,
}: IconProps) {
  const style: React.CSSProperties = {};

  if (filled) {
    style.fontVariationSettings = "'FILL' 1";
  }

  if (size) {
    style.fontSize = `${size}px`;
  }

  return (
    <span
      className={`material-symbols-outlined ${className}`.trim()}
      aria-hidden={ariaHidden}
      style={Object.keys(style).length > 0 ? style : undefined}
    >
      {name}
    </span>
  );
}
