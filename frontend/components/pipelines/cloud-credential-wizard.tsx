"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Icon } from "@/components/ui/icon";
import { useCloudCredentialsStore } from "@/stores/cloud-credentials-store";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import {
  cloudCredentialCreateSchema,
  type CloudCredentialCreateInput,
} from "@/lib/pipeline-workspace/schemas/s3-load-schema";

// ── AWS Regions ─────────────────────────────────────────────────────────────

const AWS_REGIONS = [
  "us-east-1",
  "us-east-2",
  "us-west-1",
  "us-west-2",
  "af-south-1",
  "ap-east-1",
  "ap-south-1",
  "ap-south-2",
  "ap-southeast-1",
  "ap-southeast-2",
  "ap-southeast-3",
  "ap-northeast-1",
  "ap-northeast-2",
  "ap-northeast-3",
  "ca-central-1",
  "eu-central-1",
  "eu-central-2",
  "eu-west-1",
  "eu-west-2",
  "eu-west-3",
  "eu-south-1",
  "eu-south-2",
  "eu-north-1",
  "me-south-1",
  "me-central-1",
  "sa-east-1",
] as const;

// ── Types ───────────────────────────────────────────────────────────────────

type Provider = "aws" | "azure" | "gcp";

interface FieldErrors {
  credential_name?: string;
  access_key_id?: string;
  secret_access_key?: string;
  region?: string;
}

interface CloudCredentialWizardProps {
  open: boolean;
  onClose: () => void;
}

// ── Component ───────────────────────────────────────────────────────────────

