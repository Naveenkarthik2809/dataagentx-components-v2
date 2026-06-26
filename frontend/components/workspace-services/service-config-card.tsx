"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { GitHubIcon } from "@/components/ui/brand-icons";
import type { WorkspaceServiceConfig } from "@/stores/workspace-services-store";

interface ServiceConfigCardProps {
  serviceType: "github" | "gitlab" | "snowflake" | "databricks" | "azure_devops";
  config: WorkspaceServiceConfig | null;
  onConfigure: () => void;
  onDelete: () => void;
}

const SERVICE_META = {
  github: {
    label: "GitHub",
    description: "Version control and source code management for your pipelines and models.",
    icon: "github",
    color: "text-on-surface",
  },
  gitlab: {
    label: "GitLab",
    description: "Version control and CI/CD integration for your pipelines and models.",
    icon: "gitlab",
    color: "text-[#FC6D26]",
  },
  snowflake: {
    label: "Snowflake",
    description: "Cloud data warehouse for pipeline execution and schema discovery.",
    icon: "ac_unit",
    color: "text-[#29B5E8]",
  },
  databricks: {
    label: "Databricks",
    description: "Unified analytics platform for large-scale data engineering and ML workloads.",
    icon: "bolt",
    color: "text-[#FF3621]",
  },
  azure_devops: {
    label: "Azure DevOps",
    description: "Version control and CI/CD integration for your pipelines and models.",
    icon: "cloud_circle",
    color: "text-[#0078D4]",
  },
} as const;

const STATUS_STYLES: Record<string, { label: string; color: string; icon: string }> = {
  active: { label: "Connected", color: "text-green-600", icon: "check_circle" },
  inactive: { label: "Inactive", color: "text-on-surface-variant", icon: "pause_circle" },
  error: { label: "Error", color: "text-error", icon: "error" },
  expired: { label: "Expired", color: "text-warning", icon: "schedule" },
};

export function ServiceConfigCard({
  serviceType,
  config,
  onConfigure,
  onDelete,
}: ServiceConfigCardProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const meta = SERVICE_META[serviceType];
  const status = config ? STATUS_STYLES[config.status] ?? STATUS_STYLES.inactive : null;

  const handleDelete = () => {
    if (confirmDelete) {
      onDelete();
      setConfirmDelete(false);
    } else {
      setConfirmDelete(true);
    }
  };

  return (
    <div className="border-2 border-transparent bg-surface-container-lowest p-6 flex flex-col gap-4 transition-all hover:border-outline-variant/30">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          {serviceType === "github" ? (
            <div className="w-10 h-10 flex items-center justify-center bg-surface-container-high">
              <GitHubIcon size={24} className={meta.color} />
            </div>
          ) : serviceType === "gitlab" ? (
            <div className="w-10 h-10 flex items-center justify-center bg-surface-container-high">
              <svg viewBox="0 0 24 24" width={24} height={24} fill="none">
                <path d="M22.65 14.39L12 22.13 1.35 14.39a.84.84 0 0 1-.3-.94l1.22-3.78 2.44-7.51A.42.42 0 0 1 4.82 2a.43.43 0 0 1 .58 0 .42.42 0 0 1 .11.18l2.44 7.49h8.1l2.44-7.51A.42.42 0 0 1 18.6 2a.43.43 0 0 1 .58 0 .42.42 0 0 1 .11.18l2.44 7.51L23 13.45a.84.84 0 0 1-.35.94z" fill="#FC6D26"/>
              </svg>
            </div>
          ) : serviceType === "databricks" ? (
            <div className="w-10 h-10 flex items-center justify-center bg-surface-container-high">
              <svg viewBox="0 0 24 24" width={24} height={24} fill="none">
                <path d="M12 2L2 7.5V12l10 5.5L22 12V7.5L12 2z" fill="#FF3621"/>
                <path d="M2 12v4.5L12 22l10-5.5V12L12 17.5 2 12z" fill="#FF3621" opacity="0.6"/>
              </svg>
            </div>
          ) : serviceType === "azure_devops" ? (
            <div className="w-10 h-10 flex items-center justify-center bg-surface-container-high">
              <svg viewBox="0 0 24 24" width={24} height={24} fill="none">
                <path d="M21.986 7.053L17.893 2H8.555L3 7.728v8.544L7.093 22h8.748L21 17.362V8.91l.986-1.857zM12 16.5a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9z" fill="#0078D4"/>
              </svg>
            </div>
          ) : (
            <div className="w-10 h-10 flex items-center justify-center bg-surface-container-high">
              <Icon name={meta.icon} size={24} className={meta.color} />
            </div>
          )}
          <div>
            <h3 className="font-headline text-[length:var(--text-headline-sm)] font-bold text-on-surface">
              {meta.label}
            </h3>
            <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
              {meta.description}
            </p>
          </div>
        </div>

        {/* Status badge */}
        {config && status && (
          <span className={`flex items-center gap-1 font-label text-[length:var(--text-label-sm)] ${status.color}`}>
            <Icon name={status.icon} size={16} filled />
            {status.label}
          </span>
        )}
      </div>

      {/* Config details (when configured) */}
      {config && (
        <div className="border-t border-outline-variant/30 pt-4 flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            {Boolean(config.config?.connected_username) && (
              <div>
                <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                  Account
                </span>
                <p className="font-body text-on-surface">
                  @{String(config.config.connected_username)}
                </p>
              </div>
            )}
            {!config.config?.connected_username && (
              <div>
                <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                  Name
                </span>
                <p className="font-body text-on-surface">{config.name}</p>
              </div>
            )}
            <div>
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                Auth Method
              </span>
              <p className="font-body text-on-surface capitalize">{config.auth_method}</p>
            </div>
            {(config.config?.connected_at || config.last_validated_at) && (
              <div className="col-span-2">
                <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                  Connected
                </span>
                <p className="font-body text-on-surface">
                  {new Date(
                    (config.config?.connected_at as string) || config.last_validated_at || config.created_at
                  ).toLocaleString()}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="flex items-center gap-3 pt-2">
        <button
          type="button"
          onClick={onConfigure}
          className="px-4 py-2 bg-primary text-on-primary font-label text-[length:var(--text-label-md)] font-medium rounded-full shadow-card hover:shadow-lg transition-all"
        >
          {config ? "Update" : "Configure"}
        </button>

        {config && (
          <button
            type="button"
            onClick={handleDelete}
            onBlur={() => setConfirmDelete(false)}
            className={`px-4 py-2 border-2 font-label text-[length:var(--text-label-md)] transition-colors ${
              confirmDelete
                ? "border-error bg-error/10 text-error"
                : "border-transparent text-on-surface-variant hover:border-error hover:text-error"
            }`}
          >
            {confirmDelete ? "Confirm Delete" : "Delete"}
          </button>
        )}
      </div>
    </div>
  );
}
