"use client";

import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { useSystemRuntimesStore, type SystemRuntime } from "@/stores/system-runtimes-store";
import { usePipelineBuilderStore } from "@/stores/pipeline-builder-store";
import { usePipelineProjectsStore, type PipelineProject } from "@/stores/pipeline-projects-store";
import { useGitProvidersStore, type GitProviderDefinition } from "@/stores/git-providers-store";
import { usePipelineGitStore, type ImportFromRepoResult } from "@/stores/pipeline-git-store";
import { useGitHubStore, type GitHubRepo } from "@/stores/github-store";

// ── Template definitions ─────────────────────────────────────────────────────

interface PipelineTemplate {
  id: string;
  name: string;
  description: string;
  icon: string;
  type: string;
  pipelineType: "orchestration" | "transformation";
}

const templates: PipelineTemplate[] = [
  {
    id: "elt-standard",
    name: "Standard ELT Pipeline",
    description:
      "Extract data from sources, load into your target warehouse, then apply transformations. Includes deduplication, type-casting, and null-handling steps.",
    icon: "swap_horiz",
    type: "ELT",
    pipelineType: "orchestration",
  },
  {
    id: "streaming-realtime",
    name: "Real-Time Streaming",
    description:
      "Ingest streaming events from Kafka or similar sources, apply real-time transformations, and route to multiple destinations with low latency.",
    icon: "stream",
    type: "Streaming",
    pipelineType: "orchestration",
  },
];

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Map runtime type to a Material Symbol icon name */
function getRuntimeIcon(runtimeType: SystemRuntime["runtimeType"]): string {
  switch (runtimeType) {
    case "snowflake":
      return "ac_unit";
    case "databricks":
      return "electric_bolt";
    case "dataagentx":
      return "smart_toy";
    default:
      return "memory";
  }
}

/** Map runtime type to a short badge label */
function getRuntimeBadge(runtimeType: SystemRuntime["runtimeType"]): string {
  switch (runtimeType) {
    case "snowflake":
      return "SQL";
    case "databricks":
      return "Spark";
    case "dataagentx":
      return "AI";
    default:
      return runtimeType;
  }
}

/** Generate a URL-friendly slug from a name */
function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Map git provider name to a Material Symbol icon */
function getProviderIcon(provider: string): string {
  switch (provider) {
    case "github":
      return "code";
    case "gitlab":
      return "code_blocks";
    default:
      return "source";
  }
}

// ── Main component ───────────────────────────────────────────────────────────

interface PipelineOnboardingProps {
  /** Optional: pre-selected pipeline project (e.g. from project context) */
  selectedProject?: PipelineProject | null;
}

