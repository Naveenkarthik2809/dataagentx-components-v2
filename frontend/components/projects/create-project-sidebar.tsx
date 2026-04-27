"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { Icon } from "@/components/ui/icon";
import { useProjectsStore } from "@/stores/projects-store";
import { useCreateProjectStore } from "@/stores/create-project-store";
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

export function CreateProjectSidebar() {
  const isOpen = useCreateProjectStore((s) => s.isOpen);
  const editingProject = useCreateProjectStore((s) => s.editingProject);
  const close = useCreateProjectStore((s) => s.close);
  const createProject = useProjectsStore((s) => s.create);
  const updateProject = useProjectsStore((s) => s.update);
  const drawerRef = useRef<HTMLElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const isEditMode = !!editingProject;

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

  // Pre-fill form when editing
  useEffect(() => {
    if (editingProject) {
      setName(editingProject.name);
      setDescription(editingProject.description);
      setOwner(editingProject.owner);
      setEnvironment(editingProject.environment);
      setTags(editingProject.tags ?? []);
      setTagInput("");
    } else {
      resetForm();
    }
  }, [editingProject, resetForm]);

  // Focus name input when sidebar opens
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => nameInputRef.current?.focus(), 100);
    }
  }, [isOpen]);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, close]);

  // Close on click outside
  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (drawerRef.current && !drawerRef.current.contains(e.target as Node)) {
        close();
      }
    };
    const timer = setTimeout(() => {
      document.addEventListener("mousedown", handleClickOutside);
    }, 0);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen, close]);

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

  const handleSubmit = useCallback(async () => {
    if (!name.trim()) return;

    if (isEditMode && editingProject) {
      await updateProject(editingProject.id, {
        name: name.trim(),
        description: description.trim(),
        owner,
        environment,
        tags,
        lastUpdated: new Date().toISOString(),
      });
    } else {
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
    }
    resetForm();
    close();
  }, [name, description, owner, environment, tags, isEditMode, editingProject, createProject, updateProject, resetForm, close]);

  if (!isOpen) return null;

  return (
    <aside
      ref={drawerRef}
      className="fixed top-[var(--topbar-height)] right-0 bottom-0 w-[var(--copilot-width)] z-20 flex flex-col bg-surface-container shadow-brutalist-left border-l border-outline-variant"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-outline-variant shrink-0">
        <div className="flex items-center gap-2">
          <Icon name={isEditMode ? "edit" : "create_new_folder"} className="text-primary" size={20} />
          <span className="font-headline font-bold text-on-surface text-sm uppercase tracking-widest">
            {isEditMode ? "Edit Project" : "Create Project"}
          </span>
        </div>
        <button
          onClick={() => { resetForm(); close(); }}
          className="p-1 hover:bg-surface-dim transition-colors"
          aria-label={isEditMode ? "Close Edit Project" : "Close Create Project"}
        >
          <Icon name="close" size={18} />
        </button>
      </div>

      {/* Form */}
      <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-4">
        {/* Project Name */}
        <div className="flex flex-col gap-1">
          <label
            htmlFor="sidebar-project-name"
            className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant"
          >
            Project Name
          </label>
          <input
            ref={nameInputRef}
            id="sidebar-project-name"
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
            htmlFor="sidebar-project-description"
            className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant"
          >
            Description
          </label>
          <textarea
            id="sidebar-project-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            className="bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors resize-none"
            placeholder="Describe the project"
          />
        </div>

        {/* Owner */}
        <div className="flex flex-col gap-1">
          <label
            htmlFor="sidebar-project-owner"
            className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant"
          >
            Owner
          </label>
          <select
            id="sidebar-project-owner"
            value={owner}
            onChange={(e) => setOwner(e.target.value)}
            className="bg-surface-container-low border-b-2 border-outline px-2 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none transition-colors"
          >
            {OWNER_OPTIONS.map((o) => (
              <option key={o} value={o}>{o}</option>
            ))}
          </select>
        </div>

        {/* Environment */}
        <div className="flex flex-col gap-1">
          <label
            htmlFor="sidebar-project-environment"
            className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant"
          >
            Environment
          </label>
          <select
            id="sidebar-project-environment"
            value={environment}
            onChange={(e) => setEnvironment(e.target.value as Project["environment"])}
            className="bg-surface-container-low border-b-2 border-outline px-2 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none transition-colors"
          >
            {ENVIRONMENT_OPTIONS.map((env) => (
              <option key={env} value={env}>{env}</option>
            ))}
          </select>
        </div>

        {/* Tags */}
        <div className="flex flex-col gap-1">
          <label
            htmlFor="sidebar-project-tags"
            className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant"
          >
            Tags
          </label>
          <div className="flex items-center gap-2">
            <input
              id="sidebar-project-tags"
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
      </div>

      {/* Footer actions */}
      <div className="flex items-center justify-end gap-3 px-4 py-3 border-t border-outline-variant shrink-0">
        <button
          type="button"
          onClick={() => { resetForm(); close(); }}
          className="border border-outline-variant px-4 py-2 font-headline text-[length:var(--text-label-md)] uppercase tracking-widest text-on-surface transition-colors hover:bg-surface-container-low"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!name.trim()}
          className="px-4 py-2 bg-primary text-on-primary font-headline text-[length:var(--text-label-md)] uppercase tracking-widest transition-colors hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isEditMode ? "Save Changes" : "Create Project"}
        </button>
      </div>
    </aside>
  );
}
