"use client";

import { useCallback, useMemo, useState } from "react";
import { z } from "zod";
import { type ColumnDef } from "@tanstack/react-table";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge, type StatusType } from "@/components/ui/status-badge";
import { Icon } from "@/components/ui/icon";
import { useUrlState } from "@/hooks/use-url-state";
import { rules } from "@/lib/mock/generators";
import { mockId } from "@/lib/mock/generators/helpers";

interface SampleRow {
  id: string;
  email: string;
  amount: number;
  country: string;
  status: string;
  result: "pass" | "fail" | "pending";
  matchedRule: string | null;
}

const sampleData: SampleRow[] = Array.from({ length: 24 }, (_, i) => ({
  id: mockId("sim"),
  email: i % 5 === 0 ? "" : `user${i}@example.com`,
  amount: i % 7 === 0 ? -100 : 50 + i * 23,
  country: ["US", "UK", "DE", "JP", "BR", ""][i % 6],
  status: ["active", "inactive", "pending"][i % 3],
  result: (["pass", "pass", "fail", "pending"] as SampleRow["result"][])[i % 4],
  matchedRule: i % 4 === 2 ? rules[i % rules.length].name : null,
}));

const resultMap: Record<string, StatusType> = {
  pass: "healthy",
  fail: "failed",
  pending: "pending",
};

const urlSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().default(20),
});

export default function SimulationPage() {
  const [urlState, setUrlState] = useUrlState(urlSchema);
  const [selectedRule, setSelectedRule] = useState(rules[0].id);

  const paginatedData = useMemo(() => {
    const start = (urlState.page - 1) * urlState.pageSize;
    return sampleData.slice(start, start + urlState.pageSize);
  }, [urlState.page, urlState.pageSize]);

  const columns: ColumnDef<SampleRow, unknown>[] = useMemo(
    () => [
      { accessorKey: "email", header: "Email", cell: ({ getValue }) => (getValue() as string) || <span className="text-error italic">empty</span> },
      { accessorKey: "amount", header: "Amount", cell: ({ getValue }) => `$${(getValue() as number).toLocaleString()}` },
      { accessorKey: "country", header: "Country", cell: ({ getValue }) => (getValue() as string) || <span className="text-error italic">empty</span> },
      { accessorKey: "status", header: "Status" },
      { accessorKey: "matchedRule", header: "Matched Rule", cell: ({ getValue }) => (getValue() as string) ?? "—" },
      {
        accessorKey: "result",
        header: "Result",
        cell: ({ getValue }) => {
          const r = getValue() as string;
          return <StatusBadge status={resultMap[r] ?? "pending"} label={r} />;
        },
      },
    ],
    [],
  );

  const handlePageChange = useCallback((page: number) => setUrlState({ page }), [setUrlState]);
  const handlePageSizeChange = useCallback(
    (pageSize: number) => setUrlState({ pageSize, page: 1 }),
    [setUrlState],
  );

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">
        Rule Simulation
      </h1>

      <div className="mb-6">
        <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">
          Select Rule to Simulate
        </label>
        <select
          value={selectedRule}
          onChange={(e) => setSelectedRule(e.target.value)}
          className="bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none min-w-[300px]"
        >
          {rules.map((r) => (
            <option key={r.id} value={r.id}>{r.name}</option>
          ))}
        </select>
      </div>

      <DataTable<SampleRow>
        title="Sample Data & Results"
        columns={columns}
        data={paginatedData}
        totalCount={sampleData.length}
        page={urlState.page}
        pageSize={urlState.pageSize}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
        emptyMessage="No sample data"
        emptyIcon="science"
      />
    </div>
  );
}
