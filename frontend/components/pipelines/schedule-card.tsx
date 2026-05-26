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
  active: "bg-[#34c759]/10 text-[#34c759]",
  paused: "bg-surface-container-low text-on-surface-variant",
  disabled: "bg-error/10 text-error",
};

export function ScheduleCard({ schedule, onOpen, onDelete }: ScheduleCardProps) {
  return (
    <article className="bg-surface-container-lowest border border-outline-variant rounded-xl shadow-card hover:shadow-card-hover transition-all p-4 flex flex-col">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-9 h-9 bg-surface-container-low flex items-center justify-center shrink-0 rounded-lg border border-transparent">
          <Icon name="schedule" size={20} className="text-primary" filled />
        </div>
        <h3 className="font-headline text-[length:var(--text-title-md)] text-on-surface tracking-tight truncate flex-1 min-w-0">
          {schedule.pipelineName}
        </h3>
        <span
          className={`text-xs font-medium rounded-full px-3 py-1 shrink-0 ${statusColorMap[schedule.status] ?? ""}`}
        >
          {schedule.status}
        </span>
        <button type="button" onClick={onOpen} className="text-on-surface-variant hover:text-primary p-0.5 shrink-0 transition-colors" aria-label="View">
          <Icon name="open_in_new" size={14} />
        </button>
      </div>

      <p className="font-body text-xs text-on-surface-variant mb-4">
        <code className="font-mono bg-surface-container-high px-1.5 py-0.5">{schedule.cron}</code>
      </p>

      <div className="flex flex-col gap-1 mb-3 flex-1">
        <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
          Next: {new Date(schedule.nextRun).toLocaleString()}
        </span>
        <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
          Last: {new Date(schedule.lastRun).toLocaleDateString()}
        </span>
      </div>

      <div className="flex items-center justify-between border-t border-outline-variant pt-3 mt-auto">
        <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
          {schedule.runCount} runs
        </span>
      </div>
    </article>
  );
}
