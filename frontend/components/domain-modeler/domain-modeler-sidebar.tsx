"use client";

import Link from "next/link";
import { usePathname, useSearchParams, useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { useDomainModelerStore } from "@/stores/domain-modeler-store";
import { useModelCreationStore } from "@/stores/model-creation-store";

// ── Wizard step maps (Task 3.2) ────────────────────────────────────────────
const WIZARD_STEP_ICONS: Record<number, string> = {
  1: "database",
  2: "bolt",
};

const WIZARD_STEP_LABELS: Record<number, string> = {
  1: "Entities",
  2: "Events & Actions",
};

export function DomainModelerSidebar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const selectedModel = useDomainModelerStore((s) => s.selectedItem);
  const creationMode = useModelCreationStore((s) => s.mode);
  const creationModelId = useModelCreationStore((s) => s.modelId);
  const creationActive = useModelCreationStore((s) => s.active);
  const completedSteps = useModelCreationStore((s) => s.completedSteps);
  const currentStep = useModelCreationStore((s) => s.currentStep);
  const resetCreation = useModelCreationStore((s) => s.reset);

  // Detect if viewing a specific model
  const idMatch = pathname.match(/\/models\/domain-models\/([a-zA-Z0-9_-]+)/);
  const modelId = idMatch?.[1];
  const reservedSegments = ["entities", "events", "actions", "events-actions", "versioning", "docs"];
  const isModelView = !!modelId && !reservedSegments.includes(modelId);

  // Detect creation/edit mode from URL
  const urlMode = searchParams.get("mode");
  const isEditMode = urlMode === "edit";
  const isCreationMode = urlMode === "new";
  const isWizardMode = isEditMode || isCreationMode;

  // Also detect if on wizard pages (entities, events, actions, events-actions without [id])
  const isOnWizardPage = !isModelView && (pathname.includes("/entities") || pathname.includes("/events") || pathname.includes("/actions") || pathname.includes("/events-actions"));
  const showModelNav = isModelView || isOnWizardPage;

  const baseHref = isModelView ? `/models/domain-models/${modelId}` : "/models/domain-models";

  // Build nav items based on mode
  const modeParam = isWizardMode ? `${urlMode}${isEditMode && creationModelId ? `&id=${creationModelId}` : ""}` : "";

  // Task 3.4: Wizard mode nav items show only 2 links (Entities and Events & Actions)
  const navItems = isWizardMode && isOnWizardPage
    ? [
        { label: "Entities", icon: "database", href: `/models/domain-models/entities?mode=${modeParam}` },
        { label: "Events & Actions", icon: "bolt", href: `/models/domain-models/events-actions?mode=${modeParam}` },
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

  // Task 3.3: Build completed steps list for wizard mode
  const showWizardSteps = isOnWizardPage && isWizardMode && creationActive;
  const doneStepNumbers = [1, 2].filter((s) => completedSteps.has(s) || s === currentStep);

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

      {/* Branding block — Task 3.5: compact spacing (px-4 py-4) matching SemanticSidebar */}
      <div className="px-4 py-4 border-b border-outline-variant/30">
        <div className="w-10 h-10 bg-primary text-on-primary flex items-center justify-center font-headline font-bold text-base mb-3">
          DM
        </div>
        <h2 className="text-sm font-bold font-headline text-on-surface tracking-tight">
          Domain Modeler
        </h2>
        <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mt-0.5">
          V2.4.0-Stable
        </p>
        <button type="button" onClick={() => { resetCreation(); router.push("/models/domain-models/entities?mode=new"); }}
          className="mt-4 w-full bg-primary text-on-primary font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest py-2 hover:opacity-90 transition-opacity flex items-center justify-center gap-2">
          <Icon name="add" size={16} />
          New Model
        </button>
      </div>

      {/* Models link — goes to listing — Task 3.5: compact spacing */}
      <div className="px-2 pt-3 pb-1">
        <Link href="/models/domain-models"
          className={`px-4 py-2.5 flex items-center gap-3 font-label font-semibold text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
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
        <div className="px-4 py-2 border-b border-outline-variant/15">
          <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant mb-0.5">Selected Model</p>
          <h3 className="font-headline font-bold text-sm text-on-surface truncate">{selectedModel.name}</h3>
        </div>
      )}
      {showModelNav && isEditMode && creationActive && (
        <div className="px-4 py-2 border-b border-outline-variant/15">
          <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant mb-0.5">Editing Model</p>
          <h3 className="font-headline font-bold text-sm text-primary truncate">{useModelCreationStore.getState().modelName}</h3>
        </div>
      )}

      {/* Task 3.3: Completed steps section — wizard mode only */}
      {showWizardSteps && doneStepNumbers.length > 0 && (
        <div className="border-b border-outline-variant/15">
          <div className="px-4 py-2">
            <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant mb-0.5">
              {isEditMode ? "Editing Model" : "Creating Model"}
            </p>
            <h3 className="font-headline font-bold text-sm text-primary truncate">{useModelCreationStore.getState().modelName}</h3>
          </div>
          <nav className="flex flex-col gap-0.5 px-2 pb-2" aria-label="Wizard steps">
            {doneStepNumbers.map((step) => {
              const isCurrentStepActive = step === currentStep;
              return (
                <div
                  key={step}
                  className={`px-4 py-2.5 flex items-center gap-3 font-label font-semibold text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
                    isCurrentStepActive
                      ? "bg-surface-container-low text-primary border-l-4 border-primary"
                      : "text-on-surface border-l-4 border-transparent"
                  }`}
                >
                  <Icon name={WIZARD_STEP_ICONS[step] ?? "circle"} size={18} filled={isCurrentStepActive} />
                  {WIZARD_STEP_LABELS[step]}
                </div>
              );
            })}
          </nav>
        </div>
      )}

      {/* Nav items — only when a model is selected or in creation mode — Task 3.5: compact spacing */}
      {showModelNav && (
      <nav className="flex-1 flex flex-col gap-0.5 px-2 pt-2 overflow-auto" aria-label="Domain Modeler navigation">
        {navItems.map((item) => {
          const active = isActive(item.href);
          return (
            <Link key={item.href} href={item.href}
              className={`px-4 py-2.5 flex items-center gap-3 font-label font-semibold text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
                active
                  ? "bg-surface-container-low text-primary border-l-4 border-primary"
                  : "text-on-surface hover:bg-surface-container-low border-l-4 border-transparent"
              }`}>
              <Icon name={item.icon} size={18} filled={active} />
              {item.label}
            </Link>
          );
        })}
      </nav>
      )}

      {/* Spacer when nav is hidden */}
      {!showModelNav && <div className="flex-1" />}

      {/* Bottom links — Task 3.5: compact spacing */}
      <div className="mt-auto border-t border-outline-variant/30 p-2">
        {bottomItems.map((item) => (
          <Link key={item.href} href={item.href}
            className="text-on-surface px-4 py-2.5 flex items-center gap-3 font-label font-semibold text-[length:var(--text-label-sm)] uppercase tracking-widest hover:bg-surface-container-low transition-colors">
            <Icon name={item.icon} size={18} />
            {item.label}
          </Link>
        ))}
      </div>
    </aside>
  );
}
