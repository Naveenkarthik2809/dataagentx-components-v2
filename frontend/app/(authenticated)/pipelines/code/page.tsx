"use client";

import { useState } from "react";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { CodeEditor, type EditorLanguage } from "@/components/ui/code-editor";
import { Icon } from "@/components/ui/icon";

interface FileTab {
  name: string;
  language: EditorLanguage;
  content: string;
}

const fileTabs: FileTab[] = [
  {
    name: "transform.py",
    language: "python",
    content: `import pandas as pd

def transform(df: pd.DataFrame) -> pd.DataFrame:
    """Normalize and clean the input dataframe."""
    df = df.dropna(subset=["id", "created_at"])
    df["name"] = df["name"].str.strip().str.lower()
    df["amount"] = df["amount"].fillna(0).astype(float)
    return df

if __name__ == "__main__":
    data = pd.read_parquet("input.parquet")
    result = transform(data)
    result.to_parquet("output.parquet")
`,
  },
  {
    name: "query.sql",
    language: "sql",
    content: `SELECT
  u.id,
  u.name,
  COUNT(o.id) AS order_count,
  SUM(o.amount) AS total_spent
FROM users u
LEFT JOIN orders o ON o.user_id = u.id
WHERE u.created_at >= '2024-01-01'
GROUP BY u.id, u.name
ORDER BY total_spent DESC
LIMIT 100;
`,
  },
  {
    name: "config.yaml",
    language: "yaml",
    content: `pipeline:
  name: ETL_Users_Snowflake
  schedule: "0 */6 * * *"
  source:
    type: postgresql
    connection: postgres_main
  destination:
    type: snowflake
    schema: analytics
  transforms:
    - normalize_fields
    - deduplicate
`,
  },
];

export default function PipelineCodePage() {
  const [activeTab, setActiveTab] = useState(0);
  const [files, setFiles] = useState(fileTabs);

  const handleCodeChange = (value: string) => {
    setFiles((prev) => prev.map((f, i) => (i === activeTab ? { ...f, content: value } : f)));
  };

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">
        Code Editor
      </h1>

      <div className="bg-surface-container-lowest shadow-brutalist">
        {/* Tab bar + run button */}
        <div className="flex items-center justify-between border-b border-outline-variant px-2">
          <div className="flex">
            {files.map((file, i) => (
              <button
                key={file.name}
                type="button"
                onClick={() => setActiveTab(i)}
                className={`px-4 py-2.5 font-mono text-[length:var(--text-label-md)] transition-colors ${
                  activeTab === i
                    ? "text-primary border-b-2 border-primary"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                {file.name}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="flex items-center gap-1.5 bg-primary text-on-primary px-4 py-1.5 mr-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
          >
            <Icon name="play_arrow" size={16} />
            Run
          </button>
        </div>

        {/* Editor */}
        <CodeEditor
          value={files[activeTab].content}
          onChange={handleCodeChange}
          language={files[activeTab].language}
          height="500px"
        />
      </div>
    </div>
  );
}
