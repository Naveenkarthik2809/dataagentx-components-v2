"use client";

import { Icon } from "@/components/ui/icon";

export interface ScheduleEntry {
  id: string;
  pipelineName: string;
  cron: string;
  nextRun: string;
  lastRun: string;
  status: "active" | "paused" | "disabled";
  runCount: number;
}

interface ScheduleCardProps {
  schedule: ScheduleEntry;
  onOpen: () => void;
  onDelete: () => void;
}

const statusColorMap: Record<string, string> = {
  active: "bg-tertiary text-on-primary",
  paused: "bg-surface-container-high text-on-surface",
  disabled: "bg-error text-on-primary",
};

export function ScheduleCard({ schedule, onOpen, onDelete }: ScheduleCardProps) {
  return (
    <article className="bg-surface-container-lowest border border-outline-variant/30 p-8 flex flex-col shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform relative overflow-hidden group">
      <div className="absolute top-0 right-0 w-24 h-24 bg-surface-container-low -mr-4 -mt-4 rotate-12 transition-transform group-hover:rotate-45" />

      <div className="w-14 h-14 bg-surface-container-low flex items-center justify-center mb-6 border border-outline-variant/15 relative z-10">
        <Icon name="schedule" size={28} className="text-primary" filled />
      </div>

      <div className="flex items-center gap-2 mb-3 relative z-10">
        <h3 className="font-headline text-[length:var(--text-headline-md)] text-on-surface tracking-tight break-words">
          {schedule.pipelineName}
        </h3>
        <span
          className={`px-2 py-0.5 font-label text-[10px] font-bold uppercase tracking-wider shrink-0 ${statusColorMap[schedule.status] ?? ""}`}
        >
          {schedule.status}
        </span>
      </div>

      <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant mb-4 relative z-10">
        <code className="font-mono bg-surface-container-high px-1.5 py-0.5">{schedule.cron}</code>
      </p>

      <div className="flex flex-col gap-1 mb-8 flex-1 relative z-10">
        <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
          Next: {new Date(schedule.nextRun).toLocaleString()}
        </span>
        <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
          Last: {new Date(schedule.lastRun).toLocaleDateString()}
        </span>
      </div>

      <div className="flex items-center justify-between border-t border-outline-variant/15 pt-6 mt-auto relative z-10">
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
          {schedule.runCount} runs
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            className="text-on-surface-variant hover:text-error p-1 transition-colors"
            aria-label="Delete schedule"
          >
            <Icon name="delete_outline" size={18} />
          </button>
          <button
            type="button"
            onClick={onOpen}
            className="border border-outline-variant text-on-surface font-label font-bold text-[length:var(--text-label-sm)] uppercase tracking-widest px-4 py-2 hover:bg-primary hover:text-on-primary hover:border-primary transition-colors"
          >
            Open
          </button>
        </div>
      </div>
    </article>
  );
}
