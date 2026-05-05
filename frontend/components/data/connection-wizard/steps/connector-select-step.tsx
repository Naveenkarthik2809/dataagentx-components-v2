"use client";

import { Icon } from "@/components/ui/icon";
import { useConnectorsStore } from "@/stores/connectors-store";
import { useConnectionWizardStore } from "@/stores/connection-wizard-store";
import type { Connector } from "@/lib/mock/generators/connectors";

// Material Symbols that are known to be valid — used to detect invalid icon names
const VALID_MATERIAL_ICONS = new Set([
  "database", "storage", "bolt", "ac_unit", "cloud_circle", "rocket_launch",
  "hub", "inventory_2", "cloud_upload", "swap_vert", "stream", "cloud",
  "business", "payments", "support", "api", "extension", "cable",
  "table_chart", "schema", "key", "add", "close", "check", "check_circle",
  "arrow_back", "arrow_forward", "expand_more", "chevron_right",
  "warning", "error", "search_off", "extension_off", "sync_disabled",
  "auto_awesome", "smart_toy", "view_column", "change_history",
  "download", "update", "history", "progress_activity", "account_tree",
  "lock", "sync", "visibility", "visibility_off",
]);

function isValidMaterialIcon(name: string): boolean {
  return VALID_MATERIAL_ICONS.has(name);
}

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
            const hasValidIcon = isValidMaterialIcon(connector.icon);

            return (
              <button
                key={connector.id}
                type="button"
                onClick={() => handleSelect(connector)}
                className={`flex items-center gap-4 w-full p-4 text-left border-2 transition-colors ${
                  isSelected
                    ? "border-primary bg-primary/5"
                    : "border-outline-variant/30 bg-surface-container hover:border-outline-variant hover:bg-surface-container-high"
                }`}
                aria-pressed={isSelected}
                aria-label={`Select ${connector.name} connector`}
              >
                {/* Connector Icon */}
                <div
                  className={`w-10 h-10 flex items-center justify-center shrink-0 overflow-hidden ${
                    isSelected
                      ? "bg-primary text-on-primary"
                      : "bg-surface-container-high text-on-surface-variant"
                  }`}
                >
                  {hasValidIcon ? (
                    <Icon name={connector.icon} size={20} />
                  ) : (
                    <span className="font-headline font-bold text-[11px] uppercase leading-none">
                      {connector.name.slice(0, 2)}
                    </span>
                  )}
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
