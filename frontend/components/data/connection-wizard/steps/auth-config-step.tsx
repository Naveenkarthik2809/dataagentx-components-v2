"use client";

import { useRef, useMemo, useEffect } from "react";
import { useConnectionWizardStore } from "@/stores/connection-wizard-store";
import { useConnectionIntrospectionStore } from "@/stores/connection-introspection-store";
import { useConnectorsStore } from "@/stores/connectors-store";
import {
  DynamicFormRenderer,
  type DynamicFormRendererHandle,
} from "@/components/data/connection-wizard/dynamic-form-renderer";
import type { AuthField } from "@/lib/mock/generators/connection-wizard";

// ── AuthConfigStep ──────────────────────────────────────────────────────────

export function AuthConfigStep() {
  const selectedConnector = useConnectionWizardStore((s) => s.selectedConnector);
  const selectedAuthMethod = useConnectionWizardStore((s) => s.selectedAuthMethod);
  const storedAuthConfig = useConnectionWizardStore((s) => s.authConfig);
  const setAuthMethod = useConnectionWizardStore((s) => s.setAuthMethod);
  const setAuthConfig = useConnectionWizardStore((s) => s.setAuthConfig);

  const connectorsData = useConnectorsStore((s) => s.data);

  // Introspection store — test connection state
  const testResult = useConnectionIntrospectionStore((s) => s.testResult);
  const testLoading = useConnectionIntrospectionStore((s) => s.testLoading);
  const testError = useConnectionIntrospectionStore((s) => s.testError);

  const formRef = useRef<DynamicFormRendererHandle>(null);

  // Find the auth config from the connector's capabilities (fetched from backend)
  const authConfig = useMemo(() => {
    if (!selectedConnector) return null;
    // Match by name or id from the connectors store data
    const name = selectedConnector.name.toLowerCase();
    const connector = connectorsData.find(
      (c) =>
        c.name.toLowerCase() === name ||
        (c as unknown as { slug?: string }).slug === name ||
        name.includes(c.name.toLowerCase())
    );
    if (!connector) return null;
    const capabilities = (connector as unknown as { capabilities?: { auth_methods?: unknown[]; load_types?: unknown[] } }).capabilities;
    if (!capabilities || !capabilities.auth_methods || capabilities.auth_methods.length === 0) return null;
    return {
      connectorName: connector.name,
      authMethods: capabilities.auth_methods as Array<{
        id: string;
        name: string;
        description: string;
        fields: Array<{ name: string; label: string; type: string; required: boolean; placeholder?: string; defaultValue?: unknown; options?: unknown[] }>;
      }>,
    };
  }, [selectedConnector, connectorsData]);

  // Auto-select the first auth method if none is selected
  useEffect(() => {
    if (authConfig && authConfig.authMethods.length > 0 && !selectedAuthMethod) {
      setAuthMethod(authConfig.authMethods[0].id);
    }
  }, [authConfig, selectedAuthMethod, setAuthMethod]);

  // Get the currently active auth method
  const activeMethod = useMemo(() => {
    if (!authConfig || !selectedAuthMethod) return null;
    return (
      authConfig.authMethods.find((m) => m.id === selectedAuthMethod) ?? null
    );
  }, [authConfig, selectedAuthMethod]);

  const handleAuthMethodSelect = (methodId: string) => {
    setAuthMethod(methodId);
    // Clear previous auth config when switching methods
    setAuthConfig({});
  };

  const handleFormSubmit = (values: Record<string, unknown>) => {
    setAuthConfig(values);
  };

  // Build a stable key for the form to force remount when auth method changes
  // or when entering edit mode (editMode + connector ensures proper initialization)
  const editMode = useConnectionWizardStore((s) => s.editMode);
  const formKey = `${selectedConnector?.id ?? ""}-${selectedAuthMethod ?? ""}-${editMode ? "edit" : "new"}`;

  if (!selectedConnector) {
    return (
      <div className="p-6">
        <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant">
          Please select a connector first.
        </p>
      </div>
    );
  }

  if (!authConfig) {
    return (
      <div className="p-6">
        <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant">
          No authentication configuration found for this connector.
        </p>
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="mb-4">
        <h3 className="font-headline text-[length:var(--text-headline-sm)] font-bold text-on-surface">
          Authentication
        </h3>
        <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant mt-1">
          Configure authentication for {authConfig.connectorName}.
        </p>
      </div>

      {/* Auth method selector — shown only when multiple methods exist */}
      {authConfig.authMethods.length > 1 && (
        <div className="mb-6">
          <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-2">
            Auth Method
          </p>
          <div className="flex gap-2 flex-wrap">
            {authConfig.authMethods.map((method) => {
              const isActive = selectedAuthMethod === method.id;

              return (
                <button
                  key={method.id}
                  type="button"
                  onClick={() => handleAuthMethodSelect(method.id)}
                  className={`px-4 py-2 border-2 font-label text-[length:var(--text-label-md)] transition-colors ${
                    isActive
                      ? "border-primary bg-primary/5 text-primary"
                      : "border-outline-variant/30 bg-surface-container text-on-surface-variant hover:border-outline-variant hover:bg-surface-container-high"
                  }`}
                  aria-pressed={isActive}
                  aria-label={`Select ${method.name} authentication method`}
                >
                  {method.name}
                </button>
              );
            })}
          </div>
          {activeMethod && (
            <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant mt-2">
              {activeMethod.description}
            </p>
          )}
        </div>
      )}

      {/* Dynamic form for the selected auth method */}
      {activeMethod && (
        <DynamicFormRenderer
          key={formKey}
          ref={formRef}
          fields={activeMethod.fields as AuthField[]}
          onSubmit={handleFormSubmit}
          defaultValues={Object.keys(storedAuthConfig).length > 0 ? storedAuthConfig : undefined}
        />
      )}

      {/* Test Connection */}
      <div className="mt-4 flex items-center gap-3">
        <button
          type="button"
          onClick={() => useConnectionWizardStore.getState().testCurrentConnection()}
          disabled={testLoading}
          className="px-4 py-2 text-sm font-medium rounded-md border border-gray-300 hover:bg-gray-50 disabled:opacity-50"
        >
          {testLoading ? "Testing..." : "Test Connection"}
        </button>
        {testResult && (
          <span className={testResult.success ? "text-green-600 text-sm" : "text-red-600 text-sm"}>
            {testResult.success
              ? `✓ Connected (${testResult.latency_ms}ms)`
              : `✗ ${testResult.message}`}
          </span>
        )}
        {testError && (
          <span className="text-red-600 text-sm">✗ {testError}</span>
        )}
      </div>
    </div>
  );
}
