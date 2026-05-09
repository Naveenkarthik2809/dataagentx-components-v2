"use client";

import Link from "next/link";
import { usePathname, useSearchParams, useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { useSemanticModelStore } from "@/stores/semantic-model-store";
import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";
import { WIZARD_STEPS } from "@/lib/semantic-architect/types";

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
    <aside className="fixed top-0 left-0 bottom-0 z-40 w-[var(--sidenav-width)] flex flex-col bg-surface-container-lowest border-r border-outline-variant shadow-brutalist">
      {/* App brand */}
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
      <div className="px-4 py-4 border-b border-outline-variant/30">
        {/* <div className="w-10 h-10 bg-primary text-on-primary flex items-center justify-center font-headline font-bold text-base mb-3">
          SM
        </div> */}
        <h2 className="text-xl font-bold font-headline text-on-surface tracking-tight">
          Semantic Architect
        </h2>
        <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mt-0.5">
          Data Model Management
        </p>
        <button type="button" onClick={handleNewModel}
          className="mt-4 w-full bg-primary text-on-primary font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest py-2 hover:opacity-90 transition-opacity flex items-center justify-center gap-2">
          <Icon name="add" size={16} />
          New Model
        </button>
      </div>

      {/* Scrollable body — everything below the fixed header/branding */}
      <div className="flex-1 overflow-y-auto flex flex-col min-h-0">

        {/* Models links */}
        <div className="px-2 pt-3 pb-1 shrink-0">
          <Link href="/models/semantic"
            className={`px-4 py-2.5 flex items-center gap-3 font-label font-semibold text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
              pathname === "/models/semantic"
                ? "bg-surface-container-low text-primary border-l-4 border-primary"
                : "text-on-surface hover:bg-surface-container-low border-l-4 border-transparent"
            }`}>
            <Icon name="view_module" size={20} filled={pathname === "/models/semantic"} />
            Models
          </Link>
          <Link href="/models/semantic/run-history"
            className={`px-4 py-2.5 mt-1 flex items-center gap-3 font-label font-semibold text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
              pathname === "/models/semantic/run-history"
                ? "bg-surface-container-low text-primary border-l-4 border-primary"
                : "text-on-surface hover:bg-surface-container-low border-l-4 border-transparent"
            }`}>
            <Icon name="history" size={20} filled={pathname === "/models/semantic/run-history"} />
            Run History
          </Link>
        </div>

        {/* Selected model name — view mode */}
        {showModelNav && selectedModel && (
          <div className="px-4 py-2 border-b border-outline-variant/15 shrink-0">
            <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant mb-0.5">Selected Model</p>
            <h3 className="font-headline font-bold text-sm text-on-surface truncate">{selectedModel.name}</h3>
          </div>
        )}

        {/* Wizard mode label + step nav */}
        {showWizardNav && wizardActive && (
          <div className="border-b border-outline-variant/15 shrink-0">
            <div className="px-4 py-2">
              <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant mb-0.5">
                {wizardMode === "edit" ? "Editing Model" : "Creating Model"}
              </p>
              <h3 className="font-headline font-bold text-sm text-primary truncate">{wizardModelName}</h3>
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
                      className={`w-full text-left px-4 py-2.5 flex items-center gap-3 font-label font-semibold text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
                        isCurrentStep
                          ? "bg-surface-container-low text-primary border-l-4 border-primary"
                          : "text-on-surface border-l-4 border-transparent hover:bg-surface-container-low hover:text-primary"
                      }`}
                    >
                      <Icon name={WIZARD_STEP_ICONS[s.step] ?? "circle"} size={18} filled={isCurrentStep} />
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
          <div className="border-b border-outline-variant/15 shrink-0">
            <div className="px-4 py-2">
              <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant mb-1">
                Completed Steps
              </p>
            </div>
            <nav className="flex flex-col gap-0.5 px-2 pb-2">
              {doneSteps.map((s) => (
                <div
                  key={s.step}
                  className="px-4 py-2.5 flex items-center gap-3 font-label font-semibold text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface border-l-4 border-transparent"
                >
                  <Icon name={WIZARD_STEP_ICONS[s.step] ?? "circle"} size={18} />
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

        {/* Spacer pushes bottom link down */}
        <div className="flex-1" />

        {/* Bottom links */}
        <div className="border-t border-outline-variant/30 p-2 shrink-0">
          <Link href="/models/semantic/builder"
            className={`text-on-surface px-4 py-2.5 flex items-center gap-3 font-label font-semibold text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
              isBuilderPage ? "bg-surface-container-low text-primary" : "hover:bg-surface-container-low"
            }`}>
            <Icon name="construction" size={18} />
            Builder
          </Link>
        </div>

      </div>{/* end scrollable body */}
    </aside>
  );
}
