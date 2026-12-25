import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getDbAuthUser } from "@/lib/auth-utils";
import {
  NEWS_PERMISSIONS,
  WIKI_PERMISSIONS,
  canAccessAdmin,
  effectivePriority,
  effectiveSuffix,
  effectiveSuffixColor,
  hasAnyPermission,
  resolvePermissions,
} from "@/lib/permissions";
import AdminClient from "./AdminClient";
import AccessDenied from "@/components/AccessDenied";

function serializeNews(news: any) {
  return news.map((item: any) => ({
    ...item,
    createdAt: item.createdAt instanceof Date ? item.createdAt.toISOString() : item.createdAt,
    updatedAt: item.updatedAt instanceof Date ? item.updatedAt.toISOString() : item.updatedAt,
  }));
}

function serializeDiscordMessages(msgs: any[]) {
  return msgs.map((msg: any) => ({
    ...msg,
    createdAt: msg.createdAt instanceof Date ? msg.createdAt.toISOString() : msg.createdAt,
    syncedAt: msg.syncedAt instanceof Date ? msg.syncedAt.toISOString() : msg.syncedAt,
  }));
}

export default async function AdminPage() {
  const session = await getServerSession(authOptions);

  // Not logged in
  if (!session?.user) {
    return (
      <AccessDenied
        signedIn={false}
        title="Sign in required"
        description="You need to sign in before you can open the admin panel."
        icon="login"
      />
    );
  }

  // Live permission row from DB (not from the JWT token)
  const user = await getDbAuthUser(session.user.id);

  // No admin-panel permission at all
  if (!user || !canAccessAdmin(user)) {
    return (
      <AccessDenied
        title="Access denied"
        description="You don't have any permission that grants access to the admin panel. One of the permissions below is required."
        requiredPermissions={["news.create", "wiki.create", "users.view", "discord.manage", "site.settings"]}
        icon="ban"
      />
    );
  }

  const permissions = resolvePermissions(user);

  // Load only data the user is allowed to see.
  const [news, recentDiscord] = await Promise.all([
    hasAnyPermission(user, NEWS_PERMISSIONS)
      ? prisma.news.findMany({
          orderBy: { createdAt: "desc" },
          include: { author: { select: { name: true, image: true } } },
          take: 50,
        })
      : Promise.resolve([]),
    hasAnyPermission(user, ["discord.manage"])
      ? prisma.discordMessage
          .findMany({
            orderBy: { createdAt: "desc" },
            take: 20,
          })
          .catch(() => [])
      : Promise.resolve([]),
  ]);

  return (
    <AdminClient
      adminUser={{
        id: user.id,
        name: user.name ?? null,
        email: user.email ?? null,
        image: user.image ?? null,
        role: user.role,
        suffix: effectiveSuffix(user),
        suffixColor: effectiveSuffixColor(user),
        priority: effectivePriority(user),
        permissions,
        permissionsCustomized: user.permissionsCustomized,
      }}
      initialNews={serializeNews(news)}
      initialDiscordMessages={serializeDiscordMessages(recentDiscord)}
    />
  );
}
