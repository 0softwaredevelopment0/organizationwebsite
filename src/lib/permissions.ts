/**
 * Granular permission catalog.
 *
 * Any admin-panel permission grants access to /admin; tabs and API routes are
 * gated by the specific keys below. Users without `permissionsCustomized`
 * retain the legacy role-based defaults (owner/admin => all permissions,
 * user => none) so existing accounts keep working after the migration.
 */

export const PERMISSIONS = [
  // News
  "news.create",
  "news.edit",
  "news.delete",
  "news.publish",
  // Wiki
  "wiki.create",
  "wiki.edit",
  "wiki.delete",
  "wiki.publish",
  // Discord / chat administration
  "discord.manage",
  // Users
  "users.view",
  "users.edit.self",
  "users.edit.lower",
  "users.edit.higher",
  "users.edit.equal",
  "users.edit.all",
  "users.field.permissions",
  "users.field.suffix",
  "users.field.priority",
  // GitHub activity logs
  "github.view",
  // Site settings
  "site.settings",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const PERMISSION_SET = new Set<string>(PERMISSIONS);

export function isPermission(value: unknown): value is Permission {
  return typeof value === "string" && PERMISSION_SET.has(value);
}

export const ALL_PERMISSIONS: Permission[] = [...PERMISSIONS];

export const NEWS_PERMISSIONS: Permission[] = ["news.create", "news.edit", "news.delete", "news.publish"];
export const WIKI_PERMISSIONS: Permission[] = ["wiki.create", "wiki.edit", "wiki.delete", "wiki.publish"];

export type PermissionGroup = {
  id: string;
  label: string;
  icon: string;
  description: string;
  items: { key: Permission; label: string; description: string }[];
};

export const PERMISSION_GROUPS: PermissionGroup[] = [
  {
    id: "news",
    label: "News",
    icon: "newspaper",
    description: "Create, edit, publish and delete news articles.",
    items: [
      { key: "news.create", label: "Create", description: "Create news drafts" },
      { key: "news.edit", label: "Edit", description: "Edit existing news articles" },
      { key: "news.delete", label: "Delete", description: "Permanently delete news articles" },
      { key: "news.publish", label: "Publish", description: "Publish, unpublish and cross-post to Discord" },
    ],
  },
  {
    id: "wiki",
    label: "Wiki",
    icon: "book",
    description: "Manage wiki articles and directories.",
    items: [
      { key: "wiki.create", label: "Create", description: "Create articles and directories" },
      { key: "wiki.edit", label: "Edit", description: "Edit and move articles and directories" },
      { key: "wiki.delete", label: "Delete", description: "Delete articles/directories and reset the wiki" },
      { key: "wiki.publish", label: "Publish", description: "Publish or unpublish wiki articles" },
    ],
  },
  {
    id: "discord",
    label: "Discord & Chat",
    icon: "discord",
    description: "Discord webhook, chat lockdown, test messages and chat history.",
    items: [
      { key: "discord.manage", label: "Manage", description: "Configure Discord, lock down chat, send test messages, purge chat" },
    ],
  },
  {
    id: "users-view",
    label: "Users — view",
    icon: "users",
    description: "See the user list and their permissions.",
    items: [{ key: "users.view", label: "View users", description: "Open the Users tab" }],
  },
  {
    id: "users-scope",
    label: "Users — who you can edit",
    icon: "users",
    description: "Priority is a number: lower value = higher priority. These scopes decide whose editor you may open.",
    items: [
      { key: "users.edit.self", label: "Self", description: "Edit your own account" },
      { key: "users.edit.lower", label: "Lower priority", description: "Edit users with a larger priority value than yours" },
      { key: "users.edit.higher", label: "Higher priority", description: "Edit users with a smaller priority value than yours" },
      { key: "users.edit.equal", label: "Equal priority", description: "Edit users with the same priority value as yours" },
      { key: "users.edit.all", label: "All users", description: "Edit every user regardless of priority" },
    ],
  },
  {
    id: "users-fields",
    label: "Users — what you can edit",
    icon: "settings",
    description: "Field-level permissions applied on top of the scopes above.",
    items: [
      { key: "users.field.permissions", label: "Permissions", description: "Change the permission checkboxes" },
      { key: "users.field.suffix", label: "Suffix & color", description: "Change the displayed suffix and its frame color" },
      { key: "users.field.priority", label: "Priority", description: "Change the priority value (0–65534)" },
    ],
  },
  {
    id: "github",
    label: "GitHub logs",
    icon: "git-branch",
    description: "View GitHub activity in the admin panel.",
    items: [{ key: "github.view", label: "View logs", description: "Open the GitHub Logs tab" }],
  },
  {
    id: "site",
    label: "Site settings",
    icon: "globe",
    description: "License link configuration.",
    items: [{ key: "site.settings", label: "Edit settings", description: "Change the site license label and URL" }],
  },
];

export const PERMISSION_LABELS: Record<string, string> = Object.fromEntries(
  PERMISSION_GROUPS.flatMap((group) => group.items.map((item) => [item.key, `${group.label}: ${item.label}`])),
);

export const DEFAULT_OWNER_PRIORITY = 0;
export const DEFAULT_ADMIN_PRIORITY = 100;
export const DEFAULT_USER_PRIORITY = 1000;
export const MIN_PRIORITY = 0;
export const MAX_PRIORITY = 65534;
export const MAX_SUFFIX_LENGTH = 16;
export const DEFAULT_SUFFIX_COLOR = "#1f47c5";

export type PermissionUser = {
  role: string;
  permissions: string[];
  permissionsCustomized: boolean;
  priority: number;
  suffix: string | null;
  suffixColor: string | null;
};

/** Effective permission list for a user, honoring legacy role defaults. */
export function resolvePermissions(user: Pick<PermissionUser, "role" | "permissions" | "permissionsCustomized"> | null | undefined): Permission[] {
  if (!user) return [];
  if (!user.permissionsCustomized && (user.role === "admin" || user.role === "owner")) {
    return ALL_PERMISSIONS;
  }
  return (user.permissions || []).filter(isPermission);
}

export function hasPermission(user: PermissionUser | null | undefined, permission: Permission): boolean {
  return resolvePermissions(user).includes(permission);
}

export function hasAnyPermission(user: PermissionUser | null | undefined, permissions: Permission[]): boolean {
  const owned = resolvePermissions(user);
  return permissions.some((permission) => owned.includes(permission));
}

/** Any admin-panel permission grants access to /admin. */
export function canAccessAdmin(user: PermissionUser | null | undefined): boolean {
  return resolvePermissions(user).length > 0;
}

/** Effective priority; legacy staff rows keep their historical ranking. */
export function effectivePriority(user: Pick<PermissionUser, "role" | "permissionsCustomized" | "priority">): number {
  if (!user.permissionsCustomized) {
    if (user.role === "owner") return DEFAULT_OWNER_PRIORITY;
    if (user.role === "admin") return DEFAULT_ADMIN_PRIORITY;
  }
  return clampPriority(user.priority);
}

export function clampPriority(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return DEFAULT_USER_PRIORITY;
  return Math.min(MAX_PRIORITY, Math.max(MIN_PRIORITY, Math.trunc(parsed)));
}

export function effectiveSuffix(user: Pick<PermissionUser, "role" | "permissionsCustomized" | "suffix">): string {
  if (user.permissionsCustomized) return (user.suffix || "").trim().slice(0, MAX_SUFFIX_LENGTH);
  if (user.suffix && user.suffix.trim()) return user.suffix.trim().slice(0, MAX_SUFFIX_LENGTH);
  return user.role === "owner" ? "Owner" : user.role === "admin" ? "Admin" : "User";
}

export function effectiveSuffixColor(user: Pick<PermissionUser, "role" | "permissionsCustomized" | "suffixColor">): string {
  if (user.suffixColor && /^#[0-9a-fA-F]{6}$/.test(user.suffixColor)) return user.suffixColor;
  if (user.role === "owner") return "#b4322a";
  if (user.role === "admin") return "#1f47c5";
  return "#667280";
}

export function normalizeHexColor(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  if (/^[0-9a-fA-F]{6}$/.test(trimmed)) return `#${trimmed.toLowerCase()}`;
  return null;
}

/**
 * Which edit scopes apply to `actor` editing `target`, and whether the actor
 * is allowed to edit the target at all (ignoring field-level checks).
 */
export function canEditTarget(
  actor: PermissionUser & { id?: string },
  target: PermissionUser & { id?: string },
): { allowed: boolean; self: boolean; reason: string | null } {
  const actorPerms = resolvePermissions(actor);
  const self = Boolean(actor.id && target.id && actor.id === target.id);
  if (actorPerms.includes("users.edit.all")) return { allowed: true, self, reason: null };
  if (self) {
    return actorPerms.includes("users.edit.self")
      ? { allowed: true, self, reason: null }
      : { allowed: false, self, reason: "You do not have the users.edit.self permission" };
  }
  const actorPriority = effectivePriority(actor);
  const targetPriority = effectivePriority(target);
  if (targetPriority > actorPriority && actorPerms.includes("users.edit.lower")) {
    return { allowed: true, self, reason: null };
  }
  if (targetPriority < actorPriority && actorPerms.includes("users.edit.higher")) {
    return { allowed: true, self, reason: null };
  }
  if (targetPriority === actorPriority && actorPerms.includes("users.edit.equal")) {
    return { allowed: true, self, reason: null };
  }
  return {
    allowed: false,
    self,
    reason: "Your priority scopes do not allow editing this user's priority level",
  };
}
