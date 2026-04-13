"use client";

import { useState } from "react";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { Icon } from "@/components/ui/icon";

type OutputLang = "sql" | "python" | "yaml";

const generatedCode: Record<OutputLang, string> = {
  sql: `-- Auto-generated pipeline SQL
CREATE TABLE staging.users_normalized AS
SELECT
  id,
  LOWER(TRIM(name)) AS name,
  COALESCE(amount, 0) AS amount,
  created_at
FROM raw.users
WHERE id IS NOT NULL
  AND created_at IS NOT NULL;`,
  python: `# Auto-generated pipeline Python
import pandas as pd

def run_pipeline():
    df = pd.read_sql("SELECT * FROM raw.users", conn)
    df = df.dropna(subset=["id", "created_at"])
    df["name"] = df["name"].str.strip().str.lower()
    df["amount"] = df["amount"].fillna(0)
    df.to_sql("users_normalized", conn, schema="staging")`,
  yaml: `# Auto-generated pipeline config
pipeline:
  name: users_normalization
  source:
    table: raw.users
    filter: "id IS NOT NULL"
  transforms:
    - type: clean
      fields: [name, amount]
    - type: normalize
      target: staging.users_normalized`,
};

const configSteps = [
  { label: "Source", value: "PostgreSQL — raw.users" },
  { label: "Filter", value: "Remove null IDs" },
  { label: "Transform", value: "Normalize name, fill amount" },
  { label: "Destination", value: "Snowflake — staging.users_normalized" },
];

export default function SerializerPage() {
  const [language, setLanguage] = useState<OutputLang>("sql");

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">
        Pipeline Serializer
      </h1>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Left: visual config */}
        <div className="bg-surface-container-lowest shadow-brutalist p-6">
          <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
            Pipeline Config
          </h2>
          <div className="space-y-3">
            {configSteps.map((step, i) => (
              <div key={step.label} className="flex items-start gap-3 p-3 bg-surface-container-low">
                <span className="flex items-center justify-center w-6 h-6 bg-primary text-on-primary font-label text-[length:var(--text-label-sm)]">
                  {i + 1}
                </span>
                <div>
                  <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">{step.label}</span>
                  <p className="font-body text-[length:var(--text-body-md)] text-on-surface">{step.value}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: generated code */}
        <div className="bg-surface-container-lowest shadow-brutalist p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface">
              Generated Code
            </h2>
            <div className="flex gap-1">
              {(["sql", "python", "yaml"] as const).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setLanguage(lang)}
                  className={`px-3 py-1 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
                    language === lang
                      ? "bg-primary text-on-primary"
                      : "bg-surface-container-low text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  {lang}
                </button>
              ))}
            </div>
          </div>
          <pre className="bg-surface-container p-4 font-mono text-[length:var(--text-body-sm)] text-on-surface overflow-auto max-h-[400px] whitespace-pre-wrap">
            {generatedCode[language]}
          </pre>
          <button
            type="button"
            className="mt-3 flex items-center gap-1.5 text-on-surface-variant hover:text-primary transition-colors font-label text-[length:var(--text-label-sm)] uppercase tracking-widest"
          >
            <Icon name="content_copy" size={16} />
            Copy to clipboard
          </button>
        </div>
      </div>
    </div>
  );
}
