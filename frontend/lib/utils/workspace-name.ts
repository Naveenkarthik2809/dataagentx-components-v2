const WORKSPACE_SUFFIX = "'s Workspace";

/** Strip the "'s Workspace" suffix to get the base name for editing */
export function stripWorkspaceSuffix(name: string): string {
  if (name.endsWith(WORKSPACE_SUFFIX)) {
    return name.slice(0, -WORKSPACE_SUFFIX.length);
  }
  return name;
}

/** Append "'s Workspace" suffix, avoiding double-append (idempotent) */
export function appendWorkspaceSuffix(baseName: string): string {
  if (baseName.endsWith(WORKSPACE_SUFFIX)) {
    return baseName;
  }
  return baseName + WORKSPACE_SUFFIX;
}

/**
 * Format a workspace name for display by appending "'s Workspace" suffix.
 * The stored name is just the base name (e.g., "Tony"),
 * but we display it as "Tony's Workspace" in the UI.
 */
export function displayWorkspaceName(name: string): string {
  if (!name) return "";
  // If it already has the suffix (legacy data), return as-is
  if (name.endsWith(WORKSPACE_SUFFIX)) {
    return name;
  }
  return name + WORKSPACE_SUFFIX;
}
