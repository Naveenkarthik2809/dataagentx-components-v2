"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { useDomainModelerStore } from "@/stores/domain-modeler-store";
import { toast } from "sonner";

interface ModelStepperProps {
  modelId: string;
}

export function ModelStepper({ modelId }: ModelStepperProps) {
  const pathname = usePathname();
  const saveDraft = useDomainModelerStore((s) => s.saveDraft);
  const selectedItem = useDomainModelerStore((s) => s.selectedItem);

  const base = `/models/domain-models/${modelId}`;
  const steps = [
    { num: 1, label: "Overview", href: base },
    { num: 2, label: "Entities", href: `${base}/entities` },
    { num: 3, label: "Events", href: `${base}/events` },
    { num: 4, label: "Actions", href: `${base}/actions` },
  ];

  const currentStep = steps.findIndex((s) => {
    if (s.href === base) return pathname === base;
    return pathname.startsWith(s.href);
  }) + 1 || 1;

  const handleSave = () => {
    if (selectedItem) {
      saveDraft(selectedItem.id);
      toast.success("Changes saved successfully");
    }
  };

  return (
    <div className="flex items-center justify-between bg-surface-container-lowest border border-outline-variant/15 px-6 py-3 mb-6 shadow-brutalist">
      {/* Step indicators */}
      <div className="flex items-center gap-3">
        {steps.map((step, i) => {
          const isActive = step.num === currentStep;
          const isDone = step.num < currentStep;
          return (
            <div key={step.num} className="flex items-center gap-2">
              {i > 0 && <div className="w-6 h-px bg-outline-variant mx-1" />}
              <Link href={step.href} className="flex items-center gap-2 group">
                <span className={`w-6 h-6 flex items-center justify-center font-headline font-bold text-xs shrink-0 ${
                  isActive ? "bg-primary text-on-primary"
                    : isDone ? "bg-tertiary text-on-primary"
                    : "bg-surface-container-high text-on-surface-variant group-hover:bg-surface-dim"
                }`}>
                  {isDone ? "✓" : step.num}
                </span>
                <span className={`font-label text-[length:var(--text-label-sm)] uppercase tracking-widest whitespace-nowrap ${
                  isActive ? "text-primary font-bold" : "text-on-surface-variant group-hover:text-on-surface"
                }`}>
                  {step.label}
                </span>
              </Link>
            </div>
          );
        })}
      </div>

      {/* Save button */}
      <div className="flex items-center gap-3">
        <button type="button" onClick={handleSave}
          className="px-5 py-2 bg-primary text-on-primary font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist flex items-center gap-2">
          <Icon name="save" size={16} />
          Save
        </button>
      </div>
    </div>
  );
}
