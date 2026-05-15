"use client";

import { useMemo } from "react";
import { Icon } from "@/components/ui/icon";
import { ConnectorIcon } from "@/components/ui/connector-icon";
import { useConnectionWizardStore } from "@/stores/connection-wizard-store";
import { useConnectionIntrospectionStore } from "@/stores/connection-introspection-store";
import { connectorAuthConfigs } from "@/lib/mock/generators/connection-wizard";

// ── ReviewSubmitStep ────────────────────────────────────────────────────────

export function ReviewSubmitStep() {
  const selectedConnector = useConnectionWizardStore(
    (s) => s.selectedConnector
  );
  const selectedAuthMethod = useConnectionWizardStore(
    (s) => s.selectedAuthMethod
  );
  const authConfig = useConnectionWizardStore((s) => s.authConfig);
  const selectedTables = useConnectionWizardStore((s) => s.selectedTables);
  const submitting = useConnectionWizardStore((s) => s.submitting);
  // Use introspection store (populated in step 2) to resolve table names
  const fullMetadata = useConnectionIntrospectionStore((s) => s.fullMetadata);
  const submitError = useConnectionWizardStore((s) => s.submitError);
  const connectionName = useConnectionWizardStore((s) => s.connectionName);
  const setConnectionName = useConnectionWizardStore((s) => s.setConnectionName);

  // Resolve auth method name from config
  const authMethodName = useMemo(() => {
    if (!selectedConnector || !selectedAuthMethod) return "Not configured";
    const connectorName = selectedConnector.name.toLowerCase();
    const config = connectorAuthConfigs.find(
      (c) => c.connectorName.toLowerCase() === connectorName || c.connectorId === connectorName
    );
    const method = config?.authMethods.find(
      (m) => m.id === selectedAuthMethod
    );
    return method?.name ?? selectedAuthMethod;
  }, [selectedConnector, selectedAuthMethod]);

  // Resolve selected table names from introspection full metadata
  const selectedTableNames = useMemo(() => {
    if (!fullMetadata?.schemas) return selectedTables; // fallback to raw IDs
    const names: string[] = [];
    for (const schema of fullMetadata.schemas) {
      for (const table of schema.tables) {
        const tableId = `${schema.schema_name}.${table.table_name}`;
        if (selectedTables.includes(tableId)) {
          names.push(tableId);
        }
      }
    }
    // If nothing matched (e.g. edit mode with pre-existing IDs), fall back to raw IDs
    return names.length > 0 ? names : selectedTables;
  }, [fullMetadata, selectedTables]);

  // Resolve auth config display values (mask passwords)
  const authConfigDisplay = useMemo(() => {
    if (!selectedConnector || !authConfig || Object.keys(authConfig).length === 0) return [];
    const connectorName = selectedConnector.name.toLowerCase();
    const config = connectorAuthConfigs.find(
      (c) => c.connectorName.toLowerCase() === connectorName || c.connectorId === connectorName
    );
    const method = config?.authMethods.find(
      (m) => m.id === selectedAuthMethod
    );
    if (!method) return [];

    return method.fields.map((field) => {
      const value = authConfig[field.name];
      const displayValue = field.type === "password" && value
        ? "••••••••"
        : String(value ?? "—");
      return { label: field.label, value: displayValue };
    });
  }, [selectedConnector, selectedAuthMethod, authConfig]);

  return (
    <div className="p-6">
      <div className="mb-6">
        <h3 className="font-headline text-[length:var(--text-headline-sm)] font-bold text-on-surface">
          Review Connection
        </h3>
        <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant mt-1">
          Review your configuration before submitting.
        </p>
      </div>

      {/* Connection Name */}
      <div className="mb-6">
        <label
          htmlFor="connection-name"
          className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1"
        >
          Connection Name <span className="text-error">*</span>
        </label>
        <input
          id="connection-name"
          type="text"
          value={connectionName}
          onChange={(e) => setConnectionName(e.target.value)}
          placeholder={`${selectedConnector?.name ?? ""} Connection`}
          className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
        />
      </div>

      {/* Error Banner */}
      {submitError && (
        <div
          className="mb-4 p-3 bg-error/10 border-2 border-error text-error font-body text-[length:var(--text-body-sm)]"
          role="alert"
        >
          <div className="flex items-center gap-2">
            <Icon name="error" size={18} className="text-error shrink-0" />
            <span>{submitError}</span>
          </div>
        </div>
      )}

      {/* Summary Sections */}
      <div className="space-y-4">
        {/* Connector */}
        <SummarySection icon="extension" label="Connector">
          {selectedConnector ? (
            <div className="flex items-center gap-2">
              <ConnectorIcon
                connectorName={selectedConnector.name}
                size={18}
                className="text-on-surface-variant"
              />
              <span className="font-label text-[length:var(--text-label-lg)] text-on-surface">
                {selectedConnector.name}
              </span>
            </div>
          ) : (
            <span className="text-on-surface-variant">Not selected</span>
          )}
        </SummarySection>

        {/* Auth Method */}
        <SummarySection icon="lock" label="Authentication">
          <div>
            <span className="font-label text-[length:var(--text-label-lg)] text-on-surface">
              {authMethodName}
            </span>
            {authConfigDisplay.length > 0 && (
              <ul className="mt-1 space-y-0.5">
                {authConfigDisplay.map((item) => (
                  <li
                    key={item.label}
                    className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant pl-2"
                  >
                    <span className="text-on-surface-variant/70">{item.label}:</span>{" "}
                    <span className="text-on-surface">{item.value}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </SummarySection>

        {/* Tables */}
        <SummarySection icon="table_chart" label="Tables">
          <div>
            <span className="font-label text-[length:var(--text-label-lg)] text-on-surface">
              {selectedTableNames.length} table
              {selectedTableNames.length !== 1 ? "s" : ""} selected
            </span>
            {selectedTableNames.length > 0 && (
              <ul className="mt-1 space-y-0.5">
                {selectedTableNames.map((name) => (
                  <li
                    key={name}
                    className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant pl-2"
                  >
                    {name}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </SummarySection>
      </div>

      {/* Submitting indicator */}
      {submitting && (
        <div className="mt-6 flex items-center gap-2 text-on-surface-variant">
          <Icon name="progress_activity" size={18} className="animate-spin" />
          <span className="font-body text-[length:var(--text-body-sm)]">
            {connectionName ? `Saving "${connectionName}"...` : "Creating connection..."}
          </span>
        </div>
      )}
    </div>
  );
}

// ── SummarySection ──────────────────────────────────────────────────────────

interface SummarySectionProps {
  icon: string;
  label: string;
  children: React.ReactNode;
}

function SummarySection({ icon, label, children }: SummarySectionProps) {
  return (
    <div className="flex gap-3 p-3 border-2 border-outline-variant/30 bg-surface-container">
      <div className="w-8 h-8 flex items-center justify-center shrink-0 bg-surface-container-high">
        <Icon name={icon} size={18} className="text-on-surface-variant" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant uppercase tracking-wide mb-1">
          {label}
        </p>
        {children}
      </div>
    </div>
  );
}
