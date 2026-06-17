"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { useConnectionWizardStore, TOTAL_STEPS, type WizardStep, _connectorSupportsSchemaDiscovery } from "@/stores/connection-wizard-store";
import { useCopilotState } from "@/components/layout/app-shell";
import { useProjectNavigatorStore } from "@/stores/project-navigator-store";
import { useCreateProjectStore } from "@/stores/create-project-store";
import { StepIndicator } from "./step-indicator";
import { NavigationControls } from "./navigation-controls";
import { ConnectorSelectStep } from "./steps/connector-select-step";
import { AuthConfigStep } from "./steps/auth-config-step";
import { SchemaDiscoveryStep } from "./steps/schema-discovery-step";
import { ReviewSubmitStep } from "./steps/review-submit-step";

// ── Resize Constants ────────────────────────────────────────────────────────

const MIN_WIDTH = 380;
const VIEWPORT_MARGIN = 60;
const RIGHT_BAR_COLLAPSED = "3rem";
const RIGHT_BAR_EXPANDED = "var(--copilot-width)";

// ── Step Labels ─────────────────────────────────────────────────────────────

const STEP_LABELS: { label: string }[] = [
  { label: "Select Connector" },
  { label: "Configure Auth" },
  { label: "Discover Schema" },
  { label: "Review & Submit" },
];

// ── Props ───────────────────────────────────────────────────────────────────

interface ConnectionWizardPanelProps {
  open: boolean;
  onClose: () => void;
}

// ── Step Content ────────────────────────────────────────────────────────────

function StepContent({ step }: { step: WizardStep }) {
  switch (step) {
    case 1:
      return <ConnectorSelectStep />;
    case 2:
      return <AuthConfigStep />;
    case 3:
      return <SchemaDiscoveryStep />;
    case 4:
      return <ReviewSubmitStep />;
    default: {
      const label = STEP_LABELS[step - 1]?.label ?? "Unknown Step";
      return (
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="text-center">
            <div className="w-16 h-16 bg-surface-container-high rounded-xl flex items-center justify-center mx-auto mb-4">
              <span className="font-headline text-2xl font-bold text-on-surface-variant">
                {step}
              </span>
            </div>
            <p className="text-sm font-medium text-on-surface-variant">
              {label}
            </p>
            <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant mt-2">
              Step content will be implemented here.
            </p>
          </div>
        </div>
      );
    }
  }
}

// ── Panel Component ─────────────────────────────────────────────────────────

