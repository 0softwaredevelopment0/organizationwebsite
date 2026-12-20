// Shared wiki types and validation helpers. Safe to import from both server
// and client components (no Prisma or Node-only imports).

export interface WikiArticle {
  id?: string;
  slug: string;
  section: string;
  title: string;
  icon: string;
  updated: string;
  /** Markdown source of the article. */
  content: string;
  published?: boolean;
  order?: number;
}

export interface WikiSection {
  id?: string;
  name: string;
  icon: string;
  description: string;
  order?: number;
}

export const MAX_CONTENT_LENGTH = 100000;

/** Legacy block shape kept only so old rows can be converted to Markdown. */
export type LegacyWikiBlock =
  | { type: "p"; text: string }
  | { type: "h2"; text: string }
  | { type: "h3"; text: string }
  | { type: "list"; items: string[] }
  | { type: "code"; text: string }
  | { type: "note"; text: string };

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "article"
  );
}

export function isValidSlug(value: string): boolean {
  return value.length > 0 && value.length <= 80 && SLUG_RE.test(value);
}

/** Validate/normalise Markdown content. Returns null when the value is not a string. */
export function sanitizeContent(input: unknown): string | null {
  if (typeof input !== "string") return null;
  return input.slice(0, MAX_CONTENT_LENGTH);
}

/** Read Markdown content from a stored row (bad data degrades to ""). */
export function parseContent(raw: string | null | undefined): string {
  if (typeof raw !== "string") return "";
  return raw.slice(0, MAX_CONTENT_LENGTH);
}

/** Convert the legacy JSON block array into a Markdown document. */
export function blocksToMarkdown(raw: string): string {
  let blocks: LegacyWikiBlock[];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return "";
    blocks = parsed.filter(
      (b): b is LegacyWikiBlock => !!b && typeof b === "object" && typeof (b as { type?: unknown }).type === "string"
    );
  } catch {
    return "";
  }

  const parts: string[] = [];
  for (const block of blocks) {
    switch (block.type) {
      case "h2":
        if (block.text?.trim()) parts.push(`## ${block.text.trim()}`);
        break;
      case "h3":
        if (block.text?.trim()) parts.push(`### ${block.text.trim()}`);
        break;
      case "list": {
        const items = (block.items || [])
          .map((item) => item.trim())
          .filter(Boolean)
          .map((item) => `- ${item}`);
        if (items.length > 0) parts.push(items.join("\n"));
        break;
      }
      case "code":
        if (block.text) parts.push(`\`\`\`\n${block.text}\n\`\`\``);
        break;
      case "note":
        if (block.text?.trim()) {
          const quoted = block.text
            .trim()
            .split("\n")
            .map((line) => `> ${line}`)
            .join("\n");
          parts.push(quoted);
        }
        break;
      case "p":
      default:
        if (block.text?.trim()) parts.push(block.text.trim());
        break;
    }
  }
  return parts.join("\n\n");
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}
