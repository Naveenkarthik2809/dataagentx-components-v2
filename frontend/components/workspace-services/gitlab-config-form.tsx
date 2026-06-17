"use client";

import { useCallback, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import {
  useWorkspaceServicesStore,
  type WorkspaceServiceConfig,
} from "@/stores/workspace-services-store";

// ── Schema ──────────────────────────────────────────────────────────────────

const patSchema = z.object({
  name: z.string().min(1, "Connection name is required").max(100),
  token: z.string().min(1, "Personal Access Token is required"),
  username: z.string().optional(),
  group: z.string().optional(),
  base_url: z.string().optional(),
});

type PatFormData = z.infer<typeof patSchema>;

// ── Props ───────────────────────────────────────────────────────────────────

interface GitLabConfigFormProps {
  existingConfig: WorkspaceServiceConfig | null;
  onSaved: () => void;
  onCancel: () => void;
}

// ── Component ───────────────────────────────────────────────────────────────

export function GitLabConfigForm({
  existingConfig,
  onSaved,
  onCancel,
}: GitLabConfigFormProps) {
  const [authMethod, setAuthMethod] = useState<"pat" | "oauth">(
    (existingConfig?.auth_method as "pat" | "oauth") ?? "pat"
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
  } = useForm<PatFormData>({
    resolver: zodResolver(patSchema),
    defaultValues: {
      name: existingConfig?.name ?? "",
      token: "",
      username: (existingConfig?.config?.username as string) ?? "",
      group: (existingConfig?.config?.group as string) ?? "",
      base_url: (existingConfig?.config?.base_url as string) ?? "",
    },
  });

  // ── PAT Submit ────────────────────────────────────────────────────────────

  const onPatSubmit = useCallback(
    async (data: PatFormData) => {
      const payload = {
        service_type: "gitlab" as const,
        name: data.name,
        auth_method: "pat" as const,
        credentials: { token: data.token },
        config: {
          ...(data.username ? { username: data.username } : {}),
          ...(data.group ? { group: data.group } : {}),
          ...(data.base_url ? { base_url: data.base_url } : {}),
        },
      };

      if (existingConfig) {
        await updateService(existingConfig.id, {
          name: payload.name,
          auth_method: payload.auth_method,
          credentials: payload.credentials,
          config: payload.config,
        });
        toast.success("GitLab configuration updated");
      } else {
        await createService(payload);
        toast.success("GitLab connected successfully");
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
        "/workspace-services/gitlab/oauth/initiate",
        {}
      );

      if (res.success && res.data?.redirect_url) {
        window.location.href = res.data.redirect_url;
      } else {
        toast.info(res.data?.message ?? "GitLab OAuth is not yet configured. Use a Personal Access Token instead.");
      }
    } catch {
      toast.error("Failed to initiate GitLab OAuth flow");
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
          <svg viewBox="0 0 24 24" width={24} height={24} fill="none">
            <path d="M22.65 14.39L12 22.13 1.35 14.39a.84.84 0 0 1-.3-.94l1.22-3.78 2.44-7.51A.42.42 0 0 1 4.82 2a.43.43 0 0 1 .58 0 .42.42 0 0 1 .11.18l2.44 7.49h8.1l2.44-7.51A.42.42 0 0 1 18.6 2a.43.43 0 0 1 .58 0 .42.42 0 0 1 .11.18l2.44 7.51L23 13.45a.84.84 0 0 1-.35.94z" fill="#FC6D26"/>
          </svg>
        </div>
        <div>
          <h2 className="font-headline text-[length:var(--text-headline-md)] font-bold text-on-surface">
            {existingConfig ? "Update GitLab Configuration" : "Configure GitLab"}
          </h2>
          <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
            Connect your GitLab account for version control integration.
          </p>
        </div>
      </div>

      {/* Auth Method Toggle */}
      <div className="mb-6">
        <span className="text-sm font-medium text-on-surface mb-2 block">
          Authentication Method
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setAuthMethod("pat")}
            className={`px-4 py-2 border-2 font-label text-[length:var(--text-label-md)] transition-colors ${
              authMethod === "pat"
                ? "border-primary bg-primary/5 text-primary"
                : "border-outline-variant/30 text-on-surface-variant hover:border-outline-variant"
            }`}
            aria-pressed={authMethod === "pat"}
          >
            Personal Access Token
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

      {/* PAT Form */}
      {authMethod === "pat" && (
        <form onSubmit={handleSubmit(onPatSubmit)} className="flex flex-col gap-5">
          <FieldGroup label="Connection Name *" error={errors.name?.message} fieldId="gl-name">
            <input
              id="gl-name"
              {...register("name")}
              placeholder="My GitLab Account"
              className="w-full rounded-lg border border-outline-variant bg-surface px-4 py-3 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors"
            />
          </FieldGroup>

          <FieldGroup label="Personal Access Token *" error={errors.token?.message} fieldId="gl-token">
            <input
              id="gl-token"
              type="password"
              {...register("token")}
              placeholder={existingConfig ? "••••••••••••••••" : "glpat-xxxxxxxxxxxx"}
              className="w-full rounded-lg border border-outline-variant bg-surface px-4 py-3 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors font-mono"
            />
            <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant mt-1">
              Generate a token at GitLab → Preferences → Access Tokens
            </p>
          </FieldGroup>

          <FieldGroup label="Username" error={errors.username?.message} fieldId="gl-username">
            <input
              id="gl-username"
              {...register("username")}
              placeholder="your-gitlab-username (optional)"
              className="w-full rounded-lg border border-outline-variant bg-surface px-4 py-3 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors"
            />
          </FieldGroup>

          <FieldGroup label="Group / Namespace" error={errors.group?.message} fieldId="gl-group">
            <input
              id="gl-group"
              {...register("group")}
              placeholder="your-group (optional)"
              className="w-full rounded-lg border border-outline-variant bg-surface px-4 py-3 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors"
            />
          </FieldGroup>

          <FieldGroup label="GitLab Instance URL" error={errors.base_url?.message} fieldId="gl-base-url">
            <input
              id="gl-base-url"
              {...register("base_url")}
              placeholder="https://gitlab.com (leave empty for gitlab.com)"
              className="w-full rounded-lg border border-outline-variant bg-surface px-4 py-3 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors"
            />
            <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant mt-1">
              Only set this for self-hosted GitLab instances
            </p>
          </FieldGroup>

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

      {/* OAuth Flow */}
      {authMethod === "oauth" && (
        <div className="flex flex-col gap-5">
          <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant">
            Connect your GitLab account using OAuth. This will redirect you to GitLab to authorize access.
          </p>

          <button
            type="button"
            onClick={handleOAuth}
            disabled={oauthLoading}
            className="self-start flex items-center gap-2 px-6 py-3 bg-[#FC6D26] text-white font-label text-[length:var(--text-label-md)] font-medium rounded-lg shadow-card hover:shadow-lg transition-all disabled:opacity-50"
          >
            <svg viewBox="0 0 24 24" width={20} height={20} fill="none">
              <path d="M22.65 14.39L12 22.13 1.35 14.39a.84.84 0 0 1-.3-.94l1.22-3.78 2.44-7.51A.42.42 0 0 1 4.82 2a.43.43 0 0 1 .58 0 .42.42 0 0 1 .11.18l2.44 7.49h8.1l2.44-7.51A.42.42 0 0 1 18.6 2a.43.43 0 0 1 .58 0 .42.42 0 0 1 .11.18l2.44 7.51L23 13.45a.84.84 0 0 1-.35.94z" fill="white"/>
            </svg>
            {oauthLoading ? "Connecting…" : "Connect with GitLab"}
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
      <label
        htmlFor={id}
        className="text-sm font-medium text-on-surface mb-1.5"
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
