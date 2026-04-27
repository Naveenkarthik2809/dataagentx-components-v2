"use client";

import type { VersionEntry } from "@/lib/mock/generators";

interface VersionHistorySidebarProps {
  entries: VersionEntry[];
}

/** Small deterministic color from author name */
function avatarColor(name: string): string {
  const colors = [
    "bg-primary",
    "bg-tertiary",
    "bg-secondary",
    "bg-error",
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return colors[Math.abs(hash) % colors.length];
}

function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function VersionHistorySidebar({ entries }: VersionHistorySidebarProps) {
  return (
    <div className="bg-surface-container-lowest shadow-brutalist p-5">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-headline text-[length:var(--text-title-md)]">
          Version History
        </h3>
        <button className="font-label text-[length:var(--text-label-sm)] text-primary uppercase">
          VIEW ALL
        </button>
      </div>

      <div className="flex flex-col gap-4">
        {entries.map((entry, index) => (
          <div key={entry.version} className="flex gap-3">
            <div className="relative flex flex-col items-center">
              <div className="w-3 h-3 bg-primary rounded-full shrink-0" />
              {index < entries.length - 1 && (
                <div className="w-0.5 h-full bg-outline-variant" />
              )}
            </div>
            <div className="flex-1 pb-1">
              <div className="flex items-center gap-2">
                <span className="font-headline text-[length:var(--text-label-md)]">
                  V{entry.version}
                </span>
                <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                  {formatDate(entry.date)}
                </span>
              </div>
              <p className="font-body text-[length:var(--text-body-sm)] mt-1">
                {entry.description}
              </p>
              <div className="flex items-center gap-1 mt-1">
                <div
                  className={`w-5 h-5 ${avatarColor(entry.author)} rounded-full flex items-center justify-center`}
                >
                  <span className="text-on-primary text-[10px] font-label leading-none">
                    {entry.author.charAt(0).toUpperCase()}
                  </span>
                </div>
                <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                  {entry.author}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>

      <button className="w-full border-2 border-primary text-primary py-2 font-label text-[length:var(--text-label-sm)] uppercase mt-4">
        COMPARE VERSIONS
      </button>
    </div>
  );
}
