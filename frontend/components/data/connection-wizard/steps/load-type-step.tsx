"use client";

import { Icon } from "@/components/ui/icon";
import { connectorLoadTypes } from "@/lib/mock/generators/connection-wizard";
import { useConnectionWizardStore } from "@/stores/connection-wizard-store";

// ── LoadTypeStep ────────────────────────────────────────────────────────────

export function LoadTypeStep() {
  const selectedConnector = useConnectionWizardStore(
    (s) => s.selectedConnector
  );
  const selectedLoadType = useConnectionWizardStore(
    (s) => s.selectedLoadType
  );
  const setLoadType = useConnectionWizardStore((s) => s.setLoadType);

  // Find load types for the selected connector (flexible name matching)
  const connectorName = selectedConnector?.name.toLowerCase() ?? "";
  const connectorConfig = connectorLoadTypes.find(
    (c) => c.connectorId === connectorName || connectorName.includes(c.connectorId) || c.connectorId === selectedConnector?.id
  );
  const loadTypes = connectorConfig?.loadTypes ?? [];

  return (
    <div className="p-6">
      <div className="mb-4">
        <h3 className="font-headline text-[length:var(--text-headline-sm)] font-bold text-on-surface">
          Select Load Type
        </h3>
        <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant mt-1">
          Choose how data should be extracted from the source connector.
        </p>
      </div>

      {loadTypes.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <Icon
            name="sync_disabled"
            size={32}
            className="text-on-surface-variant mb-3"
          />
          <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant">
            No load types available for this connector.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {loadTypes.map((loadType) => {
            const isSelected = selectedLoadType?.id === loadType.id;

            return (
              <button
                key={loadType.id}
                type="button"
                onClick={() => setLoadType(loadType)}
                className={`flex items-start gap-4 w-full p-4 text-left border-2 transition-colors ${
                  isSelected
                    ? "border-primary bg-primary/5"
                    : "border-outline-variant/30 bg-surface-container hover:border-outline-variant hover:bg-surface-container-high"
                }`}
                aria-pressed={isSelected}
                aria-label={`Select ${loadType.name} load type`}
              >
                {/* Load Type Icon */}
                <div
                  className={`w-10 h-10 flex items-center justify-center shrink-0 ${
                    isSelected
                      ? "bg-primary text-on-primary"
                      : "bg-surface-container-high text-on-surface-variant"
                  }`}
                >
                  <Icon name={loadType.icon} size={20} />
                </div>

                {/* Load Type Info */}
                <div className="flex-1 min-w-0">
                  <p
                    className={`font-label text-[length:var(--text-label-lg)] font-medium ${
                      isSelected ? "text-primary" : "text-on-surface"
                    }`}
                  >
                    {loadType.name}
                  </p>
                  <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant mt-1">
                    {loadType.description}
                  </p>
                </div>

                {/* Selection indicator */}
                {isSelected && (
                  <div className="shrink-0 mt-1">
                    <Icon
                      name="check_circle"
                      filled
                      size={20}
                      className="text-primary"
                    />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
