import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermissionApi } from "@/lib/auth-utils";
import { sendNewsToDiscord } from "@/lib/discord";
import { NEWS_PERMISSIONS, hasPermission } from "@/lib/permissions";

function createSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .trim()
    .slice(0, 80) || "post";
}

// GET /api/news
export async function GET(req: NextRequest) {
  // Drafts are only visible to users with at least one news permission.
  const { user } = await requirePermissionApi(NEWS_PERMISSIONS).catch(() => ({ user: null }));
  const news = await prisma.news.findMany({
    where: user ? {} : { published: true },
    orderBy: { createdAt: "desc" },
    include: { author: { select: { name: true, image: true } } },
    take: 50,
  });

  return NextResponse.json(news);
}

// POST /api/news
export async function POST(req: NextRequest) {
  const { session, user, error } = await requirePermissionApi("news.create");
  if (error) return error;

  try {
    const body = await req.json();
    const { title, content, image, published } = body;

    if (!title || !content) {
      return NextResponse.json({ error: "Title and content are required" }, { status: 400 });
    }
    if (published !== false && !hasPermission(user, "news.publish")) {
      return NextResponse.json(
        { error: "Missing permission: news.publish", code: "missing_permission", required: ["news.publish"] },
        { status: 403 },
      );
    }

    let slug = createSlug(title);

    const existing = await prisma.news.findUnique({ where: { slug } });
    if (existing) {
      slug = `${slug}-${Date.now().toString(36)}`;
    }

    const news = await prisma.news.create({
      data: {
        title,
        content,
        slug,
        image: image || null,
        published: published ?? true,
        authorId: session!.user.id,
      },
    });

    // Sync to Discord
    if (news.published) {
      const siteUrl = process.env.NEXTAUTH_URL || "http://localhost:3000";
      const newsUrl = `${siteUrl}/news/${news.slug}`;
      const synced = await sendNewsToDiscord(news.title, news.content, newsUrl);

      if (synced) {
        await prisma.news.update({
          where: { id: news.id },
          data: { syncedToDiscord: true },
        });
        news.syncedToDiscord = true;
      }
    }

    return NextResponse.json(news, { status: 201 });
  } catch (err) {
    console.error("News create error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// PUT /api/news
export async function PUT(req: NextRequest) {
  const { user, error } = await requirePermissionApi(NEWS_PERMISSIONS);
  if (error) return error;

  try {
    const body = await req.json();
    const { id, title, content, image, published } = body;

    if (!id) {
      return NextResponse.json({ error: "ID is required" }, { status: 400 });
    }
    const existing = await prisma.news.findUnique({ where: { id }, select: { published: true } });
    if (!existing) {
      return NextResponse.json({ error: "News article not found" }, { status: 404 });
    }
    const changesContent = title !== undefined || content !== undefined || image !== undefined;
    const changesPublish = published !== undefined && published !== existing.published;
    const required: Array<"news.edit" | "news.publish"> = [];
    if (changesContent) required.push("news.edit");
    if (changesPublish) required.push("news.publish");
    if (required.length === 0) required.push("news.edit");
    const missing = required.filter((permission) => !hasPermission(user, permission));
    if (missing.length > 0) {
      return NextResponse.json(
        { error: `Missing permission: ${missing.join(" or ")}`, code: "missing_permission", required: missing },
        { status: 403 },
      );
    }

    const news = await prisma.news.update({
      where: { id },
      data: {
        ...(title && { title, slug: createSlug(title) }),
        ...(content !== undefined && { content }),
        ...(image !== undefined && { image }),
        ...(published !== undefined && { published }),
      },
    });

    return NextResponse.json(news);
  } catch (err) {
    console.error("News update error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// DELETE /api/news
export async function DELETE(req: NextRequest) {
  const { error } = await requirePermissionApi("news.delete");
  if (error) return error;

  try {
    const searchParams = req.nextUrl.searchParams;
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "ID is required" }, { status: 400 });
    }

    await prisma.news.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("News delete error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
