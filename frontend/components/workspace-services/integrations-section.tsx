"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { GitHubIcon } from "@/components/ui/brand-icons";
import {
  useWorkspaceServicesStore,
  type WorkspaceServiceConfig,
} from "@/stores/workspace-services-store";
import { ServiceConfigCard } from "./service-config-card";
import { DynamicGitConfigForm } from "./dynamic-git-config-form";
import { SnowflakeConfigForm } from "./snowflake-config-form";

type EditingService = {
  type: "github" | "gitlab" | "snowflake";
  config: WorkspaceServiceConfig | null;
};

/**
 * Integrations section rendered inside the workspace single/detail page.
 * Shows GitHub and Snowflake service config status with configure/update/delete actions.
 */
export function IntegrationsSection() {
  const data = useWorkspaceServicesStore((s) => s.data);
  const loading = useWorkspaceServicesStore((s) => s.loading);
  const fetchServices = useWorkspaceServicesStore((s) => s.fetchServices);

  const [expanded, setExpanded] = useState(true);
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

  const configuredCount = (githubConfig ? 1 : 0) + (gitlabConfig ? 1 : 0) + (snowflakeConfig ? 1 : 0);

  const handleConfigure = (type: "github" | "gitlab" | "snowflake") => {
    const existing = type === "github" ? githubConfig : type === "gitlab" ? gitlabConfig : snowflakeConfig;
    setEditing({ type, config: existing ?? null });
  };

  const handleClose = () => {
    setEditing(null);
    fetchServices();
  };

  const handleDelete = async (type: "github" | "gitlab" | "snowflake") => {
    const config = type === "github" ? githubConfig : type === "gitlab" ? gitlabConfig : snowflakeConfig;
    if (config) {
      await useWorkspaceServicesStore.getState().deleteService(config.id);
      fetchServices();
    }
  };

  // If editing, show the form inline
  if (editing) {
    return (
      <div className="bg-surface-container-lowest border border-outline-variant/30 rounded-lg shadow-card flex flex-col">
        {/* Section header */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-outline-variant">
          <div className="w-8 h-8 bg-primary/10 flex items-center justify-center shrink-0">
            <Icon name="integration_instructions" size={18} className="text-primary" filled />
          </div>
          <span className="flex-1 font-headline text-[length:var(--text-title-md)] font-bold text-on-surface">
            Integrations
          </span>
        </div>

        {/* Form content */}
        <div className="p-5">
          <button
            type="button"
            onClick={() => setEditing(null)}
            className="flex items-center gap-1 mb-4 font-label text-[length:var(--text-label-md)] text-on-surface-variant hover:text-primary transition-colors"
          >
            <Icon name="arrow_back" size={18} />
            <span>Back</span>
          </button>

          {editing.type === "github" ? (
            <DynamicGitConfigForm
              provider="github"
              existingConfig={editing.config}
              onSaved={handleClose}
              onCancel={() => setEditing(null)}
            />
          ) : editing.type === "gitlab" ? (
            <DynamicGitConfigForm
              provider="gitlab"
              existingConfig={editing.config}
              onSaved={handleClose}
              onCancel={() => setEditing(null)}
            />
          ) : (
            <SnowflakeConfigForm
              existingConfig={editing.config}
              onSaved={handleClose}
              onCancel={() => setEditing(null)}
            />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-surface-container-lowest border border-outline-variant/30 rounded-lg shadow-card flex flex-col">
      {/* Section header */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex items-center gap-3 px-5 py-4 text-left hover:bg-surface-container-low/40 transition-colors border-b border-outline-variant"
        aria-expanded={expanded}
      >
        <div className="w-8 h-8 bg-primary/10 flex items-center justify-center shrink-0">
          <Icon name="integration_instructions" size={18} className="text-primary" filled />
        </div>
        <span className="flex-1 font-headline text-[length:var(--text-title-md)] font-bold text-on-surface">
          Integrations
        </span>
        <span className="inline-flex items-center justify-center min-w-[28px] h-7 px-2 bg-surface-container-high font-label text-[length:var(--text-label-sm)] font-bold text-on-surface-variant">
          {configuredCount}/3
        </span>
        <Icon
          name={expanded ? "expand_less" : "expand_more"}
          size={20}
          className="text-on-surface-variant shrink-0"
        />
      </button>

      {/* Content */}
      {expanded && (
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
                serviceType="snowflake"
                config={snowflakeConfig ?? null}
                onConfigure={() => handleConfigure("snowflake")}
                onDelete={() => handleDelete("snowflake")}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
