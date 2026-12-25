import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermissionApi } from "@/lib/auth-utils";
import {
  MAX_PRIORITY,
  MAX_SUFFIX_LENGTH,
  MIN_PRIORITY,
  canEditTarget,
  clampPriority,
  effectivePriority,
  effectiveSuffix,
  effectiveSuffixColor,
  isPermission,
  normalizeHexColor,
  resolvePermissions,
  type Permission,
} from "@/lib/permissions";

const USER_EDIT_SCOPES: Permission[] = [
  "users.view",
  "users.edit.self",
  "users.edit.lower",
  "users.edit.higher",
  "users.edit.equal",
  "users.edit.all",
];

const USER_SELECT = {
  id: true,
  name: true,
  username: true,
  email: true,
  image: true,
  role: true,
  suffix: true,
  suffixColor: true,
  priority: true,
  permissions: true,
  permissionsCustomized: true,
  createdAt: true,
  _count: { select: { news: true } },
} as const;

type UserRow = {
  id: string;
  name: string | null;
  username: string | null;
  email: string | null;
  image: string | null;
  role: string;
  suffix: string | null;
  suffixColor: string | null;
  priority: number;
  permissions: string[];
  permissionsCustomized: boolean;
  createdAt: Date;
  _count: { news: number };
};

function serializeUser(user: UserRow) {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    email: user.email,
    image: user.image,
    role: user.role,
    suffix: effectiveSuffix(user),
    suffixColor: effectiveSuffixColor(user),
    priority: effectivePriority(user),
    permissions: resolvePermissions(user),
    permissionsCustomized: user.permissionsCustomized,
    rawPermissions: user.permissions,
    rawSuffix: user.suffix,
    rawSuffixColor: user.suffixColor,
    rawPriority: user.priority,
    createdAt: user.createdAt,
    _count: user._count,
  };
}

// GET /api/admin/users — list all users (requires users.view or any edit scope)
export async function GET() {
  const { error } = await requirePermissionApi(USER_EDIT_SCOPES);
  if (error) return error;

  try {
    const users = await prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      select: USER_SELECT,
      take: 200,
    });

    return NextResponse.json(users.map(serializeUser));
  } catch (error) {
    console.error("Admin users error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// PUT /api/admin/users — edit permissions, suffix, suffix color and/or priority
export async function PUT(req: NextRequest) {
  const { user: actor, error } = await requirePermissionApi(USER_EDIT_SCOPES);
  if (error) return error;

  try {
    const body = await req.json().catch(() => ({}));
    const userId = typeof body?.userId === "string" ? body.userId : "";
    if (!userId) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    const target = await prisma.user.findUnique({ where: { id: userId }, select: USER_SELECT });
    if (!target) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const access = canEditTarget(
      { ...actor },
      { ...target },
    );
    if (!access.allowed) {
      return NextResponse.json(
        { error: access.reason || "You cannot edit this user", code: "scope_denied" },
        { status: 403 },
      );
    }

    const data: Record<string, unknown> = {};
    const actorPerms = resolvePermissions(actor);
    const missing: Permission[] = [];

    const targetPerms = resolvePermissions(target);
    const targetSuffix = effectiveSuffix(target);
    const targetColor = effectiveSuffixColor(target);
    const targetPriority = effectivePriority(target);

    // Permissions
    if (body.permissions !== undefined) {
      if (!Array.isArray(body.permissions) || body.permissions.some((item: unknown) => !isPermission(item))) {
        return NextResponse.json({ error: "Invalid permission list" }, { status: 400 });
      }
      const next = Array.from(new Set(body.permissions as string[])).sort();
      const current = [...targetPerms].sort();
      if (JSON.stringify(next) !== JSON.stringify(current)) {
        if (!actorPerms.includes("users.field.permissions")) missing.push("users.field.permissions");
        data.permissions = next;
      }
    }

    // Suffix
    if (body.suffix !== undefined) {
      if (typeof body.suffix !== "string") {
        return NextResponse.json({ error: "Invalid suffix" }, { status: 400 });
      }
      const nextSuffix = body.suffix.trim().slice(0, MAX_SUFFIX_LENGTH);
      if (nextSuffix !== targetSuffix) {
        if (!actorPerms.includes("users.field.suffix")) missing.push("users.field.suffix");
        data.suffix = nextSuffix || null;
      }
    }

    // Suffix color
    if (body.suffixColor !== undefined) {
      const raw = body.suffixColor;
      const nextColor = raw === null || raw === "" ? null : normalizeHexColor(raw);
      if (raw !== null && raw !== "" && !nextColor) {
        return NextResponse.json({ error: "Color must be a HEX value like #1f47c5" }, { status: 400 });
      }
      if ((nextColor || null) !== targetColor) {
        if (!actorPerms.includes("users.field.suffix")) missing.push("users.field.suffix");
        data.suffixColor = nextColor;
      }
    }

    // Priority
    if (body.priority !== undefined) {
      const numeric = typeof body.priority === "number" ? body.priority : Number(body.priority);
      if (!Number.isFinite(numeric) || !Number.isInteger(numeric) || numeric < MIN_PRIORITY || numeric > MAX_PRIORITY) {
        return NextResponse.json(
          { error: `Priority must be an integer between ${MIN_PRIORITY} and ${MAX_PRIORITY}` },
          { status: 400 },
        );
      }
      if (clampPriority(numeric) !== targetPriority) {
        if (!actorPerms.includes("users.field.priority")) missing.push("users.field.priority");
        data.priority = numeric;
      }
    }

    if (missing.length > 0) {
      return NextResponse.json(
        {
          error: `Missing permission: ${missing.join(" or ")}`,
          code: "missing_permission",
          required: missing,
        },
        { status: 403 },
      );
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json(serializeUser(target));
    }

    // Materialize legacy role defaults before marking the row customized so a
    // partial edit never wipes inherited permissions.
    if (!target.permissionsCustomized) {
      if (data.permissions === undefined) data.permissions = targetPerms;
      data.permissionsCustomized = true;
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: data as Parameters<typeof prisma.user.update>[0]["data"],
      select: USER_SELECT,
    });

    return NextResponse.json(serializeUser(updated));
  } catch (error) {
    console.error("Admin users update error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
