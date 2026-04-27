"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useProjectsStore } from "@/stores/projects-store";
import type { Project } from "@/lib/mock/generators";

interface ProjectSettingsTabProps {
  project: Project;
}

const ownerOptions = ["Alex Admin", "Finance Ops", "Supply Chain", "Clinical Data Team", "SecOps"];
const environmentOptions: Project["environment"][] = ["DEV", "STAGING", "PROD"];

export function ProjectSettingsTab({ project }: ProjectSettingsTabProps) {
  const update = useProjectsStore((s) => s.update);
  const archiveProject = useProjectsStore((s) => s.archiveProject);
  const remove = useProjectsStore((s) => s.remove);

  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description);
  const [owner, setOwner] = useState(project.owner);
  const [environment, setEnvironment] = useState<Project["environment"]>(project.environment);
  const [tagsInput, setTagsInput] = useState(project.tags.join(", "));

  const [archiveOpen, setArchiveOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const handleSave = async () => {
    const tags = tagsInput
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    await update(project.id, { name, description, owner, environment, tags });
  };

  const handleArchive = async () => {
    await archiveProject(project.id);
    setArchiveOpen(false);
  };

  const handleDelete = async () => {
    await remove(project.id);
    setDeleteOpen(false);
  };

  const inputClass =
    "w-full bg-surface-container-low border border-outline-variant px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none focus:border-primary transition-colors";
  const labelClass =
    "font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1";

  return (
    <div className="flex flex-col gap-8 max-w-2xl">
      {/* Form */}
      <div className="bg-surface-container-lowest shadow-brutalist p-6 flex flex-col gap-5">
        <h2 className="font-headline text-[length:var(--text-title-md)] text-on-surface">
          Project Settings
        </h2>

        <div className="flex flex-col gap-1">
          <label className={labelClass}>Project Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={inputClass}
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className={labelClass}>Description</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            className={inputClass}
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className={labelClass}>Owner</label>
          <select
            value={owner}
            onChange={(e) => setOwner(e.target.value)}
            className={inputClass}
          >
            {ownerOptions.map((o) => (
              <option key={o} value={o}>{o}</option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <label className={labelClass}>Environment</label>
          <select
            value={environment}
            onChange={(e) => setEnvironment(e.target.value as Project["environment"])}
            className={inputClass}
          >
            {environmentOptions.map((env) => (
              <option key={env} value={env}>{env}</option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <label className={labelClass}>Tags (comma-separated)</label>
          <input
            type="text"
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            className={inputClass}
            placeholder="tag1, tag2, tag3"
          />
        </div>

        <button
          type="button"
          onClick={handleSave}
          className="self-start px-4 py-2.5 bg-primary text-on-primary font-headline text-[length:var(--text-label-md)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
        >
          Save Changes
        </button>
      </div>

      {/* Danger Zone */}
      <div className="bg-surface-container-lowest shadow-brutalist p-6 flex flex-col gap-4 border border-error/30">
        <h2 className="font-headline text-[length:var(--text-title-md)] text-error">
          Danger Zone
        </h2>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setArchiveOpen(true)}
            className="px-4 py-2 border border-error text-error font-headline text-[length:var(--text-label-md)] uppercase tracking-widest hover:bg-error/10 transition-colors"
          >
            Archive Project
          </button>
          <button
            type="button"
            onClick={() => setDeleteOpen(true)}
            className="px-4 py-2 bg-error text-on-error font-headline text-[length:var(--text-label-md)] uppercase tracking-widest hover:bg-error/90 transition-colors"
          >
            Delete Project
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={archiveOpen}
        title="Archive Project"
        description={`Are you sure you want to archive "${project.name}"? The project will be marked as archived and hidden from active views.`}
        confirmLabel="Archive"
        variant="danger"
        onConfirm={handleArchive}
        onCancel={() => setArchiveOpen(false)}
      />

      <ConfirmDialog
        open={deleteOpen}
        title="Delete Project"
        description={`Are you sure you want to permanently delete "${project.name}"? This action cannot be undone.`}
        confirmLabel="Delete"
        variant="danger"
        onConfirm={handleDelete}
        onCancel={() => setDeleteOpen(false)}
      />
    </div>
  );
}
