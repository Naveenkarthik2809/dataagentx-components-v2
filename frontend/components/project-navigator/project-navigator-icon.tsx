"use client";

import { Icon } from "@/components/ui/icon";
import { useProjectNavigatorStore } from "@/stores/project-navigator-store";

/**
 * ProjectNavigatorIcon — Always-visible icon button in the right sidebar
 * that toggles the Project Navigator drawer open/closed on every page.
 */
export function ProjectNavigatorIcon() {
  const toggle = useProjectNavigatorStore((s) => s.toggle);

  return (
    <button
      onClick={toggle}
      className="p-1.5 hover:bg-surface-dim transition-colors"
      aria-label="Toggle Project Navigator"
    >
      <Icon name="account_tree" className="text-primary" size={20} />
    </button>
  );
}
