import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermissionApi } from "@/lib/auth-utils";
import { hasPermission, WIKI_PERMISSIONS } from "@/lib/permissions";
import { ensureWikiSeeded, ensureWikiTree } from "@/lib/wiki";
import { DEFAULT_ARTICLE_ICON } from "@/lib/material-icons";
import {
  blocksToMarkdown,
  isValidSlug,
  parseContent,
  sanitizeContent,
  sanitizeIcon,
  slugify,
  todayIso,
} from "@/lib/wiki-types";

export const dynamic = "force-dynamic";

function serializeArticle(row: {
  id: string;
  slug: string;
  section: string;
  title: string;
  icon: string;
  updated: string;
  content: string;
  published: boolean;
  order: number;
}) {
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

// GET /api/admin/wiki — all sections and articles (including drafts)
export async function GET() {
  const { error } = await requirePermissionApi(WIKI_PERMISSIONS);
  if (error) return error;

  try {
    await ensureWikiSeeded();
    const [sections, articles] = await Promise.all([
      prisma.wikiSection.findMany({ orderBy: [{ order: "asc" }, { name: "asc" }] }),
      prisma.wikiArticle.findMany({ orderBy: [{ order: "asc" }, { title: "asc" }] }),
    ]);
    return NextResponse.json({
      sections,
      articles: articles.map(serializeArticle),
    });
  } catch (err) {
    console.error("Admin wiki load error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// POST /api/admin/wiki — create an article
export async function POST(req: NextRequest) {
  const { user, error } = await requirePermissionApi("wiki.create");
  if (error) return error;

  try {
    await ensureWikiTree();
    const body = await req.json();

    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (!title) {
      return NextResponse.json({ error: "Title is required" }, { status: 400 });
    }
    if (title.length > 200) {
      return NextResponse.json({ error: "Title is too long (max 200 characters)" }, { status: 400 });
    }

    const rawSlug = typeof body.slug === "string" ? body.slug.trim().toLowerCase() : "";
    const slug = rawSlug || slugify(title);
    if (!isValidSlug(slug)) {
      return NextResponse.json(
        { error: "Slug may only contain lowercase letters, numbers and single hyphens" },
        { status: 400 }
      );
    }

    const section = typeof body.section === "string" ? body.section.trim() : "";
    if (!section) {
      return NextResponse.json({ error: "Section is required" }, { status: 400 });
    }
    const sectionRow = await prisma.wikiSection.findUnique({ where: { name: section } });
    if (!sectionRow) {
      return NextResponse.json({ error: "Selected section does not exist" }, { status: 400 });
    }

    const content = resolveContent(body, "");
    if (content === null) {
      return NextResponse.json({ error: "Invalid article content" }, { status: 400 });
    }

    const existing = await prisma.wikiArticle.findUnique({ where: { slug } });
    if (existing) {
      return NextResponse.json({ error: "An article with this slug already exists" }, { status: 409 });
    }

    const icon = sanitizeIcon(body.icon, DEFAULT_ARTICLE_ICON);
    const updated =
      typeof body.updated === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.updated)
        ? body.updated
        : todayIso();
    const published = typeof body.published === "boolean" ? body.published : true;
    if (published && !hasPermission(user, "wiki.publish")) {
      return NextResponse.json(
        { error: "Missing permission: wiki.publish", code: "missing_permission", required: ["wiki.publish"] },
        { status: 403 },
      );
    }
    const order = Number.isFinite(Number(body.order)) ? Math.trunc(Number(body.order)) : 0;

    const article = await prisma.wikiArticle.create({
      data: {
        slug,
        section,
        title,
        icon,
        updated,
        content,
        published,
        order,
      },
    });

    return NextResponse.json(serializeArticle(article), { status: 201 });
  } catch (err) {
    console.error("Admin wiki create error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

/** Read Markdown from `content`, accepting legacy block arrays for old clients. */
function resolveContent(body: Record<string, unknown>, fallback: string): string | null {
  if (body.content !== undefined) {
    return sanitizeContent(body.content);
  }
  if (Array.isArray(body.blocks)) {
    return sanitizeContent(blocksToMarkdown(JSON.stringify(body.blocks)));
  }
  return fallback;
}
