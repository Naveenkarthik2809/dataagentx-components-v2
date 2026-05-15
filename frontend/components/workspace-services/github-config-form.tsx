"use client";

import { useCallback, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Icon } from "@/components/ui/icon";
import { GitHubIcon } from "@/components/ui/brand-icons";
import {
  useWorkspaceServicesStore,
  type WorkspaceServiceConfig,
} from "@/stores/workspace-services-store";

// ── Schema ──────────────────────────────────────────────────────────────────

const patSchema = z.object({
  name: z.string().min(1, "Connection name is required").max(100),
  token: z.string().min(1, "Personal Access Token is required"),
  username: z.string().optional(),
  org: z.string().optional(),
});

type PatFormData = z.infer<typeof patSchema>;

// ── Props ───────────────────────────────────────────────────────────────────

interface GitHubConfigFormProps {
  existingConfig: WorkspaceServiceConfig | null;
  onSaved: () => void;
  onCancel: () => void;
}

// ── Component ───────────────────────────────────────────────────────────────

export function GitHubConfigForm({
  existingConfig,
  onSaved,
  onCancel,
}: GitHubConfigFormProps) {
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
      org: (existingConfig?.config?.org as string) ?? "",
    },
  });

  // ── PAT Submit ────────────────────────────────────────────────────────────

  const onPatSubmit = useCallback(
    async (data: PatFormData) => {
      const payload = {
        service_type: "github" as const,
        name: data.name,
        auth_method: "pat" as const,
        credentials: { token: data.token },
        config: {
          ...(data.username ? { username: data.username } : {}),
          ...(data.org ? { org: data.org } : {}),
        },
      };

      if (existingConfig) {
        await updateService(existingConfig.id, {
          name: payload.name,
          auth_method: payload.auth_method,
          credentials: payload.credentials,
          config: payload.config,
        });
        toast.success("GitHub configuration updated");
      } else {
        await createService(payload);
        toast.success("GitHub connected successfully");
      }
      onSaved();
    },
    [existingConfig, createService, updateService, onSaved]
  );

  // ── OAuth Flow ────────────────────────────────────────────────────────────

  const handleOAuth = useCallback(async () => {
    setOauthLoading(true);
    try {
      // Call the OAuth initiate endpoint
      const { apiClient } = await import("@/lib/api/client");
      const res = await apiClient.post<{ redirect_url: string | null; message: string }>(
        "/workspace-services/oauth/github/initiate",
        {}
      );

      if (res.success && res.data?.redirect_url) {
        // Redirect to GitHub OAuth
        window.location.href = res.data.redirect_url;
      } else {
        toast.info(res.data?.message ?? "GitHub OAuth is not yet configured. Use a Personal Access Token instead.");
      }
    } catch {
      toast.error("Failed to initiate GitHub OAuth flow");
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
          <GitHubIcon size={24} />
        </div>
        <div>
          <h2 className="font-headline text-[length:var(--text-headline-md)] font-bold text-on-surface">
            {existingConfig ? "Update GitHub Configuration" : "Configure GitHub"}
          </h2>
          <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
            Connect your GitHub account for version control integration.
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
          <FieldGroup label="Connection Name *" error={errors.name?.message} fieldId="gh-name">
            <input
              id="gh-name"
              {...register("name")}
              placeholder="My GitHub Account"
              className="w-full bg-transparent border-b-2 border-outline py-2 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors"
            />
          </FieldGroup>

          <FieldGroup label="Personal Access Token *" error={errors.token?.message} fieldId="gh-token">
            <input
              id="gh-token"
              type="password"
              {...register("token")}
              placeholder={existingConfig ? "••••••••••••••••" : "ghp_xxxxxxxxxxxx"}
              className="w-full bg-transparent border-b-2 border-outline py-2 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors font-mono"
            />
            <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant mt-1">
              Generate a token at GitHub → Settings → Developer settings → Personal access tokens
            </p>
          </FieldGroup>

          <FieldGroup label="Username" error={errors.username?.message} fieldId="gh-username">
            <input
              id="gh-username"
              {...register("username")}
              placeholder="your-github-username (optional)"
              className="w-full bg-transparent border-b-2 border-outline py-2 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors"
            />
          </FieldGroup>

          <FieldGroup label="Organization" error={errors.org?.message} fieldId="gh-org">
            <input
              id="gh-org"
              {...register("org")}
              placeholder="your-org (optional)"
              className="w-full bg-transparent border-b-2 border-outline py-2 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors"
            />
          </FieldGroup>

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
            Connect your GitHub account using OAuth. This will redirect you to GitHub to authorize access.
          </p>

          <button
            type="button"
            onClick={handleOAuth}
            disabled={oauthLoading}
            className="self-start flex items-center gap-2 px-6 py-3 bg-[#24292f] text-white font-label text-[length:var(--text-label-md)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform disabled:opacity-50"
          >
            <GitHubIcon size={20} className="text-white" />
            {oauthLoading ? "Connecting…" : "Connect with GitHub"}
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
