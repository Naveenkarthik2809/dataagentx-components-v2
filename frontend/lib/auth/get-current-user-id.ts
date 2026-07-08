/**
 * Extracts the current user's ID (sub claim) from the access_token cookie.
 * Returns an empty string if no token or parsing fails.
 */
export function getCurrentUserId(): string {
  if (typeof window === "undefined") return "";
  const match = document.cookie
    .split("; ")
    .find((c) => c.startsWith("access_token="));
  if (!match) return "";
  const token = decodeURIComponent(match.split("=")[1]);
  if (!token) return "";
  try {
    const payload = JSON.parse(atob(token.split(".")[1]));
    return (payload.sub as string) ?? "";
  } catch {
    return "";
  }
}
