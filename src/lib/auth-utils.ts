import { getServerSession } from "next-auth";
import { authOptions } from "./auth";
import { NextResponse } from "next/server";
import { prisma } from "./prisma";
import {
  PERMISSION_LABELS,
  canAccessAdmin,
  resolvePermissions,
  type Permission,
  type PermissionUser,
} from "./permissions";

export async function getSession() {
  return getServerSession(authOptions);
}

export type DbAuthUser = PermissionUser & {
  id: string;
  name: string | null;
  email: string | null;
  image: string | null;
  username: string | null;
};

const AUTH_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  image: true,
  username: true,
  role: true,
  suffix: true,
  suffixColor: true,
  priority: true,
  permissions: true,
  permissionsCustomized: true,
} as const;

/** Read the authenticated user's live permission row from the DB. */
export async function getDbAuthUser(userId: string | undefined): Promise<DbAuthUser | null> {
  if (!userId) return null;
  try {
    return await prisma.user.findUnique({
      where: { id: userId },
      select: AUTH_USER_SELECT,
    });
  } catch {
    return null;
  }
}

export function describePermissions(permissions: string[]): string {
  return permissions.map((permission) => PERMISSION_LABELS[permission] || permission).join(", ");
}

/** Use in Server Components: require any admin-panel permission. */
export async function requireAdmin() {
  const session = await getSession();
  const user = session?.user?.id ? await getDbAuthUser(session.user.id) : null;
  if (!user || !canAccessAdmin(user)) {
    return null;
  }
  return { session: session!, user };
}

/**
 * Use in API Routes: requires the specific permission(s). `mode: "any"`
 * passes when at least one listed permission is held (default).
 */
export async function requirePermissionApi(
  permissions: Permission | Permission[],
  mode: "any" | "all" = "any",
) {
  const session = await getSession();
  if (!session?.user) {
    return {
      session: null,
      user: null,
      error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  const user = await getDbAuthUser(session.user.id);
  if (!user) {
    return {
      session: null,
      user: null,
      error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  const required = Array.isArray(permissions) ? permissions : [permissions];
  const owned = resolvePermissions(user);
  const ok = mode === "all" ? required.every((p) => owned.includes(p)) : required.some((p) => owned.includes(p));
  if (!ok) {
    return {
      session: null,
      user: null,
      error: NextResponse.json(
        {
          error: `Missing permission: ${required.join(mode === "all" ? " + " : " or ")}`,
          code: "missing_permission",
          required,
        },
        { status: 403 },
      ),
    };
  }

  return { session, user, error: null };
}

/** Backwards-compatible alias: any admin-panel permission. */
export async function requireAdminApi() {
  const session = await getSession();
  if (!session?.user) {
    return {
      session: null,
      user: null,
      error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  const user = await getDbAuthUser(session.user.id);
  if (!user || !canAccessAdmin(user)) {
    return {
      session: null,
      user: null,
      error: NextResponse.json(
        { error: "Missing admin-panel permission", code: "missing_permission", required: [] },
        { status: 403 },
      ),
    };
  }
  return { session, user, error: null };
}
