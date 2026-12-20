import { prisma } from "./prisma";
import { WIKI_ARTICLES, WIKI_SECTIONS } from "./wiki-content";
import { parseBlocks, type WikiArticle, type WikiSection } from "./wiki-types";

const SEED_KEY = "WIKI_SEEDED";

type WikiArticleRow = {
  id: string;
  slug: string;
  section: string;
  title: string;
  icon: string;
  updated: string;
  blocks: string;
  published: boolean;
  order: number;
};

function mapArticle(row: WikiArticleRow): WikiArticle {
  return {
    id: row.id,
    slug: row.slug,
    section: row.section,
    title: row.title,
    icon: row.icon,
    updated: row.updated,
    blocks: parseBlocks(row.blocks),
    published: row.published,
    order: row.order,
  };
}

/**
 * Seed sections and articles from the original file-based content once.
 * The WIKI_SEEDED setting prevents re-seeding after an admin deletes content.
 */
export async function ensureWikiSeeded(): Promise<void> {
  const seeded = await prisma.setting.findUnique({ where: { key: SEED_KEY } });
  if (seeded) return;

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
        blocks: JSON.stringify(a.blocks),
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
}

/** Public wiki sections (DB-backed, static fallback on DB error). */
export async function getWikiSections(): Promise<WikiSection[]> {
  try {
    await ensureWikiSeeded();
    const rows = await prisma.wikiSection.findMany({
      orderBy: [{ order: "asc" }, { name: "asc" }],
    });
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      icon: row.icon,
      description: row.description,
      order: row.order,
    }));
  } catch (err) {
    console.error("Wiki sections load error:", err);
    return WIKI_SECTIONS;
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
