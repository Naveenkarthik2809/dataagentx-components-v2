"use client";

import Link from "next/link";
import { useState, useRef, useCallback } from "react";
import { usePathname, useSearchParams, useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { useSemanticModelStore } from "@/stores/semantic-model-store";
import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";
import { WIZARD_STEPS } from "@/lib/semantic-architect/types";

const MIN_WIDTH = 200;
const MAX_WIDTH = 400;
const DEFAULT_WIDTH = 240;

export function SemanticSidebar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const selectedModel = useSemanticModelStore((s) => s.selectedItem);
  const wizardActive = useSemanticModelStore((s) => s.wizardActive);
  const wizardMode = useSemanticModelStore((s) => s.wizardMode);
  const wizardModelName = useSemanticModelStore((s) => s.wizardModelName);
  const resetWizard = useSemanticModelStore((s) => s.resetWizard);
  const startWizard = useSemanticModelStore((s) => s.startWizard);
  const setWizardStep = useSemanticModelStore((s) => s.setWizardStep);
  const completedSteps = useSemanticArchitectStore((s) => s.completedSteps);
  const currentStep = useSemanticArchitectStore((s) => s.currentStep);
  const setArchitectStep = useSemanticArchitectStore((s) => s.setStep);

  // Resize state
  const [width, setWidth] = useState(DEFAULT_WIDTH);
  const [isResizing, setIsResizing] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizing(true);

    const startX = e.clientX;
    const startWidth = width;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const newWidth = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, startWidth + (moveEvent.clientX - startX)));
      setWidth(newWidth);
      document.documentElement.style.setProperty("--sidenav-width", `${newWidth}px`);
    };

    const handleMouseUp = () => {
      setIsResizing(false);
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };

    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);
  }, [width]);

  const WIZARD_STEP_ICONS: Record<number, string> = {
    1: "table_chart",
    2: "schema",
    3: "share",
    4: "rule",
    5: "analytics",
    6: "security",
    7: "verified",
  };

  const idMatch = pathname.match(/\/models\/semantic\/([a-zA-Z0-9_-]+)/);
  const modelId = idMatch?.[1];
  const reservedSegments = ["builder", "tables", "mapping", "relations", "rules", "metrics", "security", "validation", "run-history"];
  const isModelView = !!modelId && !reservedSegments.includes(modelId);

  const isBuilderPage = pathname.includes("/builder");
  const urlMode = searchParams.get("mode");
  const isWizardMode = (urlMode === "new" || urlMode === "edit");

  const wizardPaths = ["/tables", "/mapping", "/relations", "/rules", "/metrics", "/security", "/validation"];
  const isOnWizardPage = wizardPaths.some((p) => pathname === `/models/semantic${p}`);

  const showModelNav = isModelView;
  const showWizardNav = isOnWizardPage && isWizardMode;

  const baseHref = isModelView ? `/models/semantic/${modelId}` : "/models/semantic";

  const navItems = isModelView
    ? [
        { label: "Overview", icon: "dashboard", href: baseHref },
        { label: "Entities", icon: "table_chart", href: `${baseHref}/tables` },
        { label: "Mapping", icon: "schema", href: `${baseHref}/mapping` },
        { label: "Relations", icon: "share", href: `${baseHref}/relations` },
        { label: "Rules", icon: "rule", href: `${baseHref}/rules` },
        { label: "Metrics", icon: "analytics", href: `${baseHref}/metrics` },
        { label: "Security", icon: "security", href: `${baseHref}/security` },
      ]
    : [];

  const isActive = (href: string) => {
    const hrefPath = href.split("?")[0];
    if (href === baseHref || href === "/models/semantic") return pathname === href;
    if (href.includes("?")) return pathname === hrefPath;
    return pathname.startsWith(href);
  };

  const handleNewModel = () => {
    resetWizard();
    startWizard();
    router.push("/models/semantic/tables?mode=new");
  };

  const doneSteps = WIZARD_STEPS.filter((s) => completedSteps.has(s.step));

  return (
    <aside
      ref={sidebarRef}
      style={{ width: `${width}px` }}
      className="fixed top-0 left-0 bottom-0 z-40 flex flex-col bg-sidenav-bg border-r border-sidenav-border select-none"
    >
      {/* Resize handle — right edge */}
      <div
        onMouseDown={handleMouseDown}
        className={`absolute top-0 right-0 bottom-0 w-1 cursor-col-resize transition-colors hover:bg-sidenav-bg-active/40 ${
          isResizing ? "bg-sidenav-bg-active/60" : "bg-transparent"
        }`}
        aria-hidden="true"
      />
      {/* Top bar — collapse toggle + back label */}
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
            <Icon name="schema" size={20} />
          </span>
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold font-headline text-sidenav-text tracking-tight leading-snug truncate">
              Semantic Architect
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

      {/* Scrollable body — everything below the fixed header/branding */}
      <div className="flex-1 overflow-y-auto flex flex-col min-h-0">

        {/* Models links */}
        <div className="px-2 pt-2 pb-1 shrink-0">
          <Link href="/models/semantic"
            className={`px-3 py-1.5 flex items-center gap-2.5 text-[13px] font-medium transition-colors rounded-md ${
              pathname === "/models/semantic"
                ? "bg-sidenav-bg-active text-white"
                : "text-sidenav-text-muted hover:bg-sidenav-bg-hover hover:text-sidenav-text"
            }`}>
            <Icon name="view_module" size={16} filled={pathname === "/models/semantic"} />
            Models
          </Link>
          <Link href="/models/semantic/run-history"
            className={`px-3 py-1.5 mt-0.5 flex items-center gap-2.5 text-[13px] font-medium transition-colors rounded-md ${
              pathname === "/models/semantic/run-history"
                ? "bg-sidenav-bg-active text-white"
                : "text-sidenav-text-muted hover:bg-sidenav-bg-hover hover:text-sidenav-text"
            }`}>
            <Icon name="history" size={16} filled={pathname === "/models/semantic/run-history"} />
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
        {showWizardNav && wizardActive && (
          <div className="border-b border-sidenav-border shrink-0">
            <div className="px-4 py-2">
              <p className="text-xs font-medium text-sidenav-text-muted mb-0.5">
                {wizardMode === "edit" ? "Editing Model" : "Creating Model"}
              </p>
              <h3 className="font-headline font-bold text-sm text-sidenav-text-heading truncate">{wizardModelName}</h3>
            </div>
            {doneSteps.length > 0 && (
              <nav className="flex flex-col gap-0.5 px-2 pb-2" aria-label="Wizard steps">
                {doneSteps.map((s) => {
                  const isCurrentStep = s.step === currentStep;
                  const stepPaths: Record<number, string> = {
                    1: "tables", 2: "mapping", 3: "relations",
                    4: "rules",  5: "metrics", 6: "security", 7: "validation",
                  };
                  const modeParam = wizardMode === "edit"
                    ? `edit&id=${useSemanticModelStore.getState().wizardModelId}`
                    : "new";
                  const href = `/models/semantic/${stepPaths[s.step]}?mode=${modeParam}`;
                  return (
                    <button
                      key={s.step}
                      type="button"
                      onClick={() => {
                        setWizardStep(s.step);
                        setArchitectStep(s.step as 1 | 2 | 3 | 4 | 5 | 6 | 7);
                        router.push(href);
                      }}
                      className={`w-full text-left px-3 py-1.5 flex items-center gap-2.5 text-[13px] font-medium transition-colors rounded-md ${
                        isCurrentStep
                          ? "bg-sidenav-bg-active text-white"
                          : "text-sidenav-text-muted hover:bg-sidenav-bg-hover hover:text-sidenav-text"
                      }`}
                    >
                      <Icon name={WIZARD_STEP_ICONS[s.step] ?? "circle"} size={16} filled={isCurrentStep} />
                      {s.label}
                    </button>
                  );
                })}
              </nav>
            )}
          </div>
        )}

        {/* Completed steps on builder page */}
        {isBuilderPage && completedSteps.size > 0 && (
          <div className="border-b border-sidenav-border shrink-0">
            <div className="px-4 py-2">
              <p className="text-xs font-medium text-sidenav-text-muted mb-1">
                Completed Steps
              </p>
            </div>
            <nav className="flex flex-col gap-0.5 px-2 pb-2">
              {doneSteps.map((s) => (
                <div
                  key={s.step}
                  className="px-3 py-1.5 flex items-center gap-2.5 text-[13px] font-medium text-sidenav-text-muted rounded-md"
                >
                  <Icon name={WIZARD_STEP_ICONS[s.step] ?? "circle"} size={16} />
                  {s.label}
                </div>
              ))}
            </nav>
          </div>
        )}

        {/* Nav items — model view */}
        {showModelNav && (
          <nav className="flex flex-col gap-0.5 px-2 pt-2" aria-label="Semantic Architect navigation">
            {navItems.map((item) => {
              const active = isActive(item.href);
              return (
                <Link key={item.href} href={item.href}
                  className={`px-3 py-1.5 flex items-center gap-2.5 text-[13px] font-medium transition-colors rounded-md ${
                    active
                      ? "bg-sidenav-bg-active text-white"
                      : "text-sidenav-text-muted hover:bg-sidenav-bg-hover hover:text-sidenav-text"
                  }`}>
                  <Icon name={item.icon} size={16} filled={active} />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        )}

        {/* Spacer pushes bottom link down */}
        <div className="flex-1" />

        {/* Bottom links */}
        <div className="border-t border-sidenav-border p-2 shrink-0">
          <Link href="/models/semantic/builder"
            className={`px-3 py-1.5 flex items-center gap-2.5 text-[13px] font-medium transition-colors rounded-md ${
              isBuilderPage ? "bg-sidenav-bg-active text-white" : "text-sidenav-text-muted hover:bg-sidenav-bg-hover hover:text-sidenav-text"
            }`}>
            <Icon name="construction" size={16} />
            Builder
          </Link>
        </div>

      </div>{/* end scrollable body */}
    </aside>
  );
}
