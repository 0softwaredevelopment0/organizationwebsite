import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermissionApi } from "@/lib/auth-utils";
import { ensureWikiTree, mapSection } from "@/lib/wiki";
import { DEFAULT_DIRECTORY_ICON, ROOT_DIRECTORY_NAME } from "@/lib/material-icons";
import { collectDescendantIds } from "@/lib/wiki-tree";
import { isValidDirectoryName, sanitizeIcon } from "@/lib/wiki-types";

export const dynamic = "force-dynamic";

// PUT /api/admin/wiki/sections/[id] — update a directory (rename/move included)
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { error } = await requirePermissionApi("wiki.edit");
  if (error) return error;

  try {
    const root = await ensureWikiTree();
    const { id } = await params;
    const existing = await prisma.wikiSection.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Directory not found" }, { status: 404 });
    }

    const body = await req.json();

    let name = existing.name;
    if (!existing.isRoot && body.name !== undefined) {
      name = typeof body.name === "string" ? body.name.trim() : "";
      if (!name) {
        return NextResponse.json({ error: "Directory name is required" }, { status: 400 });
      }
      if (name === ROOT_DIRECTORY_NAME) {
        return NextResponse.json({ error: "This name is reserved for the root directory" }, { status: 400 });
      }
      if (!isValidDirectoryName(name)) {
        return NextResponse.json(
          { error: "Directory name must be 1-100 characters and cannot contain slashes" },
          { status: 400 }
        );
      }
      if (name !== existing.name) {
        const clash = await prisma.wikiSection.findUnique({ where: { name } });
        if (clash) {
          return NextResponse.json({ error: "A directory with this name already exists" }, { status: 409 });
        }
      }
    }

    let parentId = existing.parentId;
    if (!existing.isRoot && body.parentId !== undefined) {
      const requested = typeof body.parentId === "string" ? body.parentId.trim() : "";
      const targetParentId = requested || root.id || "";
      const allSections = await prisma.wikiSection.findMany();
      const descendants = collectDescendantIds(allSections, existing.id);
      if (targetParentId === existing.id || descendants.has(targetParentId)) {
        return NextResponse.json(
          { error: "A directory cannot be moved inside itself or its subdirectories" },
          { status: 400 }
        );
      }
      const parent = allSections.find((section) => section.id === targetParentId);
      if (!parent) {
        return NextResponse.json({ error: "Parent directory does not exist" }, { status: 400 });
      }
      parentId = targetParentId;
    }

    const icon =
      body.icon !== undefined
        ? sanitizeIcon(body.icon, DEFAULT_DIRECTORY_ICON)
        : existing.icon;
    const description =
      !existing.isRoot && body.description !== undefined
        ? typeof body.description === "string"
          ? body.description.trim().slice(0, 500)
          : ""
        : body.description !== undefined && typeof body.description === "string"
          ? body.description.trim().slice(0, 500)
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
        data: {
          name: existing.isRoot ? existing.name : name,
          icon,
          description,
          order,
          parentId: existing.isRoot ? existing.parentId : parentId,
        },
      });
    });

    return NextResponse.json(mapSection(section));
  } catch (err) {
    console.error("Admin wiki section update error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

/** Collect the directory itself plus all nested subdirectories. */
function collectSubtree<T extends { id: string; parentId?: string | null }>(all: T[], id: string): T[] {
  const byId = new Map(all.map((item) => [item.id, item]));
  const childrenByParent = new Map<string, T[]>();
  for (const item of all) {
    if (!item.parentId) continue;
    const list = childrenByParent.get(item.parentId) || [];
    list.push(item);
    childrenByParent.set(item.parentId, list);
  }
  const result: T[] = [];
  const stack: T[] = [];
  const root = byId.get(id);
  if (root) stack.push(root);
  const seen = new Set<string>();
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (seen.has(current.id)) continue;
    seen.add(current.id);
    result.push(current);
    for (const child of childrenByParent.get(current.id) || []) stack.push(child);
  }
  return result;
}

// DELETE /api/admin/wiki/sections/[id] — recursively delete a directory.
// Pass ?cascade=1 to confirm removal of nested subdirectories and articles.
// The root directory can never be deleted (use /api/admin/wiki/reset instead).
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { error } = await requirePermissionApi("wiki.delete");
  if (error) return error;

  try {
    await ensureWikiTree();
    const { id } = await params;
    const existing = await prisma.wikiSection.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Directory not found" }, { status: 404 });
    }
    if (existing.isRoot) {
      return NextResponse.json(
        { error: "The root directory cannot be deleted. Use Recreate to reset the wiki." },
        { status: 400 }
      );
    }

    const allSections = await prisma.wikiSection.findMany();
    const subtree = collectSubtree(allSections, id).sort(
      (a, b) => Number(a.isRoot) - Number(b.isRoot)
    );
    const names = subtree.map((section) => section.name);
    const articleCount = await prisma.wikiArticle.count({
      where: { section: { in: names } },
    });
    const subdirectoryCount = Math.max(0, subtree.length - 1);

    const cascade = req.nextUrl.searchParams.get("cascade") === "1";
    if (!cascade && (articleCount > 0 || subdirectoryCount > 0)) {
      return NextResponse.json(
        {
          error: `This directory contains ${subdirectoryCount} subdirector${subdirectoryCount === 1 ? "y" : "ies"} and ${articleCount} article${articleCount === 1 ? "" : "s"}. Confirm the deletion to remove them all.`,
          articleCount,
          subdirectoryCount,
        },
        { status: 409 }
      );
    }

    const descendantIds = subtree.filter((section) => section.id !== id).map((section) => section.id);
    const deletedArticles = await prisma.$transaction(async (tx) => {
      const removed =
        articleCount > 0
          ? await tx.wikiArticle.deleteMany({ where: { section: { in: names } } })
          : { count: 0 };
      if (descendantIds.length > 0) {
        await tx.wikiSection.deleteMany({ where: { id: { in: descendantIds } } });
      }
      await tx.wikiSection.delete({ where: { id } });
      return removed.count;
    });

    return NextResponse.json({
      success: true,
      deletedArticles,
      deletedDirectories: subtree.length,
    });
  } catch (err) {
    console.error("Admin wiki section delete error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
