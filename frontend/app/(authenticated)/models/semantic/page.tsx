"use client";

import { useState } from "react";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { Icon } from "@/components/ui/icon";
import { mockId } from "@/lib/mock/generators/helpers";

interface SemanticItem {
  id: string;
  name: string;
  type: "metric" | "dimension" | "measure";
  expression: string;
  dataObject: string;
  description: string;
}

const semanticItems: SemanticItem[] = [
  { id: mockId("sem"), name: "total_revenue", type: "metric", expression: "SUM(orders.amount)", dataObject: "orders", description: "Total revenue across all orders" },
  { id: mockId("sem"), name: "order_count", type: "metric", expression: "COUNT(orders.id)", dataObject: "orders", description: "Total number of orders" },
  { id: mockId("sem"), name: "avg_order_value", type: "metric", expression: "AVG(orders.amount)", dataObject: "orders", description: "Average order value" },
  { id: mockId("sem"), name: "customer_region", type: "dimension", expression: "users.region", dataObject: "users", description: "Customer geographic region" },
  { id: mockId("sem"), name: "product_category", type: "dimension", expression: "products.category", dataObject: "products", description: "Product category classification" },
  { id: mockId("sem"), name: "order_date", type: "dimension", expression: "orders.created_at", dataObject: "orders", description: "Order creation date" },
  { id: mockId("sem"), name: "revenue_sum", type: "measure", expression: "SUM(amount)", dataObject: "transactions", description: "Sum of transaction amounts" },
  { id: mockId("sem"), name: "session_duration", type: "measure", expression: "AVG(duration_ms)", dataObject: "sessions", description: "Average session duration" },
  { id: mockId("sem"), name: "conversion_rate", type: "metric", expression: "COUNT(orders.id) / COUNT(sessions.id)", dataObject: "orders", description: "Session to order conversion rate" },
  { id: mockId("sem"), name: "user_segment", type: "dimension", expression: "users.segment", dataObject: "users", description: "User segmentation tier" },
];

const typeColors: Record<string, string> = {
  metric: "bg-primary text-on-primary",
  dimension: "bg-tertiary text-on-primary",
  measure: "bg-secondary text-on-primary",
};

const typeIcons: Record<string, string> = {
  metric: "speed",
  dimension: "category",
  measure: "straighten",
};

export default function SemanticPage() {
  const [filter, setFilter] = useState<"all" | "metric" | "dimension" | "measure">("all");
  const filtered = filter === "all" ? semanticItems : semanticItems.filter((i) => i.type === filter);

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">
        Semantic Explorer
      </h1>

      {/* Filter tabs */}
      <div className="flex gap-2 mb-6">
        {(["all", "metric", "dimension", "measure"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setFilter(t)}
            className={`px-4 py-2 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest transition-colors ${
              filter === t
                ? "bg-primary text-on-primary shadow-brutalist"
                : "bg-surface-container-low text-on-surface-variant hover:text-on-surface"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Semantic items grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((item) => (
          <div key={item.id} className="bg-surface-container-lowest shadow-brutalist p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className={`px-2 py-0.5 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest ${typeColors[item.type]}`}>
                {item.type}
              </span>
              <Icon name={typeIcons[item.type]} size={18} className="text-on-surface-variant" />
            </div>
            <span className="font-headline text-[length:var(--text-title-md)] text-on-surface">
              {item.name}
            </span>
            <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
              {item.description}
            </p>
            <code className="font-mono text-[length:var(--text-label-md)] bg-surface-container-high px-2 py-1 text-on-surface">
              {item.expression}
            </code>
            <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
              Source: {item.dataObject}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
