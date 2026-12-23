import { prisma } from "./prisma";
import { WIKI_ARTICLES, WIKI_SECTIONS } from "./wiki-content";
import { parseContent, type WikiArticle, type WikiSection } from "./wiki-types";
import { DEFAULT_DIRECTORY_ICON, ROOT_DIRECTORY_NAME } from "./material-icons";

const SEED_KEY = "WIKI_SEEDED";
const ICON_MIGRATION_KEY = "WIKI_ICON_MIGRATION_V2";

type WikiArticleRow = {
  id: string;
  slug: string;
  section: string;
  title: string;
  icon: string;
  updated: string;
  content: string;
  published: boolean;
  order: number;
};

type WikiSectionRow = {
  id: string;
  name: string;
  icon: string;
  description: string;
  order: number;
  parentId: string | null;
  isRoot: boolean;
};

function mapArticle(row: WikiArticleRow): WikiArticle {
  return {
    id: row.id,
    slug: row.slug,
    section: row.section,
    title: row.title,
    icon: row.icon,
    updated: row.updated,
    content: parseContent(row.content),
    published: row.published,
    order: row.order,
  };
}

export function mapSection(row: WikiSectionRow): WikiSection {
  return {
    id: row.id,
    name: row.name,
    icon: row.icon,
    description: row.description,
    order: row.order,
    parentId: row.parentId,
    isRoot: row.isRoot,
  };
}

/**
 * Ensure the root directory exists and every legacy section has a parent.
 * Safe to run on every request: it is cheap when the tree is already set up.
 */
export async function ensureWikiTree(): Promise<WikiSection> {
  let root = await prisma.wikiSection.findFirst({ where: { isRoot: true } });
  if (!root) {
    root = await prisma.wikiSection.upsert({
      where: { name: ROOT_DIRECTORY_NAME },
      update: { isRoot: true },
      create: {
        name: ROOT_DIRECTORY_NAME,
        icon: DEFAULT_DIRECTORY_ICON,
        description: "Wiki root directory",
        order: 0,
        isRoot: true,
      },
    });
  }

  await prisma.wikiSection.updateMany({
    where: { parentId: null, isRoot: false },
    data: { parentId: root.id },
  });

  // One-time cleanup: the seeded UltimateImprovements section used a different
  // legacy icon (a plug) than the other wiki sections. Normalize every legacy
  // folder/plug directory icon to the shared Material folder icon so all
  // sections look consistent.
  const migrated = await prisma.setting.findUnique({ where: { key: ICON_MIGRATION_KEY } });
  if (!migrated) {
    await prisma.wikiSection.updateMany({
      where: { icon: { in: ["fa-solid fa-plug", "fa-solid fa-folder", "folder"] } },
      data: { icon: DEFAULT_DIRECTORY_ICON },
    });
    await prisma.setting.upsert({
      where: { key: ICON_MIGRATION_KEY },
      update: {},
      create: { key: ICON_MIGRATION_KEY, value: "1" },
    });
  }

  return mapSection(root);
}

/**
 * Seed sections and articles from the original file-based content once.
 * The WIKI_SEEDED setting prevents re-seeding after an admin deletes content.
 */
export async function ensureWikiSeeded(): Promise<void> {
  const seeded = await prisma.setting.findUnique({ where: { key: SEED_KEY } });
  if (seeded) {
    await ensureWikiTree();
    return;
  }

  for (let i = 0; i < WIKI_SECTIONS.length; i++) {
    const s = WIKI_SECTIONS[i];
    await prisma.wikiSection.upsert({
      where: { name: s.name },
      update: {},
      create: {
        name: s.name,
        icon: s.icon,
        description: s.description,
        order: i,
      },
    });
  }

  for (let i = 0; i < WIKI_ARTICLES.length; i++) {
    const a = WIKI_ARTICLES[i];
    await prisma.wikiArticle.upsert({
      where: { slug: a.slug },
      update: {},
      create: {
        slug: a.slug,
        section: a.section,
        title: a.title,
        icon: a.icon,
        updated: a.updated,
        content: a.content,
        published: true,
        order: i,
      },
    });
  }

  await prisma.setting.upsert({
    where: { key: SEED_KEY },
    update: {},
    create: { key: SEED_KEY, value: "1" },
  });

  await ensureWikiTree();
}

/** Public wiki sections (DB-backed, static fallback on DB error). */
export async function getWikiSections(): Promise<WikiSection[]> {
  try {
    await ensureWikiSeeded();
    const rows = await prisma.wikiSection.findMany({
      orderBy: [{ order: "asc" }, { name: "asc" }],
    });
    return rows.map(mapSection);
  } catch (err) {
    console.error("Wiki sections load error:", err);
    return [
      {
        id: "fallback-root",
        name: "/",
        icon: DEFAULT_DIRECTORY_ICON,
        description: "Wiki root directory",
        order: 0,
        parentId: null,
        isRoot: true,
      },
      ...WIKI_SECTIONS.map((section, index) => ({
        ...section,
        id: `fallback-${index}`,
        order: index,
        parentId: "fallback-root",
        isRoot: false,
      })),
    ];
  }
}

/** Public wiki articles (published only unless includeUnpublished). */
export async function getWikiArticles(includeUnpublished = false): Promise<WikiArticle[]> {
  try {
    await ensureWikiSeeded();
    const rows = await prisma.wikiArticle.findMany({
      where: includeUnpublished ? {} : { published: true },
      orderBy: [{ order: "asc" }, { title: "asc" }],
    });
    return rows.map(mapArticle);
  } catch (err) {
    console.error("Wiki articles load error:", err);
    return WIKI_ARTICLES.map((a) => ({ ...a, published: true, order: 0 }));
  }
}

/** Single published wiki article by slug, or null. */
export async function getWikiArticle(slug: string): Promise<WikiArticle | null> {
  try {
    await ensureWikiSeeded();
    const row = await prisma.wikiArticle.findFirst({
      where: { slug, published: true },
    });
    return row ? mapArticle(row) : null;
  } catch (err) {
    console.error("Wiki article load error:", err);
    return WIKI_ARTICLES.find((a) => a.slug === slug) ?? null;
  }
}
