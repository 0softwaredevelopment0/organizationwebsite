import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminApi } from "@/lib/auth-utils";

export const dynamic = "force-dynamic";

// PUT /api/admin/wiki/sections/[id] — update a section (renaming updates its articles)
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAdminApi();
  if (error) return error;

  try {
    const { id } = await params;
    const existing = await prisma.wikiSection.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Section not found" }, { status: 404 });
    }

    const body = await req.json();
    const name = typeof body.name === "string" ? body.name.trim() : existing.name;
    if (!name) {
      return NextResponse.json({ error: "Section name is required" }, { status: 400 });
    }
    if (name.length > 100) {
      return NextResponse.json({ error: "Section name is too long (max 100 characters)" }, { status: 400 });
    }
    if (name !== existing.name) {
      const clash = await prisma.wikiSection.findUnique({ where: { name } });
      if (clash) {
        return NextResponse.json({ error: "A section with this name already exists" }, { status: 409 });
      }
    }

    const icon =
      body.icon !== undefined
        ? typeof body.icon === "string" && body.icon.trim()
          ? body.icon.trim().slice(0, 100)
          : "fa-solid fa-folder"
        : existing.icon;
    const description =
      body.description !== undefined
        ? typeof body.description === "string"
          ? body.description.trim().slice(0, 500)
          : ""
        : existing.description;
    const order =
      body.order !== undefined && Number.isFinite(Number(body.order))
        ? Math.trunc(Number(body.order))
        : existing.order;

    const section = await prisma.$transaction(async (tx) => {
      if (name !== existing.name) {
        await tx.wikiArticle.updateMany({
          where: { section: existing.name },
          data: { section: name },
        });
      }
      return tx.wikiSection.update({
        where: { id },
        data: { name, icon, description, order },
      });
    });

    return NextResponse.json(section);
  } catch (err) {
    console.error("Admin wiki section update error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// DELETE /api/admin/wiki/sections/[id] — delete a section
// Pass ?cascade=1 to also delete the articles that belong to it. Without it a
// non-empty section is protected and returns 409.
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAdminApi();
  if (error) return error;

  try {
    const { id } = await params;
    const existing = await prisma.wikiSection.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Section not found" }, { status: 404 });
    }

    const cascade = req.nextUrl.searchParams.get("cascade") === "1";
    const articleCount = await prisma.wikiArticle.count({
      where: { section: existing.name },
    });
    if (articleCount > 0 && !cascade) {
      return NextResponse.json(
        {
          error: `This section still has ${articleCount} article(s). Confirm the deletion to remove the section together with its articles.`,
          articleCount,
        },
        { status: 409 }
      );
    }

    const deletedArticles = await prisma.$transaction(async (tx) => {
      const removed =
        articleCount > 0
          ? await tx.wikiArticle.deleteMany({ where: { section: existing.name } })
          : { count: 0 };
      await tx.wikiSection.delete({ where: { id } });
      return removed.count;
    });

    return NextResponse.json({ success: true, deletedArticles });
  } catch (err) {
    console.error("Admin wiki section delete error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
