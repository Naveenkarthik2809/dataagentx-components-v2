"use client";

import Link from "next/link";
import { usePathname, useSearchParams, useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { useDomainModelerStore } from "@/stores/domain-modeler-store";
import { useModelCreationStore } from "@/stores/model-creation-store";

export function DomainModelerSidebar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const selectedModel = useDomainModelerStore((s) => s.selectedItem);
  const creationMode = useModelCreationStore((s) => s.mode);
  const creationModelId = useModelCreationStore((s) => s.modelId);
  const creationActive = useModelCreationStore((s) => s.active);
  const resetCreation = useModelCreationStore((s) => s.reset);

  // Detect if viewing a specific model
  const idMatch = pathname.match(/\/models\/domain-models\/([a-zA-Z0-9_-]+)/);
  const modelId = idMatch?.[1];
  const reservedSegments = ["entities", "events", "actions", "versioning", "docs"];
  const isModelView = !!modelId && !reservedSegments.includes(modelId);

  // Detect creation/edit mode from URL
  const urlMode = searchParams.get("mode");
  const isEditMode = urlMode === "edit";
  const isCreationMode = urlMode === "new";
  const isWizardMode = isEditMode || isCreationMode;

  // Also detect if on wizard pages (entities, events, actions without [id])
  const isOnWizardPage = !isModelView && (pathname.includes("/entities") || pathname.includes("/events") || pathname.includes("/actions"));
  const showModelNav = isModelView || isOnWizardPage;

  const baseHref = isModelView ? `/models/domain-models/${modelId}` : "/models/domain-models";

  // Build nav items based on mode
  const modeParam = isWizardMode ? `${urlMode}${isEditMode && creationModelId ? `&id=${creationModelId}` : ""}` : "";

  const navItems = isWizardMode && isOnWizardPage
    ? [
        { label: "Entities", icon: "database", href: `/models/domain-models/entities?mode=${modeParam}` },
        { label: "Events", icon: "bolt", href: `/models/domain-models/events?mode=${modeParam}` },
        { label: "Actions", icon: "play_circle", href: `/models/domain-models/actions?mode=${modeParam}` },
      ]
    : [
        { label: "Overview", icon: "dashboard", href: isModelView ? baseHref : "/models/domain-models" },
        { label: "Entities", icon: "database", href: `${baseHref}/entities` },
        { label: "Events", icon: "bolt", href: `${baseHref}/events` },
        { label: "Actions", icon: "play_circle", href: `${baseHref}/actions` },
      ];

  const bottomItems = [
    { label: "Versioning", icon: "history_edu", href: `${baseHref}/versioning` },
    { label: "Documentation", icon: "menu_book", href: `${baseHref}/docs` },
  ];

  const isActive = (href: string) => {
    // For wizard mode links with query params, compare the pathname part
    const hrefPath = href.split("?")[0];
    if (href === baseHref || href === "/models/domain-models") return pathname === href;
    if (href.includes("?")) return pathname === hrefPath;
    return pathname.startsWith(href);
  };

  return (
    <aside className="fixed top-0 left-0 bottom-0 z-40 w-[var(--sidenav-width)] flex flex-col bg-surface-container-lowest border-r border-outline-variant shadow-brutalist">
      {/* App brand — matches main sidebar */}
      <div className="flex items-center gap-2 px-4 h-[var(--topbar-height)] shrink-0 border-b border-outline-variant/30">
        <Icon name="hub" className="text-primary" size={24} />
        <span className="font-headline text-[length:var(--text-headline-md)] font-bold text-on-surface truncate">DataAgentX</span>
      </div>
      {/* Back */}
      <div className="px-4 py-2 border-b border-outline-variant/30 shrink-0">
        <button type="button" onClick={() => router.push("/overview/dashboard")}
          className="flex items-center gap-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant hover:text-primary transition-colors">
          <Icon name="arrow_back" size={16} />
          Back
        </button>
      </div>

      {/* Branding block */}
      <div className="px-6 py-6 border-b border-outline-variant/30">
        <div className="w-12 h-12 bg-primary text-on-primary flex items-center justify-center font-headline font-bold text-xl mb-4">
          DM
        </div>
        <h2 className="text-lg font-bold font-headline text-on-surface tracking-tight">
          Domain Modeler
        </h2>
        <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mt-1">
          V2.4.0-Stable
        </p>
        <button type="button" onClick={() => { resetCreation(); router.push("/models/domain-models/entities?mode=new"); }}
          className="mt-6 w-full bg-primary text-on-primary font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest py-3 hover:opacity-90 transition-opacity flex items-center justify-center gap-2">
          <Icon name="add" size={18} />
          New Model
        </button>
      </div>

      {/* Models link — goes to listing */}
      <div className="px-2 pt-4 pb-2">
        <Link href="/models/domain-models"
          className={`px-4 py-3 flex items-center gap-3 font-label font-semibold text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
            pathname === "/models/domain-models"
              ? "bg-surface-container-low text-primary border-l-4 border-primary"
              : "text-on-surface hover:bg-surface-container-low border-l-4 border-transparent"
          }`}>
          <Icon name="view_module" size={20} filled={pathname === "/models/domain-models"} />
          Models
        </Link>
      </div>

      {/* Selected model name — only when viewing a specific model */}
      {showModelNav && isModelView && selectedModel && (
        <div className="px-6 py-3 border-b border-outline-variant/15">
          <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant mb-1">Selected Model</p>
          <h3 className="font-headline font-bold text-sm text-on-surface truncate">{selectedModel.name}</h3>
        </div>
      )}
      {showModelNav && isEditMode && creationActive && (
        <div className="px-6 py-3 border-b border-outline-variant/15">
          <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant mb-1">Editing Model</p>
          <h3 className="font-headline font-bold text-sm text-primary truncate">{useModelCreationStore.getState().modelName}</h3>
        </div>
      )}

      {/* Nav items — only when a model is selected or in creation mode */}
      {showModelNav && (
      <nav className="flex-1 flex flex-col gap-1 px-2 pt-2" aria-label="Domain Modeler navigation">
        {navItems.map((item) => {
          const active = isActive(item.href);
          return (
            <Link key={item.href} href={item.href}
              className={`px-4 py-3 flex items-center gap-3 font-label font-semibold text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
                active
                  ? "bg-surface-container-low text-primary border-l-4 border-primary"
                  : "text-on-surface hover:bg-surface-container-low border-l-4 border-transparent"
              }`}>
              <Icon name={item.icon} size={20} filled={active} />
              {item.label}
            </Link>
          );
        })}
      </nav>
      )}

      {/* Spacer when nav is hidden */}
      {!showModelNav && <div className="flex-1" />}

      {/* Bottom links */}
      <div className="mt-auto border-t border-outline-variant/30 p-2">
        {bottomItems.map((item) => (
          <Link key={item.href} href={item.href}
            className="text-on-surface px-4 py-3 flex items-center gap-3 font-label font-semibold text-[length:var(--text-label-sm)] uppercase tracking-widest hover:bg-surface-container-low transition-colors">
            <Icon name={item.icon} size={20} />
            {item.label}
          </Link>
        ))}
      </div>
    </aside>
  );
}