export function CloudCredentialWizard({
  open,
  onClose,
}: CloudCredentialWizardProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  // ── State ───────────────────────────────────────────────────────────────

  const [step1Open, setStep1Open] = useState(true);
  const [step2Open, setStep2Open] = useState(false);
  const [step3Open, setStep3Open] = useState(false);
  const [provider, setProvider] = useState<Provider>("aws");
  const [credentialName, setCredentialName] = useState("");
  const [accessKeyId, setAccessKeyId] = useState("");
  const [secretAccessKey, setSecretAccessKey] = useState("");
  const [region, setRegion] = useState("");
  const [description, setDescription] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [step1Complete, setStep1Complete] = useState(false);
  const [step2Complete, setStep2Complete] = useState(false);

  const createCredential = useCloudCredentialsStore((s) => s.createCredential);
  const projectId = useWorkspaceStore((s) => s.projectId);

  // ── Reset on open/close ─────────────────────────────────────────────────

  useEffect(() => {
    if (open) {
      setStep1Open(true);
      setStep2Open(false);
      setStep3Open(false);
      setProvider("aws");
      setCredentialName("");
      setAccessKeyId("");
      setSecretAccessKey("");
      setRegion("");
      setDescription("");
      setFieldErrors({});
      setApiError(null);
      setSubmitting(false);
      setStep1Complete(false);
      setStep2Complete(false);
    }
  }, [open]);

  // ── Keyboard handling ───────────────────────────────────────────────────

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  // ── Step navigation ─────────────────────────────────────────────────────

  const completeStep1 = useCallback(() => {
    setStep1Complete(true);
    setStep1Open(false);
    setStep2Open(true);
  }, []);

  const validateAndCompleteStep2 = useCallback((): boolean => {
    const data: CloudCredentialCreateInput = {
      credential_name: credentialName,
      provider: "s3",
      config: {
        access_key_id: accessKeyId,
        secret_access_key: secretAccessKey,
        region: region || undefined,
      },
    };

    const result = cloudCredentialCreateSchema.safeParse(data);

    if (!result.success) {
      const errors: FieldErrors = {};
      for (const issue of result.error.issues) {
        // path is ["config", "access_key_id"] for nested fields
        const field = (issue.path[issue.path.length - 1] ?? issue.path[0]) as keyof FieldErrors;
        if (field && !errors[field]) {
          errors[field] = issue.message;
        }
      }
      setFieldErrors(errors);
      return false;
    }

    setFieldErrors({});
    setStep2Complete(true);
    setStep2Open(false);
    setStep3Open(true);
    return true;
  }, [credentialName, accessKeyId, secretAccessKey, region]);

  // ── Submit ──────────────────────────────────────────────────────────────

  const handleSubmit = useCallback(async () => {
    if (!projectId) {
      toast.error("No pipeline project selected");
      return;
    }

    setSubmitting(true);
    setApiError(null);

    const result = await createCredential(projectId, {
      credential_name: credentialName,
      provider: "s3",
      config: {
        access_key_id: accessKeyId,
        secret_access_key: secretAccessKey,
        ...(region ? { region } : {}),
      },
    });

    setSubmitting(false);

    if (result) {
      toast.success("Cloud credential added successfully");
      onClose();
    } else {
      const storeError = useCloudCredentialsStore.getState().error;
      setApiError(storeError || "Failed to create credential");
    }
  }, [
    projectId,
    credentialName,
    accessKeyId,
    secretAccessKey,
    region,
    createCredential,
    onClose,
  ]);

  // ── Mask secret ─────────────────────────────────────────────────────────

  const maskedSecret =
    secretAccessKey.length > 4
      ? "•".repeat(secretAccessKey.length - 4) +
        secretAccessKey.slice(-4)
      : "•".repeat(secretAccessKey.length);

  // ── Render ──────────────────────────────────────────────────────────────

  if (!open) return null;

  return (
    <div
      ref={panelRef}
      className="flex flex-col h-full bg-transparent"
      role="dialog"
      aria-labelledby="cloud-credential-wizard-title"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-outline/20 px-4 py-3 shrink-0">
        <div>
          <h3 id="cloud-credential-wizard-title" className="text-sm font-medium text-on-surface">
            Add Cloud Credential
          </h3>
          <p className="text-[11px] text-on-surface-variant mt-0.5">Cloud Credentials</p>
        </div>
        <button
          ref={closeBtnRef}
          type="button"
          onClick={onClose}
          className="p-1.5 text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low rounded-lg transition-colors"
          aria-label="Close"
        >
          <Icon name="close" size={16} />
        </button>
      </div>

      {/* Scrollable content with collapsible sections */}
      <div className="flex-1 overflow-y-auto">
        {/* Step 1: Select Provider */}
        <CollapsibleStep
          stepNumber={1}
          title="Select Provider"
          open={step1Open}
          onToggle={() => setStep1Open(!step1Open)}
          complete={step1Complete}
        >
          <div className="space-y-2">
            <ProviderOption
              name="Amazon Web Services"
              selected={provider === "aws"}
              disabled={false}
              onSelect={() => setProvider("aws")}
            />
            <ProviderOption
              name="Microsoft Azure"
              selected={provider === "azure"}
              disabled={true}
              onSelect={() => {}}
            />
            <ProviderOption
              name="Google Cloud Platform"
              selected={provider === "gcp"}
              disabled={true}
              onSelect={() => {}}
            />
          </div>
          <button
            type="button"
            onClick={completeStep1}
            className="mt-3 w-full rounded border border-blue-600 px-3 py-2 text-sm font-medium text-blue-600 hover:bg-blue-50 transition-colors"
          >
            Continue
          </button>
        </CollapsibleStep>

        {/* Step 2: Configure Credentials */}
        <CollapsibleStep
          stepNumber={2}
          title="Configuration"
          open={step2Open}
          onToggle={() => step1Complete && setStep2Open(!step2Open)}
          complete={step2Complete}
        >
          <div className="space-y-4">
            <SidebarField label="Name" required error={fieldErrors.credential_name}>
              <input
                type="text"
                value={credentialName}
                onChange={(e) => setCredentialName(e.target.value)}
                placeholder="e.g. Production S3 Access"
                className="w-full rounded-lg border border-outline/30 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface placeholder-on-surface-variant/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </SidebarField>

            <SidebarField label="Provider">
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-outline/20 bg-surface-container-low text-sm text-on-surface-variant">
                <Icon name="cloud" size={16} />
                Amazon Web Services
              </div>
            </SidebarField>

            <SidebarField label="Description" optional>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional description"
                className="w-full rounded-lg border border-outline/30 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface placeholder-on-surface-variant/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </SidebarField>

            <SidebarField label="Access Key ID" required error={fieldErrors.access_key_id}>
              <input
                type="text"
                value={accessKeyId}
                onChange={(e) => setAccessKeyId(e.target.value)}
                placeholder="AKIAIOSFODNN7EXAMPLE"
                className="w-full rounded-lg border border-outline/30 bg-surface-container-lowest px-3 py-2 text-sm font-mono text-on-surface placeholder-on-surface-variant/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </SidebarField>

            <SidebarField label="Secret Access Key" required error={fieldErrors.secret_access_key}>
              <input
                type="password"
                value={secretAccessKey}
                onChange={(e) => setSecretAccessKey(e.target.value)}
                placeholder="••••••••••••••••"
                className="w-full rounded-lg border border-outline/30 bg-surface-container-lowest px-3 py-2 text-sm font-mono text-on-surface placeholder-on-surface-variant/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </SidebarField>

            <SidebarField label="Region" optional>
              <select
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                className="w-full rounded-lg border border-outline/30 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              >
                <option value="">Select a region...</option>
                {AWS_REGIONS.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </SidebarField>
          </div>
          <button
            type="button"
            onClick={validateAndCompleteStep2}
            className="mt-3 w-full rounded-lg border border-primary px-3 py-2 text-sm font-medium text-primary hover:bg-primary/8 transition-colors"
          >
            Continue
          </button>
        </CollapsibleStep>

        {/* Step 3: Review & Confirm */}
        <CollapsibleStep
          stepNumber={3}
          title="Review"
          open={step3Open}
          onToggle={() => step2Complete && setStep3Open(!step3Open)}
          complete={false}
        >
          <div className="space-y-2">
            <ReviewRow label="Name" value={credentialName} />
            <ReviewRow label="Provider" value="AWS" />
            {description && <ReviewRow label="Description" value={description} />}
            <ReviewRow label="Access Key ID" value={accessKeyId} mono />
            <ReviewRow label="Secret Key" value={maskedSecret} mono />
            {region && <ReviewRow label="Region" value={region} />}
          </div>

          {apiError && (
            <div className="mt-3 flex items-center gap-2 p-2 bg-error/8 border border-error/20 rounded-lg text-sm text-error">
              <Icon name="error" size={16} className="shrink-0" />
              {apiError}
            </div>
          )}
        </CollapsibleStep>
      </div>

      {/* Footer — Save button */}
      <div className="border-t border-outline/20 px-4 py-3 shrink-0">
        <button
          type="button"
          onClick={handleSubmit}
          disabled={submitting || !step2Complete}
          className="w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-on-primary hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {submitting ? "Saving…" : "Save"}
        </button>
      </div>
    </div>
  );
}

// ── Collapsible Step (matches node sidebar section style) ───────────────────

function CollapsibleStep({
  stepNumber,
  title,
  open,
  onToggle,
  complete,
  children,
}: {
  stepNumber: number;
  title: string;
  open: boolean;
  onToggle: () => void;
  complete: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="border-b border-outline/15">
      <button
        type="button"
        onClick={onToggle}
        className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-surface-container-low/50 transition-colors"
        aria-expanded={open}
      >
        {/* Step indicator */}
        <span
          className={`w-6 h-6 flex items-center justify-center rounded-full text-xs font-medium shrink-0 ${
            complete
              ? "bg-primary text-on-primary"
              : "bg-surface-container-high text-on-surface-variant"
          }`}
        >
          {complete ? <Icon name="check" size={14} /> : stepNumber}
        </span>
        <span className="flex-1 text-sm font-medium text-on-surface">{title}</span>
        <Icon name={open ? "expand_less" : "expand_more"} size={18} className="text-on-surface-variant" />
      </button>
      {open && (
        <div className="px-4 pb-4">
          {children}
        </div>
      )}
    </div>
  );
}

// ── Provider Option (radio-style) ───────────────────────────────────────────

function ProviderOption({
  name,
  selected,
  disabled,
  onSelect,
}: {
  name: string;
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={disabled}
      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl border text-left text-sm transition-colors ${
        disabled
          ? "border-outline/20 text-on-surface-variant/50 cursor-not-allowed"
          : selected
            ? "border-primary bg-primary/8 text-on-surface"
            : "border-outline/30 text-on-surface-variant hover:border-primary/50"
      }`}
    >
      <span
        className={`w-4 h-4 rounded-full border-2 shrink-0 flex items-center justify-center ${
          selected ? "border-primary" : "border-outline/50"
        }`}
      >
        {selected && <span className="w-2 h-2 rounded-full bg-primary" />}
      </span>
      <span>{name}</span>
      {disabled && <span className="ml-auto text-[11px] text-on-surface-variant/50">Coming soon</span>}
    </button>
  );
}

// ── Sidebar Field (matches dynamic-config-sidebar SidebarField) ─────────────

function SidebarField({
  label,
  required,
  optional,
  error,
  children,
}: {
  label: string;
  required?: boolean;
  optional?: boolean;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-medium text-on-surface-variant">
        {label}
        {required && <span className="ml-0.5 text-error">*</span>}
        {optional && <span className="ml-1 text-on-surface-variant/60 font-normal">(optional)</span>}
      </label>
      {children}
      {error && (
        <p className="text-xs text-error">{error}</p>
      )}
    </div>
  );
}

// ── Review Row ──────────────────────────────────────────────────────────────

function ReviewRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-2 py-1.5">
      <span className="text-xs text-on-surface-variant shrink-0">{label}</span>
      <span className={`text-sm text-on-surface text-right break-all ${mono ? "font-mono" : ""}`}>
        {value}
      </span>
    </div>
  );
}