export function PipelineOnboarding({ selectedProject: propProject }: PipelineOnboardingProps = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();

  // ── Store hooks ──────────────────────────────────────────────────────────
  const { fetchRuntimes, getActiveRuntimes, loading: runtimesLoading, error: runtimesError } =
    useSystemRuntimesStore();
  const { createPipeline, loading: creatingPipeline } = usePipelineBuilderStore();
  const { createProject, data: projects, fetchProjects } = usePipelineProjectsStore();
  const {
    providers: gitProviders,
    loading: providersLoading,
    fetchProviders,
  } = useGitProvidersStore();
  const { createRepoAndPipeline, importFromZip, importFromRepo, checkRepoName, operationInProgress } = usePipelineGitStore();
  const {
    repos,
    loading: reposLoading,
    error: reposError,
    fetchReposByProvider,
  } = useGitHubStore();

  // ── Local state ──────────────────────────────────────────────────────────
  const [mode, setMode] = useState<"create" | "import">("create");
  const [importMethod, setImportMethod] = useState<"repo" | "zip" | null>(null);
  const [selectedTemplate, setSelectedTemplate] = useState<string | null>(null);
  const [selectedRuntimeId, setSelectedRuntimeId] = useState<string | null>(null);
  const [selectedProvider, setSelectedProvider] = useState<string | null>(null);
  const [pipelineName, setPipelineName] = useState("");
  const [nameValidation, setNameValidation] = useState<"idle" | "checking" | "valid" | "taken" | "invalid">("idle");
  const [nameFormatError, setNameFormatError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // ── Repo import state ────────────────────────────────────────────────────
  const [repoSearch, setRepoSearch] = useState("");
  const [selectedRepo, setSelectedRepo] = useState<GitHubRepo | null>(null);
  const [importingRepo, setImportingRepo] = useState(false);
  const [importErrors, setImportErrors] = useState<{ count: number; errors: string[] } | null>(null);
  const [importedPipelineId, setImportedPipelineId] = useState<string | null>(null);

  // ── Zip import state ─────────────────────────────────────────────────────
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [zipDragOver, setZipDragOver] = useState(false);
  const [zipFileError, setZipFileError] = useState<string | null>(null);
  const [zipPipelineName, setZipPipelineName] = useState("");
  const [zipProvider, setZipProvider] = useState<string | null>(null);
  const [zipNameValidation, setZipNameValidation] = useState<"idle" | "checking" | "valid" | "taken">("idle");
  const [zipImporting, setZipImporting] = useState(false);
  const [zipImportErrors, setZipImportErrors] = useState<string[]>([]);
  const zipFileInputRef = useRef<HTMLInputElement>(null);
  const zipNameCheckTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Debounce ref for name validation
  const nameCheckTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Check if we have a projectId from URL (coming from dashboard)
  const projectIdFromUrl = searchParams.get("projectId");
  const existingProject = projectIdFromUrl
    ? projects.find((p) => p.id === projectIdFromUrl) ?? null
    : propProject ?? null;

  // ── Fetch runtimes and projects on mount ─────────────────────────────────
  useEffect(() => {
    fetchRuntimes();
    fetchProjects();
    fetchProviders();
  }, [fetchRuntimes, fetchProjects, fetchProviders]);

  // ── Pre-select runtime from project's default_runtime_id ─────────────────
  useEffect(() => {
    if (existingProject?.default_runtime_id && !selectedRuntimeId) {
      setSelectedRuntimeId(existingProject.default_runtime_id);
    }
  }, [existingProject, selectedRuntimeId]);

  // ── Derived data ─────────────────────────────────────────────────────────
  const activeRuntimes = getActiveRuntimes();

  // Filter repos by search query (client-side)
  const filteredRepos = useMemo(() => {
    const repoList = Array.isArray(repos) ? repos : [];
    if (!repoSearch.trim()) return repoList;
    const query = repoSearch.toLowerCase();
    return repoList.filter(
      (r) =>
        r.name.toLowerCase().includes(query) ||
        (r.description && r.description.toLowerCase().includes(query))
    );
  }, [repos, repoSearch]);

  // ── Fetch repos when import method is "repo" or provider changes ────────
  useEffect(() => {
    if (importMethod === "repo" && selectedProvider) {
      fetchReposByProvider(selectedProvider);
      // Clear selection when provider changes
      setSelectedRepo(null);
      setRepoSearch("");
    }
  }, [importMethod, selectedProvider, fetchReposByProvider]);

  // ── Debounced name validation ────────────────────────────────────────────

  /**
   * Formats the raw input into a valid repo name:
   * - Converts to lowercase
   * - Replaces spaces and underscores with hyphens
   * - Strips any chars that aren't alphanumeric or hyphens
   * - Collapses consecutive hyphens
   * - Trims leading/trailing hyphens
   */
  const formatRepoName = useCallback((raw: string): string => {
    return raw
      .toLowerCase()
      .replace(/[\s_]+/g, "-")        // spaces and underscores → hyphens
      .replace(/[^a-z0-9-]/g, "")     // strip invalid chars
      .replace(/-{2,}/g, "-")         // collapse consecutive hyphens
      .replace(/^-+/, "")             // trim leading hyphens
      .replace(/-+$/, "")             // trim trailing hyphens
      .slice(0, 100);                 // max 100 chars
  }, []);

  /**
   * Validates a formatted name against the backend's rules:
   * - 1-100 chars, lowercase alphanumeric + hyphens
   * - Cannot start or end with a hyphen
   * Returns null if valid, or an error message string.
   */
  const validateRepoName = useCallback((name: string): string | null => {
    if (!name) return null; // empty = idle, not invalid
    if (name.length > 100) return "Name must be 100 characters or less";
    if (name.startsWith("-") || name.endsWith("-")) return "Cannot start or end with a hyphen";
    if (!/^[a-z0-9][a-z0-9-]*[a-z0-9]$/.test(name) && name.length > 1) {
      return "Only lowercase letters, numbers, and hyphens allowed";
    }
    if (name.length === 1 && !/^[a-z0-9]$/.test(name)) {
      return "Only lowercase letters and numbers allowed";
    }
    return null;
  }, []);

  const handleNameChange = useCallback(
    (rawValue: string) => {
      // Auto-format as the user types
      const formatted = formatRepoName(rawValue);
      setPipelineName(formatted);
      setNameValidation("idle");
      setNameFormatError(null);

      // Clear any pending timeout
      if (nameCheckTimeoutRef.current) {
        clearTimeout(nameCheckTimeoutRef.current);
        nameCheckTimeoutRef.current = null;
      }

      // Don't validate empty names or when no provider selected
      if (!formatted || !selectedProvider) return;

      // Client-side format validation (instant, no debounce)
      const formatError = validateRepoName(formatted);
      if (formatError) {
        setNameValidation("invalid");
        setNameFormatError(formatError);
        return;
      }

      // Name format is valid — debounce the availability check
      setNameValidation("checking");

      nameCheckTimeoutRef.current = setTimeout(async () => {
        try {
          const available = await checkRepoName(selectedProvider, formatted);
          setNameValidation(available ? "valid" : "taken");
        } catch {
          setNameValidation("idle");
        }
      }, 1000);
    },
    [selectedProvider, checkRepoName, formatRepoName, validateRepoName]
  );

  // Clean up timeout on unmount
  useEffect(() => {
    return () => {
      if (nameCheckTimeoutRef.current) {
        clearTimeout(nameCheckTimeoutRef.current);
      }
      if (zipNameCheckTimeoutRef.current) {
        clearTimeout(zipNameCheckTimeoutRef.current);
      }
    };
  }, []);

  // ── Zip import handlers ──────────────────────────────────────────────────

  const MAX_ZIP_SIZE_MB = 50;
  const MAX_ZIP_SIZE_BYTES = MAX_ZIP_SIZE_MB * 1024 * 1024;

  const validateZipFile = useCallback((file: File): string | null => {
    if (!file.name.endsWith(".zip")) {
      return "Only .zip files are accepted.";
    }
    if (file.size > MAX_ZIP_SIZE_BYTES) {
      return `File size exceeds the ${MAX_ZIP_SIZE_MB}MB limit.`;
    }
    return null;
  }, []);

  const handleZipFileSelect = useCallback(
    (file: File) => {
      const validationError = validateZipFile(file);
      if (validationError) {
        setZipFileError(validationError);
        setZipFile(null);
      } else {
        setZipFileError(null);
        setZipFile(file);
      }
    },
    [validateZipFile]
  );

  const handleZipDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setZipDragOver(false);
      const droppedFile = e.dataTransfer.files[0];
      if (droppedFile) {
        handleZipFileSelect(droppedFile);
      }
    },
    [handleZipFileSelect]
  );

  const handleZipDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setZipDragOver(true);
  }, []);

  const handleZipDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setZipDragOver(false);
  }, []);

  const handleZipInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) {
        handleZipFileSelect(file);
      }
    },
    [handleZipFileSelect]
  );

  const handleZipNameChange = useCallback(
    (value: string) => {
      setZipPipelineName(value);
      setZipNameValidation("idle");

      if (zipNameCheckTimeoutRef.current) {
        clearTimeout(zipNameCheckTimeoutRef.current);
        zipNameCheckTimeoutRef.current = null;
      }

      if (!value.trim() || !zipProvider) return;

      const nameRegex = /^[a-zA-Z0-9]([a-zA-Z0-9-]{0,98}[a-zA-Z0-9])?$/;
      if (!nameRegex.test(value)) return;

      setZipNameValidation("checking");

      zipNameCheckTimeoutRef.current = setTimeout(async () => {
        const available = await checkRepoName(zipProvider, value);
        setZipNameValidation(available ? "valid" : "taken");
      }, 500);
    },
    [zipProvider, checkRepoName]
  );

  const handleZipImport = async () => {
    if (!zipFile || !zipPipelineName.trim() || !zipProvider) return;

    setZipImporting(true);
    setError(null);
    setZipImportErrors([]);

    try {
      const result = await importFromZip(zipFile, zipPipelineName, zipProvider);

      if (result) {
        // Check for import errors
        if (result.importResult.errors.length > 0) {
          setZipImportErrors(result.importResult.errors);
          setZipImporting(false);
          return;
        }
        // Success — navigate to the builder with projectId
        router.replace(
          `/pipelines/builder?mode=canvas&projectId=${result.projectId}`,
          { scroll: false }
        );
      } else {
        setZipImporting(false);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "An unexpected error occurred");
      setZipImporting(false);
    }
  };

  // ── Repo import handler ──────────────────────────────────────────────────

  const handleRepoImport = async () => {
    if (!selectedRepo || !selectedProvider) return;

    setImportingRepo(true);
    setError(null);
    setImportErrors(null);

    try {
      const result = await importFromRepo({
        provider: selectedProvider,
        repoOwner: selectedRepo.owner,
        repoName: selectedRepo.name,
      });

      if (result) {
        // Check for partial import errors
        if (result.importResult.errors && result.importResult.errors.length > 0) {
          setImportErrors({
            count: result.importResult.errors.length,
            errors: result.importResult.errors,
          });
          setImportedPipelineId(result.pipelineId);
          setImportingRepo(false);
        } else {
          // Full success — navigate to builder with projectId to load all pipelines
          router.replace(
            `/pipelines/builder?mode=canvas&projectId=${result.projectId}`,
            { scroll: false }
          );
        }
      } else {
        setImportingRepo(false);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "An unexpected error occurred");
      setImportingRepo(false);
    }
  };

  const handleContinuePartialImport = () => {
    if (importedPipelineId) {
      router.replace(
        `/pipelines/builder?mode=canvas&pipelineId=${importedPipelineId}`,
        { scroll: false }
      );
    }
  };

  const handleCancelPartialImport = () => {
    setImportErrors(null);
    setImportedPipelineId(null);
    setSelectedRepo(null);
  };

  // ── Handlers ─────────────────────────────────────────────────────────────

  const handleCreate = async () => {
    if (!selectedRuntimeId) return;

    setCreating(true);
    setError(null);

    const selectedRuntimeObj = activeRuntimes.find((r) => r.id === selectedRuntimeId);
    const template = selectedTemplate
      ? templates.find((t) => t.id === selectedTemplate)
      : null;

    const projectName = template
      ? template.id === "elt-standard"
        ? "ELT Pipeline Project"
        : "Streaming Pipeline Project"
      : "Untitled Pipeline Project";

    const pipelineLabel = template
      ? template.id === "elt-standard"
        ? "Main Orchestration"
        : "Stream Orchestration"
      : "Main Orchestration";

    try {
      let projectId: string;

      if (existingProject) {
        // Use existing project from URL/prop
        projectId = existingProject.id;
      } else {
        // Step 1: Create the pipeline project first
        const createdProject = await createProject({
          name: projectName,
          slug: slugify(projectName) + "-" + Date.now(),
          description: template
            ? `Pipeline project for ${template.name.toLowerCase()}`
            : "Pipeline project",
          environment: "DEV",
          status: "draft",
          default_runtime_id: selectedRuntimeId,
          tags: template ? [template.type.toLowerCase()] : [],
        });

        if (!createdProject) {
          setError("Failed to create pipeline project. Please try again.");
          setCreating(false);
          return;
        }

        projectId = createdProject.id;
      }

      // If a Git provider is selected, create via pipeline-git-store
      if (selectedProvider && pipelineName.trim()) {
        const result = await createRepoAndPipeline({
          name: pipelineName.trim(),
          provider: selectedProvider,
          templateId: selectedTemplate ?? undefined,
          runtimeId: selectedRuntimeId,
          projectId,
        });

        if (result && result.pipelineId) {
          // Navigate to builder with the pipeline created by the git service
          router.replace(`/pipelines/builder?mode=canvas&projectId=${projectId}`, { scroll: false });
        } else {
          setError("Failed to create pipeline repository. Please try again.");
          setCreating(false);
        }
        return; // Skip the fallback createPipeline flow
      }

      // Fallback: Create pipeline without Git (original flow)
      const pipelineId = await createPipeline({
        name: pipelineLabel,
        pipelineType: template?.pipelineType ?? "orchestration",
        pipelineProjectId: projectId,
        systemRuntimeId: selectedRuntimeId,
        runtime: selectedRuntimeObj?.runtimeType ?? "dataagentx",
      });

      if (pipelineId) {
        router.replace(`/pipelines/builder?mode=canvas&projectId=${projectId}`, { scroll: false });
      } else {
        setError("Failed to create the initial pipeline. The project was created successfully.");
        setCreating(false);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "An unexpected error occurred");
      setCreating(false);
    }
  };

  // ── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="p-[var(--content-padding)] max-w-4xl mx-auto">
      {/* Header */}
      <header className="mb-12 text-center">
        <div className="w-16 h-16 bg-primary text-on-primary flex items-center justify-center font-headline font-bold text-2xl mx-auto mb-6">
          <Icon name="hub" size={32} />
        </div>
        <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface tracking-tight leading-none mb-4">
          {mode === "create" ? "Create a New Pipeline" : "Import Existing Pipeline"}
        </h1>
        <p className="text-lg text-on-surface-variant font-body max-w-xl mx-auto">
          {mode === "create"
            ? "Choose a template to get started quickly, or start from scratch with a blank canvas."
            : "Import a pipeline from an existing repository or a zip file."}
        </p>
      </header>

      {/* Creation mode toggle */}
      <div className="flex items-center justify-center mb-10" role="radiogroup" aria-label="Pipeline creation mode">
        <div className="inline-flex border-2 border-outline-variant/30 rounded-full p-1 bg-surface-container-lowest">
          <button
            type="button"
            role="radio"
            aria-checked={mode === "create"}
            onClick={() => {
              setMode("create");
              setImportMethod(null);
            }}
            className={`flex items-center gap-2 px-5 py-2 rounded-full font-label text-[length:var(--text-label-sm)] font-medium transition-all ${
              mode === "create"
                ? "bg-primary text-on-primary shadow-sm"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            <Icon name="add_circle" size={18} />
            Create as New
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={mode === "import"}
            onClick={() => setMode("import")}
            className={`flex items-center gap-2 px-5 py-2 rounded-full font-label text-[length:var(--text-label-sm)] font-medium transition-all ${
              mode === "import"
                ? "bg-primary text-on-primary shadow-sm"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            <Icon name="download" size={18} />
            Import Existing
          </button>
        </div>
      </div>

      {/* Existing project context banner */}
      {existingProject && (
        <div className="mb-8 p-4 border border-primary/20 bg-primary/5 rounded-lg flex items-center gap-3">
          <Icon name="folder" size={20} className="text-primary" filled />
          <div>
            <p className="font-label text-sm font-semibold text-on-surface">
              Adding pipeline to: {existingProject.name}
            </p>
          </div>
        </div>
      )}

      {/* ── Create as New mode ─────────────────────────────────────────────── */}
      {mode === "create" && (
        <>
          {/* Template cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {templates.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedTemplate(t.id)}
                className={`text-left p-8 border-2 rounded-xl transition-all relative ${
                  selectedTemplate === t.id
                    ? "border-primary bg-primary/5 shadow-sm"
                    : "border-outline-variant/30 bg-surface-container-lowest hover:border-outline-variant"
                }`}
              >
                {/* Radio indicator */}
                <div className={`absolute top-4 right-4 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors ${
                  selectedTemplate === t.id
                    ? "border-primary bg-primary"
                    : "border-outline-variant"
                }`}>
                  {selectedTemplate === t.id && (
                    <div className="w-2 h-2 rounded-full bg-on-primary" />
                  )}
                </div>
                <div className="w-12 h-12 bg-surface-container-low flex items-center justify-center mb-4 rounded-lg border border-outline-variant">
                  <Icon name={t.icon} size={24} className="text-primary" filled />
                </div>
                <div className="flex items-center gap-2 mb-2">
                  <h3 className="font-headline text-[length:var(--text-headline-md)] text-on-surface tracking-tight">
                    {t.name}
                  </h3>
                  <span className="text-xs font-medium rounded-full px-3 py-1 bg-surface-container-high text-on-surface">
                    {t.type}
                  </span>
                </div>
                <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
                  {t.description}
                </p>
              </button>
            ))}
          </div>

          {/* Runtime selector — dynamic from backend */}
          <div className="mt-8">
            <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant mb-3 block">
              Runtime
            </span>

            {/* Loading state */}
            {runtimesLoading && (
              <div className="flex items-center gap-2 text-on-surface-variant text-sm py-4">
                <Icon name="hourglass_empty" size={18} className="animate-spin" />
                <span>Loading available runtimes…</span>
              </div>
            )}

            {/* Error state */}
            {runtimesError && !runtimesLoading && (
              <div className="flex items-center gap-2 text-error text-sm py-4">
                <Icon name="error" size={18} />
                <span>Failed to load runtimes: {runtimesError}</span>
              </div>
            )}

            {/* Empty state — no active runtimes configured */}
            {!runtimesLoading && !runtimesError && activeRuntimes.length === 0 && (
              <div className="border-2 border-dashed border-outline-variant/40 rounded-lg p-6 text-center">
                <Icon name="warning" size={24} className="text-on-surface-variant mx-auto mb-2" />
                <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
                  No runtimes configured. Contact your administrator to set up a system runtime.
                </p>
              </div>
            )}

            {/* Runtime cards — rendered dynamically from backend data */}
            {!runtimesLoading && activeRuntimes.length > 0 && (
              <div className="flex items-center gap-3 flex-wrap" role="radiogroup" aria-label="Select runtime">
                {activeRuntimes.map((r) => {
                  const isSelected = selectedRuntimeId === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => setSelectedRuntimeId(r.id)}
                      className={`flex items-center gap-2.5 px-4 py-2.5 border-2 transition-colors ${
                        isSelected
                          ? "border-primary bg-primary/5"
                          : "border-outline-variant/30 bg-surface-container-lowest hover:border-outline-variant"
                      }`}
                    >
                      {/* Radio indicator */}
                      <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                        isSelected ? "border-primary bg-primary" : "border-outline-variant"
                      }`}>
                        {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-on-primary" />}
                      </div>
                      <Icon
                        name={getRuntimeIcon(r.runtimeType)}
                        size={18}
                        className={isSelected ? "text-primary" : "text-on-surface-variant"}
                        filled
                      />
                      <span
                        className={`font-headline text-[length:var(--text-label-lg)] tracking-tight ${
                          isSelected ? "text-primary" : "text-on-surface"
                        }`}
                      >
                        {r.name}
                      </span>
                      <span className="text-xs font-medium rounded-full px-3 py-1 bg-surface-container-high text-on-surface">
                        {getRuntimeBadge(r.runtimeType)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Git provider selector */}
          <div className="mt-8">
            <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant mb-3 block">
              Git Provider
            </span>

            {/* Loading state */}
            {providersLoading && (
              <div className="flex items-center gap-2 text-on-surface-variant text-sm py-4">
                <Icon name="hourglass_empty" size={18} className="animate-spin" />
                <span>Loading Git providers…</span>
              </div>
            )}

            {/* Empty state — no providers configured */}
            {!providersLoading && gitProviders.length === 0 && (
              <div className="border-2 border-dashed border-outline-variant/40 rounded-lg p-6 text-center">
                <Icon name="warning" size={24} className="text-on-surface-variant mx-auto mb-2" />
                <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant mb-2">
                  No Git provider configured for this workspace.
                </p>
                <a
                  href="/overview/integrations"
                  className="text-primary font-label text-sm font-medium hover:underline"
                >
                  Configure in workspace settings →
                </a>
              </div>
            )}

            {/* Provider cards */}
            {!providersLoading && gitProviders.length > 0 && (
              <div className="flex items-center gap-3 flex-wrap" role="radiogroup" aria-label="Select Git provider">
                {gitProviders.map((p) => {
                  const isSelected = selectedProvider === p.provider;
                  return (
                    <button
                      key={p.provider}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => {
                        setSelectedProvider(p.provider);
                        // Re-validate name when provider changes
                        if (pipelineName.trim()) {
                          handleNameChange(pipelineName);
                        }
                      }}
                      className={`flex items-center gap-2.5 px-4 py-2.5 border-2 transition-colors ${
                        isSelected
                          ? "border-primary bg-primary/5"
                          : "border-outline-variant/30 bg-surface-container-lowest hover:border-outline-variant"
                      }`}
                    >
                      {/* Radio indicator */}
                      <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                        isSelected ? "border-primary bg-primary" : "border-outline-variant"
                      }`}>
                        {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-on-primary" />}
                      </div>
                      <Icon
                        name={getProviderIcon(p.provider)}
                        size={18}
                        className={isSelected ? "text-primary" : "text-on-surface-variant"}
                        filled
                      />
                      <span
                        className={`font-headline text-[length:var(--text-label-lg)] tracking-tight ${
                          isSelected ? "text-primary" : "text-on-surface"
                        }`}
                      >
                        {p.display_name}
                      </span>
                      <span className="text-xs font-medium rounded-full px-3 py-1 bg-surface-container-high text-on-surface">
                        Git
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Pipeline name input with validation */}
          {selectedProvider && (
            <div className="mt-8">
              <label
                htmlFor="pipeline-name"
                className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant mb-3 block"
              >
                Pipeline Name
              </label>
              <div className="relative max-w-md">
                <input
                  id="pipeline-name"
                  type="text"
                  value={pipelineName}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="my-pipeline"
                  className="w-full px-4 py-2.5 border-2 border-outline-variant/30 bg-surface-container-lowest font-body text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors rounded-lg"
                  aria-describedby="pipeline-name-status"
                  aria-invalid={nameValidation === "taken" || nameValidation === "invalid"}
                />
                {/* Validation status icons */}
                <div className="absolute right-3 top-1/2 -translate-y-1/2">
                  {nameValidation === "checking" && (
                    <Icon name="progress_activity" size={18} className="text-on-surface-variant animate-spin" />
                  )}
                  {nameValidation === "valid" && (
                    <Icon name="check_circle" size={18} className="text-green-600" filled />
                  )}
                  {(nameValidation === "taken" || nameValidation === "invalid") && (
                    <Icon name="error" size={18} className="text-error" filled />
                  )}
                </div>
              </div>
              {/* Validation message */}
              <div id="pipeline-name-status" aria-live="polite">
                {nameValidation === "taken" && (
                  <p className="mt-2 text-sm text-error font-body flex items-center gap-1.5">
                    <Icon name="error" size={14} className="text-error" />
                    Repository name already taken
                  </p>
                )}
                {nameValidation === "invalid" && nameFormatError && (
                  <p className="mt-2 text-sm text-error font-body flex items-center gap-1.5">
                    <Icon name="error" size={14} className="text-error" />
                    {nameFormatError}
                  </p>
                )}
                {nameValidation === "valid" && (
                  <p className="mt-2 text-sm text-green-600 font-body flex items-center gap-1.5">
                    <Icon name="check" size={14} className="text-green-600" />
                    Name available
                  </p>
                )}
              </div>
              <p className="mt-2 text-xs text-on-surface-variant/70 font-body">
                Lowercase letters, numbers, and hyphens only. Auto-formats as you type.
              </p>
            </div>
          )}

          {/* Action */}
          <div className="flex items-center justify-center mt-8">
            <button
              type="button"
              onClick={handleCreate}
              disabled={!selectedRuntimeId || creating || creatingPipeline || operationInProgress === "create-repo" || !!(selectedProvider && (nameValidation !== "valid" || !pipelineName.trim()))}
              className="bg-primary text-on-primary font-label font-medium text-[length:var(--text-label-sm)] rounded-full px-8 py-3 shadow-sm hover:shadow-md transition-shadow disabled:opacity-50 disabled:pointer-events-none flex items-center gap-2"
            >
              {creating || creatingPipeline || operationInProgress === "create-repo" ? (
                <>
                  <Icon name="progress_activity" size={16} className="animate-spin" />
                  Creating…
                </>
              ) : selectedTemplate ? (
                "Use Template"
              ) : (
                "Start from Blank"
              )}
            </button>
          </div>
        </>
      )}

      {/* ── Import Existing mode ──────────────────────────────────────────────── */}
      {mode === "import" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Import from Repository card */}
          <button
            type="button"
            onClick={() => setImportMethod("repo")}
            className={`text-left p-8 border-2 rounded-xl transition-all relative ${
              importMethod === "repo"
                ? "border-primary bg-primary/5 shadow-sm"
                : "border-outline-variant/30 bg-surface-container-lowest hover:border-outline-variant"
            }`}
          >
            {/* Radio indicator */}
            <div className={`absolute top-4 right-4 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors ${
              importMethod === "repo"
                ? "border-primary bg-primary"
                : "border-outline-variant"
            }`}>
              {importMethod === "repo" && (
                <div className="w-2 h-2 rounded-full bg-on-primary" />
              )}
            </div>
            <div className="w-12 h-12 bg-surface-container-low flex items-center justify-center mb-4 rounded-lg border border-outline-variant">
              <Icon name="cloud_download" size={24} className="text-primary" filled />
            </div>
            <h3 className="font-headline text-[length:var(--text-headline-md)] text-on-surface tracking-tight mb-2">
              Import from Repository
            </h3>
            <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
              Connect to an existing Git repository and import a pipeline definition directly from your version-controlled source.
            </p>
          </button>

          {/* Import from Zip File card */}
          <button
            type="button"
            onClick={() => setImportMethod("zip")}
            className={`text-left p-8 border-2 rounded-xl transition-all relative ${
              importMethod === "zip"
                ? "border-primary bg-primary/5 shadow-sm"
                : "border-outline-variant/30 bg-surface-container-lowest hover:border-outline-variant"
            }`}
          >
            {/* Radio indicator */}
            <div className={`absolute top-4 right-4 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors ${
              importMethod === "zip"
                ? "border-primary bg-primary"
                : "border-outline-variant"
            }`}>
              {importMethod === "zip" && (
                <div className="w-2 h-2 rounded-full bg-on-primary" />
              )}
            </div>
            <div className="w-12 h-12 bg-surface-container-low flex items-center justify-center mb-4 rounded-lg border border-outline-variant">
              <Icon name="upload_file" size={24} className="text-primary" filled />
            </div>
            <h3 className="font-headline text-[length:var(--text-headline-md)] text-on-surface tracking-tight mb-2">
              Import Zip File
            </h3>
            <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
              Upload a zip file containing a pipeline definition. The system will create a new repository and push the contents as the initial commit.
            </p>
          </button>
        </div>
      )}

      {/* ── Repository import flow (shown when repo method selected) ─────── */}
      {mode === "import" && importMethod === "repo" && (
        <div className="mt-8 space-y-6">
          {/* Git provider selector */}
          <div>
            <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant mb-3 block">
              Git Provider
            </span>

            {providersLoading && (
              <div className="flex items-center gap-2 text-on-surface-variant text-sm py-4">
                <Icon name="hourglass_empty" size={18} className="animate-spin" />
                <span>Loading providers…</span>
              </div>
            )}

            {!providersLoading && gitProviders.length === 0 && (
              <div className="border-2 border-dashed border-outline-variant/40 rounded-lg p-6 text-center">
                <Icon name="warning" size={24} className="text-on-surface-variant mx-auto mb-2" />
                <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
                  No Git provider configured.{" "}
                  <a href="/settings/integrations" className="text-primary underline">
                    Configure a provider
                  </a>{" "}
                  in workspace settings.
                </p>
              </div>
            )}

            {!providersLoading && gitProviders.length > 0 && (
              <div className="flex items-center gap-3 flex-wrap" role="radiogroup" aria-label="Select git provider">
                {gitProviders.map((p) => {
                  const isSelected = selectedProvider === p.provider;
                  return (
                    <button
                      key={p.provider}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => setSelectedProvider(p.provider)}
                      className={`flex items-center gap-2.5 px-4 py-2.5 border-2 transition-colors ${
                        isSelected
                          ? "border-primary bg-primary/5"
                          : "border-outline-variant/30 bg-surface-container-lowest hover:border-outline-variant"
                      }`}
                    >
                      <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                        isSelected ? "border-primary bg-primary" : "border-outline-variant"
                      }`}>
                        {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-on-primary" />}
                      </div>
                      <Icon
                        name={getProviderIcon(p.provider)}
                        size={18}
                        className={isSelected ? "text-primary" : "text-on-surface-variant"}
                        filled
                      />
                      <span
                        className={`font-headline text-[length:var(--text-label-lg)] tracking-tight ${
                          isSelected ? "text-primary" : "text-on-surface"
                        }`}
                      >
                        {p.display_name}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Repository list with search */}
          {selectedProvider && (
            <div>
              <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant mb-3 block">
                Select Repository
              </span>

              {/* Search input */}
              <div className="relative mb-4">
                <Icon
                  name="search"
                  size={18}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant"
                />
                <input
                  type="text"
                  placeholder="Search repositories…"
                  value={repoSearch}
                  onChange={(e) => setRepoSearch(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 border-2 border-outline-variant/30 bg-surface-container-lowest rounded-lg text-sm font-body text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:border-primary transition-colors"
                  aria-label="Search repositories"
                />
                {repoSearch && (
                  <button
                    type="button"
                    onClick={() => setRepoSearch("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface"
                    aria-label="Clear search"
                  >
                    <Icon name="close" size={16} />
                  </button>
                )}
              </div>

              {/* Loading state */}
              {reposLoading && (
                <div className="flex items-center gap-2 text-on-surface-variant text-sm py-6 justify-center">
                  <Icon name="hourglass_empty" size={18} className="animate-spin" />
                  <span>Loading repositories…</span>
                </div>
              )}

              {/* Error state */}
              {reposError && !reposLoading && (
                <div className="flex items-center gap-2 text-error text-sm py-4">
                  <Icon name="error" size={18} />
                  <span>{reposError}</span>
                </div>
              )}

              {/* Empty state */}
              {!reposLoading && !reposError && filteredRepos.length === 0 && repos.length > 0 && (
                <div className="text-center py-6 text-on-surface-variant text-sm">
                  No repositories match &quot;{repoSearch}&quot;
                </div>
              )}

              {!reposLoading && !reposError && repos.length === 0 && (
                <div className="border-2 border-dashed border-outline-variant/40 rounded-lg p-6 text-center">
                  <Icon name="folder_off" size={24} className="text-on-surface-variant mx-auto mb-2" />
                  <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
                    No repositories found for this provider.
                  </p>
                </div>
              )}

              {/* Scrollable repo list */}
              {!reposLoading && filteredRepos.length > 0 && (
                <div className="max-h-72 overflow-y-auto border-2 border-outline-variant/30 rounded-xl divide-y divide-outline-variant/20">
                  {filteredRepos.map((repo) => {
                    const isSelected = selectedRepo?.fullName === repo.fullName;
                    return (
                      <button
                        key={repo.fullName}
                        type="button"
                        onClick={() => setSelectedRepo(isSelected ? null : repo)}
                        disabled={importingRepo}
                        className={`w-full text-left px-4 py-3 flex items-center gap-3 transition-colors ${
                          isSelected
                            ? "bg-primary/5 border-l-4 border-l-primary"
                            : "hover:bg-surface-container-low border-l-4 border-l-transparent"
                        } ${importingRepo ? "opacity-50 pointer-events-none" : ""}`}
                        aria-selected={isSelected}
                      >
                        <Icon
                          name={repo.private ? "lock" : "public"}
                          size={16}
                          className={isSelected ? "text-primary" : "text-on-surface-variant"}
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className={`font-label text-sm font-medium truncate ${
                              isSelected ? "text-primary" : "text-on-surface"
                            }`}>
                              {repo.name}
                            </span>
                            <span className={`text-xs font-medium rounded-full px-2 py-0.5 shrink-0 ${
                              repo.private
                                ? "bg-warning-container text-on-warning-container"
                                : "bg-surface-container-high text-on-surface-variant"
                            }`}>
                              {repo.private ? "Private" : "Public"}
                            </span>
                          </div>
                          {repo.description && (
                            <p className="text-xs text-on-surface-variant truncate mt-0.5">
                              {repo.description}
                            </p>
                          )}
                        </div>
                        {isSelected && (
                          <Icon name="check_circle" size={20} className="text-primary shrink-0" filled />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Import button */}
              {selectedRepo && !importErrors && (
                <div className="flex items-center justify-center mt-6">
                  <button
                    type="button"
                    onClick={handleRepoImport}
                    disabled={importingRepo || operationInProgress !== null}
                    className="bg-primary text-on-primary font-label font-medium text-[length:var(--text-label-sm)] rounded-full px-8 py-3 shadow-sm hover:shadow-md transition-shadow disabled:opacity-50 disabled:pointer-events-none flex items-center gap-2 min-w-[140px] justify-center"
                  >
                    {importingRepo || operationInProgress === "import-repo" ? (
                      <>
                        <Icon name="progress_activity" size={16} className="animate-spin" />
                        <span>Importing…</span>
                      </>
                    ) : (
                      <>
                        <Icon name="cloud_download" size={16} />
                        <span>Import</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ── Partial import error summary ──────────────────────────────── */}
          {importErrors && (
            <div className="border-2 border-warning/40 bg-warning/5 rounded-xl p-6 space-y-4">
              <div className="flex items-start gap-3">
                <Icon name="warning" size={24} className="text-warning shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-headline text-sm font-semibold text-on-surface mb-1">
                    Partial Import — {importErrors.count} error{importErrors.count !== 1 ? "s" : ""} encountered
                  </h4>
                  <p className="font-body text-xs text-on-surface-variant">
                    Some files could not be deserialized. You can continue with the successfully imported items or cancel.
                  </p>
                </div>
              </div>

              {/* Error list */}
              <div className="max-h-40 overflow-y-auto bg-surface-container-lowest rounded-lg border border-outline-variant/20 divide-y divide-outline-variant/10">
                {importErrors.errors.map((errMsg, idx) => (
                  <div key={idx} className="px-3 py-2 flex items-start gap-2">
                    <Icon name="error_outline" size={14} className="text-error shrink-0 mt-0.5" />
                    <span className="font-mono text-xs text-on-surface-variant break-all">
                      {errMsg}
                    </span>
                  </div>
                ))}
              </div>

              {/* Action buttons */}
              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleContinuePartialImport}
                  className="bg-primary text-on-primary font-label font-medium text-[length:var(--text-label-sm)] rounded-full px-6 py-2.5 shadow-sm hover:shadow-md transition-shadow"
                >
                  Continue with Partial Import
                </button>
                <button
                  type="button"
                  onClick={handleCancelPartialImport}
                  className="border-2 border-outline-variant/30 text-on-surface font-label font-medium text-[length:var(--text-label-sm)] rounded-full px-6 py-2.5 hover:border-outline-variant transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Zip import form (shown when zip method selected) ───────────────── */}
      {mode === "import" && importMethod === "zip" && (
        <div className="mt-8 space-y-6">
          {/* Drag-and-drop file zone */}
          <div>
            <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant mb-3 block">
              Pipeline Zip File
            </span>
            <div
              onDrop={handleZipDrop}
              onDragOver={handleZipDragOver}
              onDragLeave={handleZipDragLeave}
              onClick={() => zipFileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  zipFileInputRef.current?.click();
                }
              }}
              aria-label="Upload zip file"
              className={`relative flex flex-col items-center justify-center p-10 border-2 rounded-xl cursor-pointer transition-all ${
                zipDragOver
                  ? "border-primary bg-primary/5 border-solid"
                  : zipFile
                    ? "border-primary/50 bg-primary/5 border-dashed"
                    : "border-outline-variant/40 bg-surface-container-lowest border-dashed hover:border-outline-variant"
              }`}
            >
              <input
                ref={zipFileInputRef}
                type="file"
                accept=".zip"
                onChange={handleZipInputChange}
                className="hidden"
                aria-hidden="true"
              />
              {zipFile ? (
                <>
                  <Icon name="check_circle" size={32} className="text-primary mb-3" filled />
                  <p className="font-label text-sm font-medium text-on-surface">
                    {zipFile.name}
                  </p>
                  <p className="font-body text-xs text-on-surface-variant mt-1">
                    {(zipFile.size / (1024 * 1024)).toFixed(2)} MB
                  </p>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setZipFile(null);
                      setZipFileError(null);
                      if (zipFileInputRef.current) {
                        zipFileInputRef.current.value = "";
                      }
                    }}
                    className="mt-2 text-xs text-on-surface-variant hover:text-error transition-colors"
                  >
                    Remove file
                  </button>
                </>
              ) : (
                <>
                  <Icon name="upload_file" size={32} className="text-on-surface-variant mb-3" />
                  <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant text-center">
                    Drag and drop a .zip file here, or click to browse
                  </p>
                  <p className="font-body text-xs text-on-surface-variant/60 mt-2">
                    Max file size: {MAX_ZIP_SIZE_MB}MB
                  </p>
                </>
              )}
            </div>
            {zipFileError && (
              <div className="mt-2 flex items-center gap-1.5">
                <Icon name="error" size={14} className="text-error shrink-0" />
                <p className="font-body text-xs text-error">{zipFileError}</p>
              </div>
            )}
          </div>

          {/* Pipeline name input */}
          <div>
            <label
              htmlFor="zip-pipeline-name"
              className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant mb-2 block"
            >
              Pipeline Name
            </label>
            <div className="relative">
              <input
                id="zip-pipeline-name"
                type="text"
                value={zipPipelineName}
                onChange={(e) => handleZipNameChange(e.target.value)}
                placeholder="my-pipeline"
                maxLength={100}
                className="w-full px-4 py-2.5 border-2 border-outline-variant/30 rounded-lg bg-surface-container-lowest text-on-surface font-body text-sm placeholder:text-on-surface-variant/50 focus:outline-none focus:border-primary transition-colors"
              />
              {/* Validation indicators */}
              <div className="absolute right-3 top-1/2 -translate-y-1/2">
                {zipNameValidation === "checking" && (
                  <Icon name="hourglass_empty" size={16} className="text-on-surface-variant animate-spin" />
                )}
                {zipNameValidation === "valid" && (
                  <Icon name="check_circle" size={16} className="text-primary" filled />
                )}
                {zipNameValidation === "taken" && (
                  <Icon name="cancel" size={16} className="text-error" filled />
                )}
              </div>
            </div>
            {zipNameValidation === "taken" && (
              <p className="mt-1 font-body text-xs text-error">
                Repository name already taken
              </p>
            )}
            <p className="mt-1 font-body text-xs text-on-surface-variant/60">
              1–100 characters, alphanumeric and hyphens only
            </p>
          </div>

          {/* Git provider selector */}
          <div>
            <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant mb-3 block">
              Git Provider
            </span>

            {providersLoading && (
              <div className="flex items-center gap-2 text-on-surface-variant text-sm py-2">
                <Icon name="hourglass_empty" size={16} className="animate-spin" />
                <span>Loading providers…</span>
              </div>
            )}

            {!providersLoading && gitProviders.length === 0 && (
              <div className="border-2 border-dashed border-outline-variant/40 rounded-lg p-4 text-center">
                <Icon name="warning" size={20} className="text-on-surface-variant mx-auto mb-1" />
                <p className="font-body text-xs text-on-surface-variant">
                  No Git provider configured.{" "}
                  <a
                    href="/settings/integrations"
                    className="text-primary hover:underline"
                  >
                    Configure in workspace settings
                  </a>
                </p>
              </div>
            )}

            {!providersLoading && gitProviders.length > 0 && (
              <div className="flex items-center gap-3 flex-wrap" role="radiogroup" aria-label="Select Git provider">
                {gitProviders.map((p) => {
                  const isSelected = zipProvider === p.provider;
                  return (
                    <button
                      key={p.provider}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => {
                        setZipProvider(p.provider);
                        // Re-validate name with new provider
                        if (zipPipelineName.trim()) {
                          handleZipNameChange(zipPipelineName);
                        }
                      }}
                      className={`flex items-center gap-2.5 px-4 py-2.5 border-2 rounded-lg transition-colors ${
                        isSelected
                          ? "border-primary bg-primary/5"
                          : "border-outline-variant/30 bg-surface-container-lowest hover:border-outline-variant"
                      }`}
                    >
                      <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                        isSelected ? "border-primary bg-primary" : "border-outline-variant"
                      }`}>
                        {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-on-primary" />}
                      </div>
                      <Icon
                        name={p.icon || "source"}
                        size={18}
                        className={isSelected ? "text-primary" : "text-on-surface-variant"}
                        filled
                      />
                      <span
                        className={`font-headline text-[length:var(--text-label-lg)] tracking-tight ${
                          isSelected ? "text-primary" : "text-on-surface"
                        }`}
                      >
                        {p.display_name}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Import errors display */}
          {zipImportErrors.length > 0 && (
            <div className="p-4 border border-error/30 bg-error/5 rounded-lg">
              <div className="flex items-center gap-2 mb-2">
                <Icon name="error" size={18} className="text-error shrink-0" />
                <p className="font-label text-sm font-medium text-error">
                  Import failed — invalid zip contents
                </p>
              </div>
              <ul className="list-disc list-inside space-y-1 ml-6">
                {zipImportErrors.map((err, i) => (
                  <li key={i} className="font-body text-xs text-error/80">
                    {err}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Import button */}
          <div className="flex items-center justify-center pt-2">
            <button
              type="button"
              onClick={handleZipImport}
              disabled={
                !zipFile ||
                !zipPipelineName.trim() ||
                !zipProvider ||
                zipNameValidation === "taken" ||
                zipNameValidation === "checking" ||
                zipImporting ||
                operationInProgress === "import-zip"
              }
              className="bg-primary text-on-primary font-label font-medium text-[length:var(--text-label-sm)] rounded-full px-8 py-3 shadow-sm hover:shadow-md transition-shadow disabled:opacity-50 disabled:pointer-events-none min-w-[140px]"
            >
              {zipImporting || operationInProgress === "import-zip" ? (
                <span className="flex items-center justify-center gap-2">
                  <Icon name="progress_activity" size={16} className="animate-spin" />
                  Importing…
                </span>
              ) : (
                "Import"
              )}
            </button>
          </div>
        </div>
      )}

      {/* Error message (shared across modes) */}
      {error && (
        <div className="mt-6 p-3 border border-error/30 bg-error/5 flex items-center gap-2">
          <Icon name="error" size={18} className="text-error shrink-0" />
          <p className="font-body text-sm text-error">{error}</p>
        </div>
      )}
    </div>
  );
}
