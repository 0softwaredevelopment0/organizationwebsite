import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermissionApi } from "@/lib/auth-utils";
import { WIKI_PERMISSIONS } from "@/lib/permissions";
import { ensureWikiTree, ensureWikiSeeded, mapSection } from "@/lib/wiki";
import { DEFAULT_DIRECTORY_ICON, ROOT_DIRECTORY_NAME } from "@/lib/material-icons";
import { isValidDirectoryName, sanitizeIcon } from "@/lib/wiki-types";

export const dynamic = "force-dynamic";

// GET /api/admin/wiki/sections — list all directories (including the root)
export async function GET() {
  const { error } = await requirePermissionApi(WIKI_PERMISSIONS);
  if (error) return error;

  try {
    await ensureWikiSeeded();
    const sections = await prisma.wikiSection.findMany({
      orderBy: [{ order: "asc" }, { name: "asc" }],
    });
    return NextResponse.json(sections.map(mapSection));
  } catch (err) {
    console.error("Admin wiki sections load error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// POST /api/admin/wiki/sections — create a directory (defaults to the root level)
export async function POST(req: NextRequest) {
  const { error } = await requirePermissionApi("wiki.create");
  if (error) return error;

  try {
    const root = await ensureWikiTree();
    const body = await req.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) {
      return NextResponse.json({ error: "Directory name is required" }, { status: 400 });
    }
    if (name === ROOT_DIRECTORY_NAME) {
      return NextResponse.json({ error: "The root directory already exists" }, { status: 400 });
    }
    if (!isValidDirectoryName(name)) {
      return NextResponse.json(
        { error: "Directory name must be 1-100 characters and cannot contain slashes" },
        { status: 400 }
      );
    }

    const existing = await prisma.wikiSection.findUnique({ where: { name } });
    if (existing) {
      return NextResponse.json({ error: "A directory with this name already exists" }, { status: 409 });
    }

    const rawParentId = typeof body.parentId === "string" ? body.parentId.trim() : "";
    const parentId = rawParentId || root.id || "";
    const parent = await prisma.wikiSection.findUnique({ where: { id: parentId } });
    if (!parent) {
      return NextResponse.json({ error: "Parent directory does not exist" }, { status: 400 });
    }

    const icon = sanitizeIcon(body.icon, DEFAULT_DIRECTORY_ICON);
    const description =
      typeof body.description === "string" ? body.description.trim().slice(0, 500) : "";
    const order = Number.isFinite(Number(body.order)) ? Math.trunc(Number(body.order)) : 0;

    const section = await prisma.wikiSection.create({
      data: { name, icon, description, order, parentId, isRoot: false },
    });

    return NextResponse.json(mapSection(section), { status: 201 });
  } catch (err) {
    console.error("Admin wiki section create error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
