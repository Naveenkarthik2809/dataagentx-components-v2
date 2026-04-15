"use client";

import { usePathname } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { usePermission } from "@/hooks/use-permission";
import { getResourceFromPath } from "@/lib/rbac/check-permission";

export interface FabProps {
  icon?: string;
  label: string;
  onClick: () => void;
  className?: string;
}

/**
 * Floating Action Button — fixed position offset from the copilot drawer.
 * Only visible if the user has "create" permission on the current resource.
 */
export function Fab({ icon = "add", label, onClick, className = "" }: FabProps) {
  const pathname = usePathname();
  const resource = getResourceFromPath(pathname) ?? "";
  const canCreate = usePermission(resource, "create");

  if (!canCreate) return null;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`fixed bottom-6 right-[calc(var(--copilot-width)+1.5rem)] z-40 flex items-center gap-2 bg-primary text-on-primary px-4 py-3 shadow-brutalist font-headline text-[length:var(--text-label-md)] uppercase tracking-widest transition-transform hover:-translate-y-0.5 hover:translate-x-0.5 active:translate-y-0 active:translate-x-0 ${className}`}
    >
      <Icon name={icon} size={20} />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
