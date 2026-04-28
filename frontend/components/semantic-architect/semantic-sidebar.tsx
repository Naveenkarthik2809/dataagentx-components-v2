"use client";

import Link from "next/link";
import { usePathname, useSearchParams, useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { useSemanticModelStore } from "@/stores/semantic-model-store";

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

  const idMatch = pathname.match(/\/models\/semantic\/([a-zA-Z0-9_-]+)/);
  const modelId = idMatch?.[1];
  const reservedSegments = ["builder", "tables", "mapping", "relations", "rules", "metrics", "security", "validation"];
  const isModelView = !!modelId && !reservedSegments.includes(modelId);

  const isBuilderPage = pathname.includes("/builder");
  const urlMode = searchParams.get("mode");
  const isWizardMode = (urlMode === "new" || urlMode === "edit");

  // Detect if on any wizard step page
  const wizardPaths = ["/tables", "/mapping", "/relations", "/rules", "/metrics", "/security", "/validation"];
  const isOnWizardPage = wizardPaths.some((p) => pathname === `/models/semantic${p}`);

  const showModelNav = isModelView;
  const showWizardNav = isOnWizardPage && isWizardMode;

  const baseHref = isModelView ? `/models/semantic/${modelId}` : "/models/semantic";

  const navItems = isModelView
    ? [
        { label: "Overview", icon: "dashboard", href: baseHref },
        { label: "Tables", icon: "table_chart", href: `${baseHref}/tables` },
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
          SM
        </div>
        <h2 className="text-lg font-bold font-headline text-on-surface tracking-tight">
          Semantic Architect
        </h2>
        <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mt-1">
          Data Model Management
        </p>
        <button type="button" onClick={handleNewModel}
          className="mt-6 w-full bg-primary text-on-primary font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest py-3 hover:opacity-90 transition-opacity flex items-center justify-center gap-2">
          <Icon name="add" size={18} />
          New Model
        </button>
      </div>

      {/* Models link */}
      <div className="px-2 pt-4 pb-2">
        <Link href="/models/semantic"
          className={`px-4 py-3 flex items-center gap-3 font-label font-semibold text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
            pathname === "/models/semantic"
              ? "bg-surface-container-low text-primary border-l-4 border-primary"
              : "text-on-surface hover:bg-surface-container-low border-l-4 border-transparent"
          }`}>
          <Icon name="view_module" size={20} filled={pathname === "/models/semantic"} />
          Models
        </Link>
      </div>

      {/* Selected model name — view mode */}
      {showModelNav && selectedModel && (
        <div className="px-6 py-3 border-b border-outline-variant/15">
          <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant mb-1">Selected Model</p>
          <h3 className="font-headline font-bold text-sm text-on-surface truncate">{selectedModel.name}</h3>
        </div>
      )}

      {/* Wizard mode label */}
      {showWizardNav && wizardActive && (
        <div className="px-6 py-3 border-b border-outline-variant/15">
          <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant mb-1">
            {wizardMode === "edit" ? "Editing Model" : "Creating Model"}
          </p>
          <h3 className="font-headline font-bold text-sm text-primary truncate">{wizardModelName}</h3>
        </div>
      )}

      {/* Nav items — model view */}
      {showModelNav && (
        <nav className="flex-1 flex flex-col gap-1 px-2 pt-2" aria-label="Semantic Architect navigation">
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

      {!showModelNav && <div className="flex-1" />}

      {/* Bottom links */}
      <div className="mt-auto border-t border-outline-variant/30 p-2">
        <Link href="/models/semantic/builder"
          className={`text-on-surface px-4 py-3 flex items-center gap-3 font-label font-semibold text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
            isBuilderPage ? "bg-surface-container-low text-primary" : "hover:bg-surface-container-low"
          }`}>
          <Icon name="construction" size={20} />
          Builder
        </Link>
      </div>
    </aside>
  );
}
