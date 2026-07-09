/** Shared helpers for mock data generators */

let counter = 0;

/** Generate a deterministic UUID-like string for mock data */
export function mockId(prefix: string): string {
  counter++;
  const hex = counter.toString(16).padStart(12, "0");
  return `${prefix}-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}-${Date.now().toString(16).slice(-12)}`;
}

/** Generate an ISO timestamp offset by N days from a base date */
export function daysAgo(n: number): string {
  const d = new Date("2025-01-15T10:00:00Z");
  d.setDate(d.getDate() - n);
  return d.toISOString();
}

/** Pick a random item from an array */
export function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}
