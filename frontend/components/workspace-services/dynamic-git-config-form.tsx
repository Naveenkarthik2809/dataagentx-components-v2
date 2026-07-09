"use client";

import { useCallback, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { GitHubIcon } from "@/components/ui/brand-icons";
import {
  useGitProvidersStore,
  type GitProviderDefinition,
  type ProviderAuthMethod,
  type ProviderField,
} from "@/stores/git-providers-store";
import {
  useWorkspaceServicesStore,
  type WorkspaceServiceConfig,
} from "@/stores/workspace-services-store";

// ── Props ───────────────────────────────────────────────────────────────────

interface DynamicGitConfigFormProps {
  /** Provider key — "github" or "gitlab" */
  provider: string;
  /** Existing config (null if creating new) */
  existingConfig: WorkspaceServiceConfig | null;
  onSaved: () => void;
  onCancel: () => void;
}

// ── Icons ───────────────────────────────────────────────────────────────────

function GitLabIcon({ size = 24 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none">
      <path
        d="M22.65 14.39L12 22.13 1.35 14.39a.84.84 0 0 1-.3-.94l1.22-3.78 2.44-7.51A.42.42 0 0 1 4.82 2a.43.43 0 0 1 .58 0 .42.42 0 0 1 .11.18l2.44 7.49h8.1l2.44-7.51A.42.42 0 0 1 18.6 2a.43.43 0 0 1 .58 0 .42.42 0 0 1 .11.18l2.44 7.51L23 13.45a.84.84 0 0 1-.35.94z"
        fill="#FC6D26"
      />
    </svg>
  );
}

function ProviderIcon({ provider, size = 24 }: { provider: string; size?: number }) {
  if (provider === "github") return <GitHubIcon size={size} />;
  if (provider === "gitlab") return <GitLabIcon size={size} />;
  return null;
}

// ── Component ───────────────────────────────────────────────────────────────

export function DynamicGitConfigForm({
  provider,
  existingConfig,
  onSaved,
  onCancel,
}: DynamicGitConfigFormProps) {
  // Fetch provider definition from Zustand store (populated at login)
  const providerDef = useGitProvidersStore((s) => s.getProvider(provider));

  const [selectedAuthMethod, setSelectedAuthMethod] = useState<string>(
    existingConfig?.auth_method ?? "pat"
  );
  const [oauthLoading, setOauthLoading] = useState(false);
  const [validating, setValidating] = useState(false);

  const createService = useWorkspaceServicesStore((s) => s.createService);
  const updateService = useWorkspaceServicesStore((s) => s.updateService);
  const validateService = useWorkspaceServicesStore((s) => s.validateService);

  // Get the selected auth method definition
  const authMethodDef = useMemo<ProviderAuthMethod | undefined>(
    () => providerDef?.auth_methods.find((m) => m.id === selectedAuthMethod),
    [providerDef, selectedAuthMethod]
  );

  // Build default values from existing config
  const defaultValues = useMemo(() => {
    const defaults: Record<string, string> = {};
    if (authMethodDef) {
      for (const field of authMethodDef.fields) {
        if (field.type === "password") {
          defaults[field.name] = ""; // Never pre-fill passwords
        } else if (field.name === "name") {
          defaults[field.name] = existingConfig?.name ?? "";
        } else {
          defaults[field.name] = (existingConfig?.config?.[field.name] as string) ?? "";
        }
      }
    }
    return defaults;
  }, [authMethodDef, existingConfig]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues });

  // ── Submit ──────────────────────────────────────────────────────────────

  const onSubmit = useCallback(
    async (data: Record<string, string>) => {
      if (!authMethodDef) return;

      // Separate credentials (password fields) from config (everything else)
      const credentials: Record<string, string> = {};
      const config: Record<string, string> = {};
      let connectionName = "";

      for (const field of authMethodDef.fields) {
        const value = data[field.name];
        if (!value) continue;

        if (field.name === "name") {
          connectionName = value;
        } else if (field.type === "password") {
          credentials[field.name] = value;
        } else {
          config[field.name] = value;
        }
      }

      // Validate required fields
      const missingRequired = authMethodDef.fields
        .filter((f) => f.required && !data[f.name])
        .map((f) => f.label);

      if (missingRequired.length > 0) {
        toast.error(`Missing required fields: ${missingRequired.join(", ")}`);
        return;
      }

      const payload = {
        service_type: provider as "github" | "gitlab" | "snowflake",
        name: connectionName || `${providerDef?.display_name ?? provider} Connection`,
        auth_method: selectedAuthMethod as "oauth" | "manual" | "pat",
        credentials,
        config,
      };

      try {
        if (existingConfig) {
          await updateService(existingConfig.id, {
            name: payload.name,
            auth_method: payload.auth_method,
            credentials: payload.credentials,
            config: payload.config,
          });
          toast.success(`${providerDef?.display_name ?? provider} configuration updated`);
        } else {
          await createService(payload);
          toast.success(`${providerDef?.display_name ?? provider} connected successfully`);
        }
        onSaved();
      } catch {
        toast.error("Failed to save configuration");
      }
    },
    [authMethodDef, provider, providerDef, selectedAuthMethod, existingConfig, createService, updateService, onSaved]
  );

  // ── OAuth Flow ──────────────────────────────────────────────────────────

  const handleOAuth = useCallback(async () => {
    setOauthLoading(true);
    try {
      const { apiClient } = await import("@/lib/api/client");
      const res = await apiClient.post<{ redirect_url: string | null; message: string }>(
        `/workspace-services/${provider}/oauth/initiate`,
        {}
      );

      if (res.success && res.data?.redirect_url) {
        window.location.href = res.data.redirect_url;
      } else {
        toast.info(
          res.data?.message ??
            `${providerDef?.display_name ?? provider} OAuth is not yet configured. Use a Personal Access Token instead.`
        );
      }
    } catch {
      toast.error(`Failed to initiate ${providerDef?.display_name ?? provider} OAuth flow`);
    } finally {
      setOauthLoading(false);
    }
  }, [provider, providerDef]);

  // ── Validate ────────────────────────────────────────────────────────────

  const handleValidate = useCallback(async () => {
    if (!existingConfig) return;
    setValidating(true);
    try {
      await validateService(existingConfig.id);
      toast.success("Connection validated successfully");
    } catch {
      toast.error("Validation failed");
    } finally {
      setValidating(false);
    }
  }, [existingConfig, validateService]);

  // ── Loading / Error States ──────────────────────────────────────────────

  if (!providerDef) {
    return (
      <div className="max-w-xl p-8 text-center">
        <p className="text-on-surface-variant">
          Provider definition not found for &quot;{provider}&quot;. Please reload the page.
        </p>
        <button
          type="button"
          onClick={onCancel}
          className="mt-4 px-4 py-2 text-primary font-medium hover:bg-surface-container-low rounded-lg"
        >
          Go Back
        </button>
      </div>
    );
  }

  // ── Render ──────────────────────────────────────────────────────────────

  return (
    <div className="max-w-xl">
      {/* Header */}
      <div className="flex items-center gap-3 mb-8">
        <div className="w-10 h-10 flex items-center justify-center bg-surface-container-high">
          <ProviderIcon provider={provider} size={24} />
        </div>
        <div>
          <h2 className="font-headline text-[length:var(--text-headline-md)] font-bold text-on-surface">
            {existingConfig ? `Update ${providerDef.display_name} Configuration` : `Configure ${providerDef.display_name}`}
          </h2>
          <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
            {providerDef.description}
          </p>
        </div>
      </div>

      {/* Auth Method Toggle */}
      {providerDef.auth_methods.length > 1 && (
        <div className="mb-6">
          <span className="text-sm font-medium text-on-surface mb-2 block">
            Authentication Method
          </span>
          <div className="flex gap-2">
            {providerDef.auth_methods.map((method) => (
              <button
                key={method.id}
                type="button"
                onClick={() => setSelectedAuthMethod(method.id)}
                className={`px-4 py-2 border-2 font-label text-[length:var(--text-label-md)] transition-colors ${
                  selectedAuthMethod === method.id
                    ? "border-primary bg-primary/5 text-primary"
                    : "border-outline-variant/30 text-on-surface-variant hover:border-outline-variant"
                }`}
                aria-pressed={selectedAuthMethod === method.id}
              >
                {method.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Dynamic PAT/Token Form (auth methods with fields) */}
      {authMethodDef && authMethodDef.fields.length > 0 && (
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
          {authMethodDef.fields.map((field) => (
            <FieldGroup
              key={field.name}
              label={`${field.label}${field.required ? " *" : ""}`}
              error={errors[field.name]?.message as string | undefined}
              fieldId={`${provider}-${field.name}`}
            >
              <input
                id={`${provider}-${field.name}`}
                type={field.type === "password" ? "password" : "text"}
                {...register(field.name, {
                  required: field.required ? `${field.label} is required` : false,
                })}
                placeholder={
                  field.type === "password" && existingConfig
                    ? "••••••••••••••••"
                    : field.placeholder ?? ""
                }
                className={`w-full rounded-lg border border-outline-variant bg-surface px-4 py-3 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors ${
                  field.type === "password" ? "font-mono" : ""
                }`}
              />
              {field.help && (
                <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant mt-1">
                  {field.help}
                </p>
              )}
            </FieldGroup>
          ))}

          {/* Actions */}
          <div className="flex items-center gap-3 pt-4">
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-6 py-3 bg-primary text-on-primary font-label text-[length:var(--text-label-md)] font-medium rounded-full shadow-card hover:shadow-lg transition-all disabled:opacity-50"
            >
              {isSubmitting ? "Saving…" : existingConfig ? "Update" : "Save & Connect"}
            </button>

            {existingConfig && (
              <button
                type="button"
                onClick={handleValidate}
                disabled={validating}
                className="px-4 py-2 font-label text-[length:var(--text-label-md)] text-primary font-medium hover:bg-surface-container-low rounded-lg transition-colors disabled:opacity-50"
              >
                {validating ? "Validating…" : "Test Connection"}
              </button>
            )}

            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 font-label text-[length:var(--text-label-md)] text-primary font-medium hover:bg-surface-container-low rounded-lg transition-colors"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* OAuth Flow (auth methods without fields) */}
      {authMethodDef && authMethodDef.fields.length === 0 && (
        <div className="flex flex-col gap-5">
          <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant">
            {authMethodDef.description}
          </p>

          <button
            type="button"
            onClick={handleOAuth}
            disabled={oauthLoading}
            className={`self-start flex items-center gap-2 px-6 py-3 text-white font-label text-[length:var(--text-label-md)] font-medium rounded-lg shadow-card hover:shadow-lg transition-all disabled:opacity-50 ${
              provider === "gitlab" ? "bg-[#FC6D26]" : "bg-[#24292f]"
            }`}
          >
            <ProviderIcon provider={provider} size={20} />
            {oauthLoading ? "Connecting…" : `Connect with ${providerDef.display_name}`}
          </button>

          <button
            type="button"
            onClick={onCancel}
            className="self-start px-4 py-2 font-label text-[length:var(--text-label-md)] text-on-surface-variant hover:text-on-surface transition-colors"
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}

// ── Field Group ─────────────────────────────────────────────────────────────

function FieldGroup({
  label,
  error,
  children,
  fieldId,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
  fieldId?: string;
}) {
  const id = fieldId ?? label.toLowerCase().replace(/\s+/g, "-");
  const errorId = `${id}-error`;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-on-surface mb-1.5">
        {label}
      </label>
      {children}
      {error && (
        <span id={errorId} role="alert" className="font-label text-[length:var(--text-label-sm)] text-error">
          {error}
        </span>
      )}
    </div>
  );
}