export function ConnectionWizardPanel({ open, onClose }: ConnectionWizardPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const isResizingRef = useRef(false);

  const [width, setWidth] = useState(() =>
    typeof window !== "undefined" ? Math.round(window.innerWidth * 0.5) : 540
  );

  // Determine right bar offset based on copilot/navigator/create-project state
  const { collapsed: copilotCollapsed } = useCopilotState();
  const navigatorIsOpen = useProjectNavigatorStore((s) => s.isOpen);
  const createProjectIsOpen = useCreateProjectStore((s) => s.isOpen);
  const rightOffset = copilotCollapsed && !navigatorIsOpen && !createProjectIsOpen
    ? RIGHT_BAR_COLLAPSED
    : RIGHT_BAR_EXPANDED;

  const currentStep = useConnectionWizardStore((s) => s.currentStep);
  const submitting = useConnectionWizardStore((s) => s.submitting);
  const editMode = useConnectionWizardStore((s) => s.editMode);
  const nextStep = useConnectionWizardStore((s) => s.nextStep);
  const prevStep = useConnectionWizardStore((s) => s.prevStep);
  const submit = useConnectionWizardStore((s) => s.submit);

  // Subscribe to the state that canProceed depends on so the component re-renders
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const selectedConnector = useConnectionWizardStore((s) => s.selectedConnector);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const selectedAuthMethod = useConnectionWizardStore((s) => s.selectedAuthMethod);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const selectedTables = useConnectionWizardStore((s) => s.selectedTables);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const authConfig = useConnectionWizardStore((s) => s.authConfig);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const connectionName = useConnectionWizardStore((s) => s.connectionName);
  const canProceedFn = useConnectionWizardStore((s) => s.canProceed);
  const canProceedValue = canProceedFn();

  // In edit mode skip step 1; shift display index accordingly
  const minStep = editMode ? 2 : 1;
  const visibleStepLabels = editMode ? STEP_LABELS.slice(1) : STEP_LABELS;
  const displayStep = currentStep - (minStep - 1);

  // Detect if the selected connector skips schema discovery (e.g. SMTP)
  const supportsSchemaDiscovery = _connectorSupportsSchemaDiscovery(selectedConnector);

  const steps = visibleStepLabels.map((s, i) => {
    const stepNum = i + 1; // 1-based within visible steps
    // Step 3 in the full list = "Discover Schema" = index 2 (0-based) in full, index 1 in edit mode
    const isSchemaStep = s.label === "Discover Schema";
    const skipped = isSchemaStep && !supportsSchemaDiscovery;
    return {
      label: s.label,
      completed: stepNum < displayStep || skipped,
      skipped,
    };
  });

  // ── Resize logic ────────────────────────────────────────────────────────

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    isResizingRef.current = true;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
  }, []);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizingRef.current) return;
      const maxWidth = window.innerWidth - VIEWPORT_MARGIN;
      const newWidth = window.innerWidth - e.clientX;
      setWidth(Math.max(MIN_WIDTH, Math.min(maxWidth, newWidth)));
    };

    const handleMouseUp = () => {
      if (!isResizingRef.current) return;
      isResizingRef.current = false;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };

    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);
    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };
  }, []);

  // Focus management and keyboard handling
  useEffect(() => {
    if (!open) return;

    previousFocusRef.current = document.activeElement as HTMLElement;
    closeBtnRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === "Tab" && panelRef.current) {
        const focusable = panelRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        );
        if (focusable.length === 0) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [open, onClose]);

  return (
    <>
      {/* Backdrop overlay */}
      <div
        className={`fixed inset-0 z-[100] bg-scrim/40 transition-opacity duration-300 ${
          open ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Sliding panel */}
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="New Connection Wizard"
        style={{ width: `${width}px`, maxWidth: `calc(100vw - ${VIEWPORT_MARGIN}px)`, right: rightOffset }}
        className={`fixed top-[var(--topbar-height)] bottom-0 z-[101] bg-surface-container-lowest border-l border-outline-variant shadow-[-4px_0_24px_rgba(0,0,0,0.08)] rounded-l-xl flex flex-col transition-[transform,right] duration-300 ease-out ${
          open ? "translate-x-0" : "translate-x-full"
        }`}
      >
        {/* Resize handle */}
        <div
          onMouseDown={handleMouseDown}
          className="absolute top-0 left-0 bottom-0 w-1.5 cursor-col-resize z-10 group hover:bg-primary/20 active:bg-primary/30 transition-colors"
          aria-label="Resize panel"
          role="separator"
          aria-orientation="vertical"
        >
          <div className="absolute top-1/2 left-0.5 -translate-y-1/2 w-0.5 h-8 bg-outline-variant/50 group-hover:bg-primary transition-colors" />
        </div>
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-outline-variant shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-primary/10 text-primary flex items-center justify-center rounded-lg">
              <Icon name="cable" size={18} />
            </div>
            <h2 className="font-headline text-[length:var(--text-headline-md)] font-bold text-on-surface">
              {editMode ? "Edit Connection" : "New Connection"}
            </h2>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={() => {
              onClose();
              useConnectionWizardStore.getState().resetWizard();
            }}
            className="p-1.5 rounded-lg text-on-surface-variant hover:text-error hover:bg-error/5 transition-colors"
            aria-label="Close wizard"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        {/* Step Indicator */}
        <div className="px-6 py-3 border-b border-outline-variant shrink-0">
          <StepIndicator
            currentStep={displayStep}
            totalSteps={visibleStepLabels.length}
            steps={steps}
            compact={width < 480}
          />
        </div>

        {/* Dynamic Step Content — scrollable */}
        <div className="flex-1 overflow-y-auto">
          <StepContent step={currentStep} />
        </div>

        {/* Navigation Controls */}
        <div className="px-6 py-4 border-t border-outline-variant shrink-0">
          <NavigationControls
            canGoBack={currentStep > minStep}
            canGoNext={canProceedValue}
            isLastStep={currentStep === TOTAL_STEPS}
            onBack={prevStep}
            onNext={nextStep}
            onSubmit={submit}
          />
        </div>
      </div>
    </>
  );
}
