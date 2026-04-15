"use client";

/**
 * Accessibility skip link — first focusable element on every page.
 * Visually hidden until focused, then jumps to #main-content.
 */
export function SkipNav() {
  return (
    <a
      href="#main-content"
      className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[9999] focus:px-4 focus:py-2 focus:bg-primary focus:text-on-primary focus:font-label focus:text-[length:var(--text-label-md)] focus:uppercase focus:tracking-widest"
    >
      Skip to main content
    </a>
  );
}
