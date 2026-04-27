"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { Icon } from "@/components/ui/icon";
import { useProjectsStore } from "@/stores/projects-store";
import { mockId } from "@/lib/mock/generators/helpers";
import type { Project } from "@/lib/mock/generators";

const OWNER_OPTIONS = [
  "Alex Admin",
  "Finance Ops",
  "Supply Chain",
  "Clinical Data Team",
  "SecOps",
];

const ENVIRONMENT_OPTIONS: Project["environment"][] = ["DEV", "STAGING", "PROD"];

interface CreateProjectModalProps {
  open: boolean;
  onClose: () => void;
}

export function CreateProjectModal({ open, onClose }: CreateProjectModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const createProject = useProjectsStore((s) => s.create);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [owner, setOwner] = useState(OWNER_OPTIONS[0]);
  const [environment, setEnvironment] = useState<Project["environment"]>("DEV");
  const [tagInput, setTagInput] = useState("");
  const [tags, setTags] = useState<string[]>([]);

  const resetForm = useCallback(() => {
    setName("");
    setDescription("");
    setOwner(OWNER_OPTIONS[0]);
    setEnvironment("DEV");
    setTagInput("");
    setTags([]);
  }, []);

  useEffect(() => {
    if (open) {
      nameInputRef.current?.focus();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
          'button, input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  const handleAddTag = useCallback(() => {
    const trimmed = tagInput.trim();
    if (trimmed && !tags.includes(trimmed)) {
      setTags((prev) => [...prev, trimmed]);
    }
    setTagInput("");
  }, [tagInput, tags]);

  const handleTagKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        handleAddTag();
      }
    },
    [handleAddTag]
  );

  const handleRemoveTag = useCallback((tag: string) => {
    setTags((prev) => prev.filter((t) => t !== tag));
  }, []);

  const handleCreate = useCallback(async () => {
    if (!name.trim()) return;
    const now = new Date().toISOString();
    const newProject: Project = {
      id: mockId("proj"),
      name: name.trim(),
      description: description.trim(),
      owner,
      environment,
      status: "Draft",
      tags,
      resources: { pipelines: 0, agents: 0, semanticModels: 0, dataSources: 0 },
      lastUpdated: now,
      createdAt: now,
    };
    await createProject(newProject);
    resetForm();
    onClose();
  }, [name, description, owner, environment, tags, createProject, resetForm, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" role="presentation">
      {/* Glassmorphism overlay */}
      <div
        className="absolute inset-0 bg-surface/[var(--glass-bg-opacity)] backdrop-blur-[var(--glass-blur)]"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Dialog */}
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-project-title"
        className="relative z-10 w-full max-w-lg bg-surface-container-lowest shadow-brutalist p-6 flex flex-col gap-4"
      >
        <h2
          id="create-project-title"
          className="font-headline text-[length:var(--text-title-md)] uppercase text-on-surface"
        >
          Create Project
        </h2>

        {/* Project Name */}
        <div className="flex flex-col gap-1">
          <label
            htmlFor="project-name"
            className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant"
          >
            Project Name
          </label>
          <input
            ref={nameInputRef}
            id="project-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors"
            placeholder="Enter project name"
          />
        </div>

        {/* Description */}
        <div className="flex flex-col gap-1">
          <label
            htmlFor="project-description"
            className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant"
          >
            Description
          </label>
          <textarea
            id="project-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            className="bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors resize-none"
            placeholder="Describe the project"
          />
        </div>

        {/* Owner + Environment row */}
        <div className="grid grid-cols-2 gap-4">
          <div className="flex flex-col gap-1">
            <label
              htmlFor="project-owner"
              className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant"
            >
              Owner
            </label>
            <select
              id="project-owner"
              value={owner}
              onChange={(e) => setOwner(e.target.value)}
              className="bg-surface-container-low border-b-2 border-outline px-2 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none transition-colors"
            >
              {OWNER_OPTIONS.map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label
              htmlFor="project-environment"
              className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant"
            >
              Environment
            </label>
            <select
              id="project-environment"
              value={environment}
              onChange={(e) => setEnvironment(e.target.value as Project["environment"])}
              className="bg-surface-container-low border-b-2 border-outline px-2 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none transition-colors"
            >
              {ENVIRONMENT_OPTIONS.map((env) => (
                <option key={env} value={env}>{env}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Tags */}
        <div className="flex flex-col gap-1">
          <label
            htmlFor="project-tags"
            className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant"
          >
            Tags
          </label>
          <div className="flex items-center gap-2">
            <input
              id="project-tags"
              type="text"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={handleTagKeyDown}
              className="flex-1 bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors"
              placeholder="Add a tag and press Enter"
            />
            <button
              type="button"
              onClick={handleAddTag}
              className="p-2 text-on-surface-variant hover:text-primary transition-colors"
              aria-label="Add tag"
            >
              <Icon name="add" size={20} />
            </button>
          </div>
          {tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-1">
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-surface-container-high font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant"
                >
                  {tag}
                  <button
                    type="button"
                    onClick={() => handleRemoveTag(tag)}
                    className="hover:text-error transition-colors"
                    aria-label={`Remove tag ${tag}`}
                  >
                    <Icon name="close" size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={() => { resetForm(); onClose(); }}
            className="border border-outline-variant px-4 py-2 font-headline text-[length:var(--text-label-md)] uppercase tracking-widest text-on-surface transition-colors hover:bg-surface-container-low"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleCreate}
            disabled={!name.trim()}
            className="px-4 py-2 bg-primary text-on-primary font-headline text-[length:var(--text-label-md)] uppercase tracking-widest transition-colors hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Create Project
          </button>
        </div>
      </div>
    </div>
  );
}
