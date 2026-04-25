"use client";

import { useMemo } from "react";

/** SQL keywords to highlight in bold primary color */
const SQL_KEYWORDS = new Set([
  "SELECT", "FROM", "WHERE", "JOIN", "GROUP", "BY", "ORDER", "ON", "AS",
  "AND", "OR", "NOT", "IN", "IS", "NULL", "SUM", "COUNT", "AVG", "MIN",
  "MAX", "CASE", "WHEN", "THEN", "ELSE", "END", "LEFT", "RIGHT", "INNER",
  "HAVING",
]);

interface Token {
  text: string;
  type: "keyword" | "string" | "number" | "plain";
}

/**
 * Tokenise a single line of SQL into keyword / string-literal / number / plain spans.
 *
 * The regex walks left-to-right, matching (in priority order):
 *   1. Single-quoted string literals  →  'anything'
 *   2. Numeric literals               →  42, 3.14
 *   3. Word tokens                    →  SELECT, column_name
 *   4. Everything else (whitespace, operators, punctuation)
 */
function tokeniseLine(line: string): Token[] {
  const tokens: Token[] = [];
  const re = /('(?:[^'\\]|\\.)*')|(\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_]\w*\b)|([^'"\w]+)/g;
  let m: RegExpExecArray | null;

  while ((m = re.exec(line)) !== null) {
    const [full, str, num, word] = m;
    if (str) {
      tokens.push({ text: str, type: "string" });
    } else if (num) {
      tokens.push({ text: num, type: "number" });
    } else if (word) {
      tokens.push({
        text: word,
        type: SQL_KEYWORDS.has(word.toUpperCase()) ? "keyword" : "plain",
      });
    } else {
      tokens.push({ text: full, type: "plain" });
    }
  }
  return tokens;
}

const TOKEN_CLASS: Record<Token["type"], string> = {
  keyword: "text-primary font-bold",
  string: "text-tertiary",
  number: "text-secondary",
  plain: "text-on-surface",
};

export interface SqlDisplayProps {
  code: string;
  className?: string;
}

export function SqlDisplay({ code, className = "" }: SqlDisplayProps) {
  const lines = useMemo(() => code.split("\n"), [code]);

  return (
    <div
      className={`bg-surface-container-low overflow-auto font-mono text-[length:var(--text-body-sm)] ${className}`}
      role="region"
      aria-label="SQL code"
    >
      <table className="w-full border-collapse">
        <tbody>
          {lines.map((line, i) => (
            <tr key={i} className="leading-6">
              <td
                className="select-none border-r border-outline-variant px-3 text-right text-on-surface-variant"
                aria-hidden="true"
              >
                {i + 1}
              </td>
              <td className="px-3 whitespace-pre">
                {tokeniseLine(line).map((tok, j) => (
                  <span key={j} className={TOKEN_CLASS[tok.type]}>
                    {tok.text}
                  </span>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
