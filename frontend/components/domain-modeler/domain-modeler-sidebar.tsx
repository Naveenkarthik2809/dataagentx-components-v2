"use client";

import Link from "next/link";
import { usePathname, useSearchParams, useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { useDomainModelerStore } from "@/stores/domain-modeler-store";
import { useModelCreationStore } from "@/stores/model-creation-store";

// ── Wizard step maps ────────────────────────────────────────────────────────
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
  const creationModelName = useModelCreationStore((s) => s.modelName);
  const resetCreation = useModelCreationStore((s) => s.reset);

  // Detect if viewing a specific model
  const idMatch = pathname.match(/\/models\/domain-models\/([a-zA-Z0-9_-]+)/);
  const modelId = idMatch?.[1];
  const reservedSegments = ["entities", "events", "actions", "events-actions", "versioning", "docs", "run-history"];
  const isModelView = !!modelId && !reservedSegments.includes(modelId);

  // Detect creation/edit mode from URL
  const urlMode = searchParams.get("mode");
  const isEditMode = urlMode === "edit";
  const isCreationMode = urlMode === "new";
  const isWizardMode = isEditMode || isCreationMode;

  // Detect if on wizard pages
  const isOnWizardPage = !isModelView && (pathname.includes("/entities") || pathname.includes("/events") || pathname.includes("/actions") || pathname.includes("/events-actions"));

  const showModelNav = isModelView;
  const showWizardNav = isOnWizardPage && isWizardMode;

  const baseHref = isModelView ? `/models/domain-models/${modelId}` : "/models/domain-models";
  const modeParam = isWizardMode ? `${urlMode}${isEditMode && creationModelId ? `&id=${creationModelId}` : ""}` : "";

  const navItems = isModelView
    ? [
        { label: "Overview", icon: "dashboard", href: baseHref },
        { label: "Entities", icon: "database", href: `${baseHref}/entities` },
        { label: "Events", icon: "bolt", href: `${baseHref}/events` },
        { label: "Actions", icon: "play_circle", href: `${baseHref}/actions` },
      ]
    : [];

  const isActive = (href: string) => {
    const hrefPath = href.split("?")[0];
    if (href === baseHref || href === "/models/domain-models") return pathname === href;
    if (href.includes("?")) return pathname === hrefPath;
    return pathname.startsWith(href);
  };

  const handleNewModel = () => {
    resetCreation();
    router.push("/models/domain-models/entities?mode=new");
  };

  // Build completed steps list for wizard mode
  const doneStepNumbers = [1, 2].filter((s) => completedSteps.has(s) || s === currentStep);

  return (
    <aside className="fixed top-0 left-0 bottom-0 z-40 w-[var(--sidenav-width)] flex flex-col bg-sidenav-bg border-r border-sidenav-border">
      {/* Top bar — back button */}
      <div className="flex items-center gap-2 px-4 h-[var(--topbar-height)] shrink-0 border-b border-sidenav-border">
        <button type="button" onClick={() => router.push("/overview/dashboard")}
          className="flex items-center gap-2 text-[13px] font-medium text-sidenav-text-muted hover:text-sidenav-text transition-colors"
          aria-label="Go back"
        >
          <Icon name="menu_open" size={18} />
          <span>Back</span>
        </button>
      </div>

      {/* Branding block */}
      <div className="px-4 pt-5 pb-4 border-b border-sidenav-border">
        <div className="flex items-center gap-3 mb-4">
          <span className="flex items-center justify-center w-9 h-9 bg-sidenav-bg-active/12 text-sidenav-bg-active rounded-lg">
            <Icon name="account_tree" size={20} />
          </span>
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold font-headline text-sidenav-text tracking-tight leading-snug truncate">
              Domain Modeler
            </h2>
            <p className="text-xs text-sidenav-text-muted leading-tight mt-0.5">
              Data Model Management
            </p>
          </div>
        </div>
        <button type="button" onClick={handleNewModel}
          className="w-full bg-sidenav-bg-active text-white font-label font-medium text-xs rounded-lg py-2 hover:opacity-90 transition-opacity flex items-center justify-center gap-1.5">
          <Icon name="add" size={14} />
          New Model
        </button>
      </div>

      {/* Scrollable body */}
      <div className="flex-1 overflow-y-auto flex flex-col min-h-0">

        {/* Models & Run History links */}
        <div className="px-2 pt-3 pb-1 shrink-0">
          <Link href="/models/domain-models"
            className={`px-3 py-1.5 flex items-center gap-2.5 text-[13px] font-medium rounded-md transition-colors ${
              pathname === "/models/domain-models"
                ? "bg-sidenav-bg-active text-white"
                : "text-sidenav-text-muted hover:bg-sidenav-bg-hover hover:text-sidenav-text"
            }`}>
            <Icon name="view_module" size={16} filled={pathname === "/models/domain-models"} />
            Models
          </Link>
          <Link href="/models/domain-models/run-history"
            className={`px-4 py-2.5 mt-1 flex items-center gap-3 text-sm font-medium rounded-lg transition-colors ${
              pathname === "/models/domain-models/run-history"
                ? "bg-sidenav-bg-active text-white"
                : "text-sidenav-text-muted hover:bg-sidenav-bg-hover hover:text-sidenav-text"
            }`}>
            <Icon name="history" size={16} filled={pathname === "/models/domain-models/run-history"} />
            Run History
          </Link>
        </div>

        {/* Selected model name — view mode */}
        {showModelNav && selectedModel && (
          <div className="px-4 py-2 border-b border-sidenav-border shrink-0">
            <p className="text-xs font-medium text-sidenav-text-muted mb-0.5">Selected Model</p>
            <h3 className="font-headline font-bold text-sm text-sidenav-text truncate">{selectedModel.name}</h3>
          </div>
        )}

        {/* Wizard mode label + step nav */}
        {showWizardNav && creationActive && (
          <div className="border-b border-sidenav-border shrink-0">
            <div className="px-4 py-2">
              <p className="text-xs font-medium text-sidenav-text-muted mb-0.5">
                {isEditMode ? "Editing Model" : "Creating Model"}
              </p>
              <h3 className="font-headline font-bold text-sm text-sidenav-text-heading truncate">{creationModelName}</h3>
            </div>
            {doneStepNumbers.length > 0 && (
              <nav className="flex flex-col gap-0.5 px-2 pb-2" aria-label="Wizard steps">
                {doneStepNumbers.map((step) => {
                  const isCurrentStepActive = step === currentStep;
                  return (
                    <div
                      key={step}
                      className={`px-3 py-1.5 flex items-center gap-2.5 text-[13px] font-medium rounded-md transition-colors ${
                        isCurrentStepActive
                          ? "bg-sidenav-bg-active text-white"
                          : "text-sidenav-text-muted"
                      }`}
                    >
                      <Icon name={WIZARD_STEP_ICONS[step] ?? "circle"} size={18} filled={isCurrentStepActive} />
                      {WIZARD_STEP_LABELS[step]}
                    </div>
                  );
                })}
              </nav>
            )}
          </div>
        )}

        {/* Nav items — model view */}
        {showModelNav && (
          <nav className="flex flex-col gap-0.5 px-2 pt-2" aria-label="Domain Modeler navigation">
            {navItems.map((item) => {
              const active = isActive(item.href);
              return (
                <Link key={item.href} href={item.href}
                  className={`px-3 py-1.5 flex items-center gap-2.5 text-[13px] font-medium rounded-md transition-colors ${
                    active
                      ? "bg-sidenav-bg-active text-white font-semibold"
                      : "text-sidenav-text-muted hover:bg-sidenav-bg-hover hover:text-sidenav-text"
                  }`}>
                  <Icon name={item.icon} size={18} filled={active} />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        )}

        {/* Spacer pushes bottom links down */}
        <div className="flex-1" />

        {/* Bottom links */}
        <div className="border-t border-sidenav-border p-2 shrink-0">
          <Link href={`${baseHref}/versioning`}
            className={`px-3 py-1.5 flex items-center gap-2.5 text-[13px] font-medium rounded-md transition-colors ${
              pathname.includes("/versioning") ? "bg-sidenav-bg-active text-white" : "text-sidenav-text-muted hover:bg-sidenav-bg-hover hover:text-sidenav-text"
            }`}>
            <Icon name="history_edu" size={18} />
            Versioning
          </Link>
          <Link href={`${baseHref}/docs`}
            className={`px-3 py-1.5 flex items-center gap-2.5 text-[13px] font-medium rounded-md transition-colors ${
              pathname.includes("/docs") ? "bg-sidenav-bg-active text-white" : "text-sidenav-text-muted hover:bg-sidenav-bg-hover hover:text-sidenav-text"
            }`}>
            <Icon name="menu_book" size={18} />
            Documentation
          </Link>
        </div>

      </div>{/* end scrollable body */}
    </aside>
  );
}
