"use client";

import { useState } from "react";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { Icon } from "@/components/ui/icon";

const mockLogs = [
  { ts: "10:23:41.001", level: "INFO", msg: "Pipeline ETL_Users_Snowflake starting..." },
  { ts: "10:23:41.045", level: "INFO", msg: "Connecting to PostgreSQL source (postgres_main)" },
  { ts: "10:23:41.230", level: "INFO", msg: "Connection established. Fetching schema..." },
  { ts: "10:23:41.450", level: "INFO", msg: "Schema validated. 22 columns detected." },
  { ts: "10:23:41.500", level: "INFO", msg: "Starting extraction: batch_size=5000" },
  { ts: "10:23:42.100", level: "INFO", msg: "Batch 1/5 extracted (5000 records)" },
  { ts: "10:23:42.800", level: "INFO", msg: "Batch 2/5 extracted (5000 records)" },
  { ts: "10:23:43.500", level: "INFO", msg: "Batch 3/5 extracted (5000 records)" },
  { ts: "10:23:44.200", level: "WARN", msg: "Batch 4/5: 12 records with null 'email' field" },
  { ts: "10:23:44.900", level: "INFO", msg: "Batch 5/5 extracted (3210 records)" },
  { ts: "10:23:45.000", level: "INFO", msg: "Extraction complete: 23,210 total records" },
  { ts: "10:23:45.100", level: "INFO", msg: "Running transform: normalize_fields" },
  { ts: "10:23:46.200", level: "INFO", msg: "Transform complete. Loading to Snowflake..." },
  { ts: "10:23:47.500", level: "INFO", msg: "Load complete. 23,210 records written." },
  { ts: "10:23:47.600", level: "INFO", msg: "Pipeline completed successfully in 6.6s" },
];

const levelColors: Record<string, string> = {
  INFO: "text-on-surface-variant",
  WARN: "text-error",
  ERROR: "text-error",
};

export default function ConsolePage() {
  const [command, setCommand] = useState("");

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">
        Pipeline Console
      </h1>

      <div className="bg-surface-container-lowest shadow-brutalist">
        {/* Log output */}
        <div className="p-4 max-h-[500px] overflow-y-auto font-mono text-[length:var(--text-body-sm)]">
          {mockLogs.map((log, i) => (
            <div key={i} className="flex gap-3 py-0.5 hover:bg-surface-container-low transition-colors">
              <span className="text-on-surface-variant shrink-0">{log.ts}</span>
              <span className={`shrink-0 w-12 ${levelColors[log.level]}`}>[{log.level}]</span>
              <span className="text-on-surface">{log.msg}</span>
            </div>
          ))}
        </div>

        {/* Command input */}
        <div className="flex items-center gap-2 border-t border-outline-variant px-4 py-3">
          <Icon name="terminal" size={18} className="text-primary" />
          <input
            type="text"
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            placeholder="Enter command..."
            className="flex-1 bg-transparent font-mono text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant focus:outline-none"
            onKeyDown={(e) => {
              if (e.key === "Enter") setCommand("");
            }}
          />
          <button
            type="button"
            onClick={() => setCommand("")}
            className="p-1.5 text-on-surface-variant hover:text-primary transition-colors"
            aria-label="Send command"
          >
            <Icon name="send" size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}
