// License footer defaults and URL validation. Safe to import from both server
// and client components (no Prisma or Node-only imports).

export const DEFAULT_LICENSE_LABEL = "AGPL-3.0";
export const DEFAULT_LICENSE_URL =
  "https://github.com/0softwaredevelopment0/OrganizationWebsite/blob/main/LICENSE.md";

/** Only allow absolute http(s) URLs for the footer license link. */
export function isSafeLicenseUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  try {
    const url = new URL(trimmed);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}
