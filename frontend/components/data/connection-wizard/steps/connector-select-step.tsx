"use client";

import { Icon } from "@/components/ui/icon";
import { ConnectorIcon } from "@/components/ui/connector-icon";
import { useConnectorsStore } from "@/stores/connectors-store";
import { useConnectionWizardStore } from "@/stores/connection-wizard-store";
import type { Connector } from "@/lib/mock/generators/connectors";

// ── ConnectorSelectStep ─────────────────────────────────────────────────────

export function ConnectorSelectStep() {
  const connectors = useConnectorsStore((s) => s.data);
  const selectedConnector = useConnectionWizardStore((s) => s.selectedConnector);
  const setConnector = useConnectionWizardStore((s) => s.setConnector);

  // Filter to only show installed connectors
  const installedConnectors = connectors.filter(
    (c) => c.status === "installed"
  );

  const handleSelect = (connector: Connector) => {
    setConnector(connector);
  };

  return (
    <div className="p-6">
      <div className="mb-4">
        <h3 className="font-headline text-[length:var(--text-headline-sm)] font-bold text-on-surface">
          Select a Connector
        </h3>
        <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant mt-1">
          Choose from your installed connectors to set up a new data connection.
        </p>
      </div>

      {installedConnectors.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <Icon
            name="extension_off"
            size={32}
            className="text-on-surface-variant mb-3"
          />
          <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant">
            No installed connectors found.
          </p>
          <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant mt-1">
            Install connectors from the marketplace to get started.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {installedConnectors.map((connector) => {
            const isSelected = selectedConnector?.id === connector.id;

            return (
              <button
                key={connector.id}
                type="button"
                onClick={() => handleSelect(connector)}
                className={`flex items-center gap-4 w-full p-4 text-left border transition-all rounded-xl ${
                  isSelected
                    ? "border-primary bg-primary/5 shadow-sm"
                    : "border-outline-variant/20 bg-surface-container-lowest hover:border-outline-variant/40 hover:shadow-card"
                }`}
                aria-pressed={isSelected}
                aria-label={`Select ${connector.name} connector`}
              >
                {/* Connector Icon */}
                <div
                  className={`w-10 h-10 flex items-center justify-center shrink-0 overflow-hidden rounded-lg ${
                    isSelected
                      ? "bg-primary text-on-primary"
                      : "bg-surface-container-low text-on-surface-variant"
                  }`}
                >
                  <ConnectorIcon connectorName={connector.name} size={20} className={isSelected ? "text-on-primary" : "text-primary"} />
                </div>

                {/* Connector Info */}
                <div className="flex-1 min-w-0">
                  <p
                    className={`font-label text-[length:var(--text-label-lg)] font-medium truncate ${
                      isSelected ? "text-primary" : "text-on-surface"
                    }`}
                  >
                    {connector.name}
                  </p>
                  <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant capitalize">
                    {connector.category}
                  </p>
                </div>

                {/* Selection indicator */}
                {isSelected && (
                  <div className="shrink-0">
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
