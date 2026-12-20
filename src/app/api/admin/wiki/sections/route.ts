import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminApi } from "@/lib/auth-utils";

export const dynamic = "force-dynamic";

// GET /api/admin/wiki/sections — list sections
export async function GET() {
  const { error } = await requireAdminApi();
  if (error) return error;

  try {
    const sections = await prisma.wikiSection.findMany({
      orderBy: [{ order: "asc" }, { name: "asc" }],
    });
    return NextResponse.json(sections);
  } catch (err) {
    console.error("Admin wiki sections load error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// POST /api/admin/wiki/sections — create a section
export async function POST(req: NextRequest) {
  const { error } = await requireAdminApi();
  if (error) return error;

  try {
    const body = await req.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) {
      return NextResponse.json({ error: "Section name is required" }, { status: 400 });
    }
    if (name.length > 100) {
      return NextResponse.json({ error: "Section name is too long (max 100 characters)" }, { status: 400 });
    }

    const existing = await prisma.wikiSection.findUnique({ where: { name } });
    if (existing) {
      return NextResponse.json({ error: "A section with this name already exists" }, { status: 409 });
    }

    const icon =
      typeof body.icon === "string" && body.icon.trim()
        ? body.icon.trim().slice(0, 100)
        : "fa-solid fa-folder";
    const description =
      typeof body.description === "string" ? body.description.trim().slice(0, 500) : "";
    const order = Number.isFinite(Number(body.order)) ? Math.trunc(Number(body.order)) : 0;

    const section = await prisma.wikiSection.create({
      data: { name, icon, description, order },
    });

    return NextResponse.json(section, { status: 201 });
  } catch (err) {
    console.error("Admin wiki section create error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
