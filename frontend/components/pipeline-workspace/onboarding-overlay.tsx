"use client";

import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";

const steps = [
  { icon: "drag_indicator", title: "Drag & Drop", desc: "Drag nodes from the toolbar onto the canvas to build your pipeline." },
  { icon: "link", title: "Connect Nodes", desc: "Click and drag from connection points to link nodes together." },
  { icon: "touch_app", title: "Double-Click", desc: "Double-click any node to open the inspector and configure it." },
  { icon: "play_arrow", title: "Run Pipeline", desc: "Hit Run or Dry Run to execute your pipeline against Airflow." },
  { icon: "keyboard", title: "Quick Actions", desc: "Press ⌘K to open the command palette for fast navigation." },
];

export function OnboardingOverlay() {
  const { showOnboarding, setShowOnboarding } = useWorkspaceStore();

  if (!showOnboarding) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-surface/80 backdrop-blur-sm" onClick={() => setShowOnboarding(false)} />

      <div className="relative bg-surface-container-lowest border border-outline-variant shadow-brutalist w-full max-w-md p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-headline text-[length:var(--text-headline-md)] text-on-surface">Welcome to Pipeline Workspace</h2>
          <button type="button" onClick={() => setShowOnboarding(false)} className="p-1 hover:bg-surface-container-high transition-colors" aria-label="Close">
            <Icon name="close" size={18} />
          </button>
        </div>

        <p className="text-sm text-on-surface-variant mb-6">Build visual ETL pipelines with drag-and-drop. Here&apos;s how to get started:</p>

        <div className="space-y-3 mb-6">
          {steps.map((step, i) => (
            <div key={i} className="flex items-start gap-3 p-3 bg-surface-container-low border-l-2 border-primary">
              <Icon name={step.icon} size={20} className="text-primary shrink-0 mt-0.5" />
              <div>
                <span className="font-headline text-sm text-on-surface block">{step.title}</span>
                <span className="text-xs text-on-surface-variant">{step.desc}</span>
              </div>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowOnboarding(false)}
          className="w-full px-4 py-2.5 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
        >
          Get Started
        </button>
      </div>
    </div>
  );
}
