"use client";

import { useSemanticArchitectStore } from "@/lib/semantic-architect/store";
import { SchemaBrowser } from "@/components/semantic-architect/schema-browser";
import { BusinessMappingForm } from "@/components/semantic-architect/business-mapping-form";
import { GovernanceTag } from "@/components/semantic-architect/governance-tag";

export function StepMapping() {
  const mappedEntities = useSemanticArchitectStore((s) => s.mappedEntities);

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left panel — Schema Browser */}
        <div className="w-64 shrink-0 border-r border-outline-variant bg-surface">
          <SchemaBrowser />
        </div>

        {/* Main area */}
        <div className="flex-1 overflow-auto p-6">
          <BusinessMappingForm />

          {/* Mapped Business Entities */}
          <section className="mt-8">
            <h3 className="mb-3 font-label text-on-surface">
              Mapped Business Entities
            </h3>
            <div className="flex flex-col gap-2">
              {mappedEntities.map((entity) => (
                <div
                  key={entity.id}
                  className="flex items-center justify-between border border-outline-variant bg-surface-container-lowest p-3"
                >
                  <div>
                    <span className="font-label text-on-surface">
                      {entity.businessName}
                    </span>
                    <span className="ml-3 text-[length:var(--text-body-sm)] text-on-surface-variant">
                      {entity.dataType}
                    </span>
                  </div>
                  <div className="flex gap-1">
                    {entity.governanceTags.map((tag) => (
                      <GovernanceTag
                        key={tag}
                        tag={tag}
                        active
                        onToggle={() => {}}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
