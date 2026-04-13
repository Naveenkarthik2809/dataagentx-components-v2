"use client";

import { useState } from "react";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { CodeEditor } from "@/components/ui/code-editor";
import { Icon } from "@/components/ui/icon";

const defaultCode = `SELECT
  u.id,
  u.name,
  COUNT(o.id) AS order_count,
  SUM(o.amount) AS total_spent
FROM users u
LEFT JOIN orders o ON o.user_id = u.id
GROUP BY u.id, u.name
ORDER BY total_spent DESC
LIMIT 10;`;

const mockOutput = `┌────────┬──────────────┬─────────────┬─────────────┐
│ id     │ name         │ order_count │ total_spent │
├────────┼──────────────┼─────────────┼─────────────┤
│ usr-01 │ alice        │ 47          │ 12,450.00   │
│ usr-02 │ bob          │ 38          │ 9,870.50    │
│ usr-03 │ carol        │ 31          │ 8,210.75    │
│ usr-04 │ dave         │ 28          │ 7,100.00    │
│ usr-05 │ eve          │ 22          │ 5,430.25    │
└────────┴──────────────┴─────────────┴─────────────┘

5 rows returned in 0.23s`;

const mockLogs = `[10:23:45] Parsing SQL query...
[10:23:45] Query plan generated
[10:23:45] Scanning table: users (22 rows)
[10:23:45] Scanning table: orders (24 rows)
[10:23:46] Executing JOIN operation
[10:23:46] Aggregating results
[10:23:46] Sorting by total_spent DESC
[10:23:46] Query completed successfully`;

export default function ExecutorPage() {
  const [code, setCode] = useState(defaultCode);
  const [hasRun, setHasRun] = useState(false);
  const [activeTab, setActiveTab] = useState<"results" | "logs" | "timing">("results");

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">
        Pipeline Executor
      </h1>

      {/* Editor */}
      <div className="bg-surface-container-lowest shadow-brutalist mb-4">
        <div className="flex items-center justify-between px-4 py-2 border-b border-outline-variant">
          <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
            Query Editor
          </span>
          <button
            type="button"
            onClick={() => setHasRun(true)}
            className="flex items-center gap-1.5 bg-primary text-on-primary px-4 py-1.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
          >
            <Icon name="play_arrow" size={16} />
            Run
          </button>
        </div>
        <CodeEditor value={code} onChange={setCode} language="sql" height="250px" />
      </div>

      {/* Output panel */}
      {hasRun && (
        <div className="bg-surface-container-lowest shadow-brutalist">
          <div className="flex border-b border-outline-variant">
            {(["results", "logs", "timing"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`px-4 py-2.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
                  activeTab === tab
                    ? "text-primary border-b-2 border-primary"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
          <div className="p-4">
            {activeTab === "results" && (
              <pre className="font-mono text-[length:var(--text-body-sm)] text-on-surface whitespace-pre overflow-auto">
                {mockOutput}
              </pre>
            )}
            {activeTab === "logs" && (
              <pre className="font-mono text-[length:var(--text-body-sm)] text-on-surface-variant whitespace-pre overflow-auto">
                {mockLogs}
              </pre>
            )}
            {activeTab === "timing" && (
              <div className="space-y-2">
                {[
                  { label: "Parse", value: "2ms" },
                  { label: "Plan", value: "5ms" },
                  { label: "Scan", value: "45ms" },
                  { label: "Join", value: "120ms" },
                  { label: "Aggregate", value: "35ms" },
                  { label: "Sort", value: "18ms" },
                  { label: "Total", value: "230ms" },
                ].map((t) => (
                  <div key={t.label} className="flex justify-between py-1 border-b border-outline-variant/50">
                    <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">{t.label}</span>
                    <span className="font-mono text-[length:var(--text-body-md)] text-on-surface">{t.value}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
