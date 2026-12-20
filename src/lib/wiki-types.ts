// Shared wiki types and validation helpers. Safe to import from both server
// and client components (no Prisma or Node-only imports).

export type WikiBlock =
  | { type: "p"; text: string }
  | { type: "h2"; text: string }
  | { type: "h3"; text: string }
  | { type: "list"; items: string[] }
  | { type: "code"; text: string }
  | { type: "note"; text: string };

export type WikiBlockType = WikiBlock["type"];

export const WIKI_BLOCK_TYPES: { type: WikiBlockType; label: string; icon: string }[] = [
  { type: "p", label: "Paragraph", icon: "fa-solid fa-paragraph" },
  { type: "h2", label: "Heading 2", icon: "fa-solid fa-heading" },
  { type: "h3", label: "Heading 3", icon: "fa-solid fa-h" },
  { type: "list", label: "List", icon: "fa-solid fa-list-ul" },
  { type: "code", label: "Code", icon: "fa-solid fa-code" },
  { type: "note", label: "Note", icon: "fa-solid fa-circle-info" },
];

export interface WikiArticle {
  id?: string;
  slug: string;
  section: string;
  title: string;
  icon: string;
  updated: string;
  blocks: WikiBlock[];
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

export const MAX_BLOCKS = 200;
export const MAX_TEXT_LENGTH = 20000;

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

/** Validate an unknown value as a WikiBlock (returns null when invalid). */
export function sanitizeBlock(input: unknown): WikiBlock | null {
  if (!input || typeof input !== "object") return null;
  const b = input as Record<string, unknown>;
  const type = b.type;
  if (type === "list") {
    if (!Array.isArray(b.items)) return null;
    const items = b.items
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.slice(0, MAX_TEXT_LENGTH))
      .filter((item) => item.trim().length > 0);
    return { type: "list", items };
  }
  if (type === "p" || type === "h2" || type === "h3" || type === "code" || type === "note") {
    if (typeof b.text !== "string") return null;
    return { type, text: b.text.slice(0, MAX_TEXT_LENGTH) };
  }
  return null;
}

/** Validate an unknown value as an array of WikiBlocks. Returns null when invalid. */
export function sanitizeBlocks(input: unknown): WikiBlock[] | null {
  if (!Array.isArray(input)) return null;
  if (input.length > MAX_BLOCKS) return null;
  const blocks: WikiBlock[] = [];
  for (const raw of input) {
    const block = sanitizeBlock(raw);
    if (!block) return null;
    blocks.push(block);
  }
  return blocks;
}

/** Parse the JSON stored in WikiArticle.blocks. Bad data degrades to []. */
export function parseBlocks(raw: string): WikiBlock[] {
  try {
    const parsed = JSON.parse(raw);
    return sanitizeBlocks(parsed) ?? [];
  } catch {
    return [];
  }
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}
