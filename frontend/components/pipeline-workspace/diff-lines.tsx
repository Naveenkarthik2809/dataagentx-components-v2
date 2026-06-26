/**
 * DiffLines — Reusable side-by-side diff line viewer with green/red highlighting.
 *
 * Highlights lines that are unique to one side:
 * - Local side: unique lines get red background (these are "removed" from remote's perspective)
 * - Remote side: unique lines get green background (these are "added" from remote's perspective)
 */

interface DiffLinesProps {
  /** Content to display */
  content: string;
  /** Content from the other side (used to determine which lines are unique) */
  otherContent: string;
  /** Which side this panel represents */
  side: "local" | "remote";
}

export function DiffLines({ content, otherContent, side }: DiffLinesProps) {
  const lines = content.split("\n");
  const otherLines = new Set(otherContent.split("\n"));

  return (
    <pre className="text-[11px] font-mono leading-[1.6] px-1 py-2 m-0 min-h-full">
      {lines.map((line, idx) => {
        const isUnique = line.trim() !== "" && !otherLines.has(line);
        const bgClass = isUnique
          ? side === "local"
            ? "bg-red-500/15 border-l-2 border-red-400"
            : "bg-green-500/15 border-l-2 border-green-400"
          : "";
        return (
          <div key={idx} className={`flex ${bgClass}`}>
            <span className="w-8 shrink-0 text-right pr-2 text-on-surface-variant/40 select-none">
              {idx + 1}
            </span>
            <span className={`flex-1 px-1 whitespace-pre ${isUnique ? (side === "local" ? "text-red-300" : "text-green-300") : "text-on-surface-variant"}`}>
              {line || " "}
            </span>
          </div>
        );
      })}
    </pre>
  );
}
