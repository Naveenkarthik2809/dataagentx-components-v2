"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/icon";
import {
  useWorkspaceServicesStore,
  type WorkspaceServiceConfig,
} from "@/stores/workspace-services-store";
import { ServiceConfigCard } from "./service-config-card";
import { DynamicGitConfigForm } from "./dynamic-git-config-form";
import { SnowflakeConfigForm } from "./snowflake-config-form";

type EditingService = {
  type: "github" | "gitlab" | "snowflake" | "databricks" | "azure_devops";
  config: WorkspaceServiceConfig | null;
};

/**
 * Integrations section — split into two groups:
 * 1. Data Integrations (Snowflake, Databricks, etc.)
 * 2. Git Providers (GitHub, GitLab)
 */
export function IntegrationsSection() {
  const data = useWorkspaceServicesStore((s) => s.data);
  const loading = useWorkspaceServicesStore((s) => s.loading);
  const fetchServices = useWorkspaceServicesStore((s) => s.fetchServices);

  const [editing, setEditing] = useState<EditingService | null>(null);

  useEffect(() => {
    fetchServices();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const githubConfig = data.find(
    (s) => s.service_type === "github" && s.status === "active"
  );
  const gitlabConfig = data.find(
    (s) => s.service_type === "gitlab" && s.status === "active"
  );
  const snowflakeConfig = data.find(
    (s) => s.service_type === "snowflake" && s.status === "active"
  );
  const databricksConfig = data.find(
    (s) => s.service_type === "databricks" && s.status === "active"
  );
  const azureDevOpsConfig = data.find(
    (s) => s.service_type === "azure_devops" && s.status === "active"
  );

  const configMap: Record<string, WorkspaceServiceConfig | undefined> = {
    github: githubConfig,
    gitlab: gitlabConfig,
    snowflake: snowflakeConfig,
    databricks: databricksConfig,
    azure_devops: azureDevOpsConfig,
  };

  const handleConfigure = (type: "github" | "gitlab" | "snowflake" | "databricks" | "azure_devops") => {
    setEditing({ type, config: configMap[type] ?? null });
  };

  const handleClose = () => {
    setEditing(null);
    fetchServices();
  };

  const handleDelete = async (type: "github" | "gitlab" | "snowflake" | "databricks" | "azure_devops") => {
    const config = configMap[type];
    if (config) {
      await useWorkspaceServicesStore.getState().deleteService(config.id);
      fetchServices();
    }
  };

  // If editing, show the form inline
  if (editing) {
    return (
      <div className="space-y-6">
        <div className="bg-surface-container-lowest border border-outline-variant/30 rounded-lg shadow-card">
          <div className="flex items-center gap-3 px-5 py-4 border-b border-outline-variant">
            <div className="w-8 h-8 bg-primary/10 flex items-center justify-center shrink-0">
              <Icon name={editing.type === "snowflake" ? "cloud" : "code"} size={18} className="text-primary" filled />
            </div>
            <span className="flex-1 font-headline text-[length:var(--text-title-md)] font-bold text-on-surface">
              {editing.type === "snowflake" ? "Configure Snowflake"
                : editing.type === "databricks" ? "Configure Databricks"
                : editing.type === "azure_devops" ? "Configure Azure DevOps"
                : editing.type === "github" ? "Configure GitHub"
                : "Configure GitLab"}
            </span>
          </div>
          <div className="p-5">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="flex items-center gap-1 mb-4 font-label text-[length:var(--text-label-md)] text-on-surface-variant hover:text-primary transition-colors"
            >
              <Icon name="arrow_back" size={18} />
              <span>Back</span>
            </button>

            {editing.type === "github" || editing.type === "gitlab" || editing.type === "azure_devops" ? (
              <DynamicGitConfigForm
                provider={editing.type}
                existingConfig={editing.config}
                onSaved={handleClose}
                onCancel={() => setEditing(null)}
              />
            ) : editing.type === "snowflake" ? (
              <SnowflakeConfigForm
                existingConfig={editing.config}
                onSaved={handleClose}
                onCancel={() => setEditing(null)}
              />
            ) : (
              <DynamicGitConfigForm
                provider={editing.type}
                existingConfig={editing.config}
                onSaved={handleClose}
                onCancel={() => setEditing(null)}
              />
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* ─── Data Integrations ─────────────────────────────────────────── */}
      <div className="bg-surface-container-lowest border border-outline-variant/30 rounded-lg shadow-card">
        <div className="flex items-center gap-3 px-5 py-4 border-b border-outline-variant">
          <div className="w-8 h-8 bg-primary/10 flex items-center justify-center shrink-0">
            <Icon name="cloud" size={18} className="text-primary" filled />
          </div>
          <span className="flex-1 font-headline text-[length:var(--text-title-md)] font-bold text-on-surface">
            Integrations
          </span>
          <span className="inline-flex items-center justify-center min-w-[28px] h-7 px-2 bg-surface-container-high font-label text-[length:var(--text-label-sm)] font-bold text-on-surface-variant">
            {(snowflakeConfig ? 1 : 0) + (databricksConfig ? 1 : 0)}/2
          </span>
        </div>
        <div className="p-5">
          {loading && data.length === 0 ? (
            <div className="flex items-center gap-2 text-on-surface-variant py-4">
              <Icon name="hourglass_empty" size={18} className="animate-spin" />
              <span className="font-body text-[length:var(--text-body-sm)]">Loading…</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <ServiceConfigCard
                serviceType="snowflake"
                config={snowflakeConfig ?? null}
                onConfigure={() => handleConfigure("snowflake")}
                onDelete={() => handleDelete("snowflake")}
              />
              <ServiceConfigCard
                serviceType="databricks"
                config={databricksConfig ?? null}
                onConfigure={() => handleConfigure("databricks")}
                onDelete={() => handleDelete("databricks")}
              />
            </div>
          )}
        </div>
      </div>

      {/* ─── Git Providers ─────────────────────────────────────────────── */}
      <div className="bg-surface-container-lowest border border-outline-variant/30 rounded-lg shadow-card">
        <div className="flex items-center gap-3 px-5 py-4 border-b border-outline-variant">
          <div className="w-8 h-8 bg-primary/10 flex items-center justify-center shrink-0">
            <Icon name="code" size={18} className="text-primary" filled />
          </div>
          <span className="flex-1 font-headline text-[length:var(--text-title-md)] font-bold text-on-surface">
            Git Providers
          </span>
          <span className="inline-flex items-center justify-center min-w-[28px] h-7 px-2 bg-surface-container-high font-label text-[length:var(--text-label-sm)] font-bold text-on-surface-variant">
            {(githubConfig ? 1 : 0) + (gitlabConfig ? 1 : 0) + (azureDevOpsConfig ? 1 : 0)}/3
          </span>
        </div>
        <div className="p-5">
          {loading && data.length === 0 ? (
            <div className="flex items-center gap-2 text-on-surface-variant py-4">
              <Icon name="hourglass_empty" size={18} className="animate-spin" />
              <span className="font-body text-[length:var(--text-body-sm)]">Loading…</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <ServiceConfigCard
                serviceType="github"
                config={githubConfig ?? null}
                onConfigure={() => handleConfigure("github")}
                onDelete={() => handleDelete("github")}
              />
              <ServiceConfigCard
                serviceType="gitlab"
                config={gitlabConfig ?? null}
                onConfigure={() => handleConfigure("gitlab")}
                onDelete={() => handleDelete("gitlab")}
              />
              <ServiceConfigCard
                serviceType="azure_devops"
                config={azureDevOpsConfig ?? null}
                onConfigure={() => handleConfigure("azure_devops")}
                onDelete={() => handleDelete("azure_devops")}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
