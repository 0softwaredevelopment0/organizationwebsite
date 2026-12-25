import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermissionApi } from "@/lib/auth-utils";
import { mapSection } from "@/lib/wiki";
import { DEFAULT_DIRECTORY_ICON, ROOT_DIRECTORY_NAME } from "@/lib/material-icons";

export const dynamic = "force-dynamic";

// POST /api/admin/wiki/reset — recreate the root directory and wipe the whole wiki
export async function POST() {
  const { error } = await requirePermissionApi("wiki.delete");
  if (error) return error;

  try {
    const root = await prisma.$transaction(async (tx) => {
      const deletedArticles = await tx.wikiArticle.deleteMany({});
      const deletedSections = await tx.wikiSection.deleteMany({});
      const created = await tx.wikiSection.create({
        data: {
          name: ROOT_DIRECTORY_NAME,
          icon: DEFAULT_DIRECTORY_ICON,
          description: "Wiki root directory",
          order: 0,
          isRoot: true,
        },
      });
      return {
        created,
        deletedArticles: deletedArticles.count,
        deletedSections: deletedSections.count,
      };
    });

    return NextResponse.json({
      root: mapSection(root.created),
      deletedArticles: root.deletedArticles,
      deletedDirectories: root.deletedSections,
    });
  } catch (err) {
    console.error("Admin wiki reset error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
