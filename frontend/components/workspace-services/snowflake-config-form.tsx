"use client";

import { useCallback, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Icon } from "@/components/ui/icon";
import {
  useWorkspaceServicesStore,
  type WorkspaceServiceConfig,
} from "@/stores/workspace-services-store";

// ── Schema ──────────────────────────────────────────────────────────────────

const manualSchema = z.object({
  name: z.string().min(1, "Connection name is required").max(100),
  account_url: z.string().min(1, "Account URL is required").url("Must be a valid URL"),
  username: z.string().min(1, "Username is required"),
  password: z.string().min(1, "Password is required"),
  warehouse: z.string().min(1, "Warehouse is required"),
  database: z.string().optional(),
  role: z.string().optional(),
});

type ManualFormData = z.infer<typeof manualSchema>;

// ── Props ───────────────────────────────────────────────────────────────────

interface SnowflakeConfigFormProps {
  existingConfig: WorkspaceServiceConfig | null;
  onSaved: () => void;
  onCancel: () => void;
}

// ── Component ───────────────────────────────────────────────────────────────

export function SnowflakeConfigForm({
  existingConfig,
  onSaved,
  onCancel,
}: SnowflakeConfigFormProps) {
  const [authMethod, setAuthMethod] = useState<"manual" | "oauth">(
    (existingConfig?.auth_method as "manual" | "oauth") ?? "manual"
  );
  const [oauthLoading, setOauthLoading] = useState(false);
  const [validating, setValidating] = useState(false);

  const createService = useWorkspaceServicesStore((s) => s.createService);
  const updateService = useWorkspaceServicesStore((s) => s.updateService);
  const validateService = useWorkspaceServicesStore((s) => s.validateService);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ManualFormData>({
    resolver: zodResolver(manualSchema),
    defaultValues: {
      name: existingConfig?.name ?? "",
      account_url: (existingConfig?.config?.account_url as string) ?? "",
      username: (existingConfig?.config?.username as string) ?? "",
      password: "",
      warehouse: (existingConfig?.config?.warehouse as string) ?? "",
      database: (existingConfig?.config?.database as string) ?? "",
      role: (existingConfig?.config?.role as string) ?? "",
    },
  });

  // ── Manual Submit ─────────────────────────────────────────────────────────

  const onManualSubmit = useCallback(
    async (data: ManualFormData) => {
      const payload = {
        service_type: "snowflake" as const,
        name: data.name,
        auth_method: "manual" as const,
        credentials: {
          username: data.username,
          password: data.password,
        },
        config: {
          account_url: data.account_url,
          username: data.username,
          warehouse: data.warehouse,
          ...(data.database ? { database: data.database } : {}),
          ...(data.role ? { role: data.role } : {}),
        },
      };

      if (existingConfig) {
        await updateService(existingConfig.id, {
          name: payload.name,
          auth_method: payload.auth_method,
          credentials: payload.credentials,
          config: payload.config,
        });
        toast.success("Snowflake configuration updated");
      } else {
        await createService(payload);
        toast.success("Snowflake connected successfully");
      }
      onSaved();
    },
    [existingConfig, createService, updateService, onSaved]
  );

  // ── OAuth Flow ────────────────────────────────────────────────────────────

  const handleOAuth = useCallback(async () => {
    setOauthLoading(true);
    try {
      const { apiClient } = await import("@/lib/api/client");
      const res = await apiClient.post<{ redirect_url: string | null; message: string }>(
        "/workspace-services/oauth/snowflake/initiate",
        {}
      );

      if (res.success && res.data?.redirect_url) {
        window.location.href = res.data.redirect_url;
      } else {
        toast.info(res.data?.message ?? "Snowflake OAuth is not yet configured. Use manual credentials instead.");
      }
    } catch {
      toast.error("Failed to initiate Snowflake OAuth flow");
    } finally {
      setOauthLoading(false);
    }
  }, []);

  // ── Validate ──────────────────────────────────────────────────────────────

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

  return (
    <div className="max-w-xl">
      {/* Header */}
      <div className="flex items-center gap-3 mb-8">
        <div className="w-10 h-10 flex items-center justify-center bg-surface-container-high">
          <Icon name="ac_unit" size={24} className="text-[#29B5E8]" />
        </div>
        <div>
          <h2 className="font-headline text-[length:var(--text-headline-md)] font-bold text-on-surface">
            {existingConfig ? "Update Snowflake Configuration" : "Configure Snowflake"}
          </h2>
          <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
            Connect your Snowflake data warehouse for pipeline execution and schema discovery.
          </p>
        </div>
      </div>

      {/* Auth Method Toggle */}
      <div className="mb-6">
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-2 block">
          Authentication Method
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setAuthMethod("manual")}
            className={`px-4 py-2 border-2 font-label text-[length:var(--text-label-md)] transition-colors ${
              authMethod === "manual"
                ? "border-primary bg-primary/5 text-primary"
                : "border-outline-variant/30 text-on-surface-variant hover:border-outline-variant"
            }`}
            aria-pressed={authMethod === "manual"}
          >
            Manual Credentials
          </button>
          <button
            type="button"
            onClick={() => setAuthMethod("oauth")}
            className={`px-4 py-2 border-2 font-label text-[length:var(--text-label-md)] transition-colors ${
              authMethod === "oauth"
                ? "border-primary bg-primary/5 text-primary"
                : "border-outline-variant/30 text-on-surface-variant hover:border-outline-variant"
            }`}
            aria-pressed={authMethod === "oauth"}
          >
            OAuth
          </button>
        </div>
      </div>

      {/* Manual Credentials Form */}
      {authMethod === "manual" && (
        <form onSubmit={handleSubmit(onManualSubmit)} className="flex flex-col gap-5">
          <FieldGroup label="Connection Name *" error={errors.name?.message} fieldId="sf-name">
            <input
              id="sf-name"
              {...register("name")}
              placeholder="Production Snowflake"
              className="w-full bg-transparent border-b-2 border-outline py-2 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors"
            />
          </FieldGroup>

          <FieldGroup label="Account URL *" error={errors.account_url?.message} fieldId="sf-account-url">
            <input
              id="sf-account-url"
              {...register("account_url")}
              placeholder="https://your-account.snowflakecomputing.com"
              className="w-full bg-transparent border-b-2 border-outline py-2 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors"
            />
          </FieldGroup>

          <div className="grid grid-cols-2 gap-4">
            <FieldGroup label="Username *" error={errors.username?.message} fieldId="sf-username">
              <input
                id="sf-username"
                {...register("username")}
                placeholder="SNOWFLAKE_USER"
                className="w-full bg-transparent border-b-2 border-outline py-2 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors"
              />
            </FieldGroup>

            <FieldGroup label="Password *" error={errors.password?.message} fieldId="sf-password">
              <input
                id="sf-password"
                type="password"
                {...register("password")}
                placeholder={existingConfig ? "••••••••" : "Enter password"}
                className="w-full bg-transparent border-b-2 border-outline py-2 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors"
              />
            </FieldGroup>
          </div>

          <FieldGroup label="Warehouse *" error={errors.warehouse?.message} fieldId="sf-warehouse">
            <input
              id="sf-warehouse"
              {...register("warehouse")}
              placeholder="COMPUTE_WH"
              className="w-full bg-transparent border-b-2 border-outline py-2 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors"
            />
          </FieldGroup>

          <div className="grid grid-cols-2 gap-4">
            <FieldGroup label="Database" error={errors.database?.message} fieldId="sf-database">
              <input
                id="sf-database"
                {...register("database")}
                placeholder="MY_DATABASE (optional)"
                className="w-full bg-transparent border-b-2 border-outline py-2 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors"
              />
            </FieldGroup>

            <FieldGroup label="Role" error={errors.role?.message} fieldId="sf-role">
              <input
                id="sf-role"
                {...register("role")}
                placeholder="ACCOUNTADMIN (optional)"
                className="w-full bg-transparent border-b-2 border-outline py-2 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors"
              />
            </FieldGroup>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-3 pt-4">
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-6 py-3 bg-primary text-on-primary font-label text-[length:var(--text-label-md)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform disabled:opacity-50"
            >
              {isSubmitting ? "Saving…" : existingConfig ? "Update" : "Save & Connect"}
            </button>

            {existingConfig && (
              <button
                type="button"
                onClick={handleValidate}
                disabled={validating}
                className="px-4 py-2 border-2 border-outline-variant font-label text-[length:var(--text-label-md)] uppercase tracking-widest text-on-surface-variant hover:border-primary hover:text-primary transition-colors disabled:opacity-50"
              >
                {validating ? "Validating…" : "Test Connection"}
              </button>
            )}

            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 font-label text-[length:var(--text-label-md)] uppercase tracking-widest text-on-surface-variant hover:text-on-surface transition-colors"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* OAuth Flow */}
      {authMethod === "oauth" && (
        <div className="flex flex-col gap-5">
          <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant">
            Connect your Snowflake account using OAuth. This will redirect you to Snowflake to authorize access.
          </p>

          <button
            type="button"
            onClick={handleOAuth}
            disabled={oauthLoading}
            className="self-start flex items-center gap-2 px-6 py-3 bg-[#29B5E8] text-white font-label text-[length:var(--text-label-md)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform disabled:opacity-50"
          >
            <Icon name="ac_unit" size={20} className="text-white" />
            {oauthLoading ? "Connecting…" : "Connect with Snowflake"}
          </button>

          <button
            type="button"
            onClick={onCancel}
            className="self-start px-4 py-2 font-label text-[length:var(--text-label-md)] uppercase tracking-widest text-on-surface-variant hover:text-on-surface transition-colors"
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
      <label
        htmlFor={id}
        className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant"
      >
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
