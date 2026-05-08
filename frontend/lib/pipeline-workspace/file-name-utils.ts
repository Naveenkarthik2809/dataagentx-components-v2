import type { TemplateMode } from "./types";

/**
 * Derives a file name from a node label and template mode.
 *
 * - Lowercases the label
 * - Replaces spaces with hyphens
 * - Removes non-alphanumeric characters (except hyphens)
 * - Appends `.py` for python mode, `.sql` otherwise
 */
export function toFileName(label: string, templateMode: TemplateMode): string {
  const base = label
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "");
  const ext = templateMode === "python" ? ".py" : ".sql";
  return `${base}${ext}`;
}

/**
 * Reverses the file name derivation:
 * - Removes supported extensions (.sql, .py, .yaml, .json, .snowsql)
 * - Replaces hyphens with spaces
 * - Title-cases each word
 */
export function fromFileName(fileName: string): string {
  const withoutExt = fileName.replace(/\.(sql|py|yaml|json|snowsql)$/, "");
  return withoutExt
    .replace(/-/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Generates a unique file name by appending a numeric suffix (`-2`, `-3`, etc.)
 * if the base name already exists in the provided list.
 */
export function toFileNameUnique(
  label: string,
  templateMode: TemplateMode,
  existingNames: string[]
): string {
  const baseName = toFileName(label, templateMode);

  if (!existingNames.includes(baseName)) {
    return baseName;
  }

  const ext = templateMode === "python" ? ".py" : ".sql";
  const stem = baseName.replace(/\.(sql|py)$/, "");
  let suffix = 2;

  while (existingNames.includes(`${stem}-${suffix}${ext}`)) {
    suffix++;
  }

  return `${stem}-${suffix}${ext}`;
}
