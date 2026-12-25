import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermissionApi } from "@/lib/auth-utils";
import { hasPermission, WIKI_PERMISSIONS } from "@/lib/permissions";
import { ensureWikiTree } from "@/lib/wiki";
import { DEFAULT_ARTICLE_ICON } from "@/lib/material-icons";
import {
  blocksToMarkdown,
  isValidSlug,
  parseContent,
  sanitizeContent,
  sanitizeIcon,
  slugify,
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

// PUT /api/admin/wiki/[id] — update an article
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requirePermissionApi(WIKI_PERMISSIONS);
  if (error) return error;

  try {
    await ensureWikiTree();
    const { id } = await params;
    const existing = await prisma.wikiArticle.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Article not found" }, { status: 404 });
    }

    const body = await req.json();
    const changesContent =
      body.title !== undefined ||
      body.slug !== undefined ||
      body.section !== undefined ||
      body.content !== undefined ||
      body.blocks !== undefined ||
      body.icon !== undefined ||
      body.updated !== undefined ||
      body.order !== undefined;
    const changesPublish = typeof body.published === "boolean" && body.published !== existing.published;
    const required: Array<"wiki.edit" | "wiki.publish"> = [];
    if (changesContent || !changesPublish) required.push("wiki.edit");
    if (changesPublish) required.push("wiki.publish");
    const missing = required.filter((permission) => !hasPermission(user, permission));
    if (missing.length > 0) {
      return NextResponse.json(
        { error: `Missing permission: ${missing.join(" + ")}`, code: "missing_permission", required: missing },
        { status: 403 },
      );
    }

    const title =
      typeof body.title === "string" ? body.title.trim() : existing.title;
    if (!title) {
      return NextResponse.json({ error: "Title is required" }, { status: 400 });
    }
    if (title.length > 200) {
      return NextResponse.json({ error: "Title is too long (max 200 characters)" }, { status: 400 });
    }

    let slug = existing.slug;
    if (body.slug !== undefined) {
      const rawSlug = typeof body.slug === "string" ? body.slug.trim().toLowerCase() : "";
      slug = rawSlug || slugify(title);
    }
    if (!isValidSlug(slug)) {
      return NextResponse.json(
        { error: "Slug may only contain lowercase letters, numbers and single hyphens" },
        { status: 400 }
      );
    }
    if (slug !== existing.slug) {
      const clash = await prisma.wikiArticle.findUnique({ where: { slug } });
      if (clash) {
        return NextResponse.json({ error: "An article with this slug already exists" }, { status: 409 });
      }
    }

    let section = existing.section;
    if (body.section !== undefined) {
      section = typeof body.section === "string" ? body.section.trim() : "";
      const sectionRow = await prisma.wikiSection.findUnique({ where: { name: section } });
      if (!sectionRow) {
        return NextResponse.json({ error: "Selected section does not exist" }, { status: 400 });
      }
    }

    const content = resolveContent(body, parseContent(existing.content));
    if (content === null) {
      return NextResponse.json({ error: "Invalid article content" }, { status: 400 });
    }

    const icon =
      body.icon !== undefined
        ? sanitizeIcon(body.icon, DEFAULT_ARTICLE_ICON)
        : existing.icon;
    const updated =
      body.updated !== undefined
        ? typeof body.updated === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.updated)
          ? body.updated
          : existing.updated
        : existing.updated;
    const published =
      typeof body.published === "boolean" ? body.published : existing.published;
    const order =
      body.order !== undefined && Number.isFinite(Number(body.order))
        ? Math.trunc(Number(body.order))
        : existing.order;

    const article = await prisma.wikiArticle.update({
      where: { id },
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

    return NextResponse.json(serializeArticle(article));
  } catch (err) {
    console.error("Admin wiki update error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// DELETE /api/admin/wiki/[id] — delete an article
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { error } = await requirePermissionApi("wiki.delete");
  if (error) return error;

  try {
    const { id } = await params;
    const result = await prisma.wikiArticle.deleteMany({ where: { id } });
    if (result.count === 0) {
      return NextResponse.json({ error: "Article not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Admin wiki delete error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
