import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getSetting } from "@/lib/settings";
import { getDbAuthUser } from "@/lib/auth-utils";
import { hasPermission } from "@/lib/permissions";
import {
  enqueueDiscordMessage,
  getCooldownRemainingMs,
  getQueueDepth,
  markUserSend,
  USER_COOLDOWN_MS,
} from "@/lib/discord-queue";

const isStaff = (role: string | null | undefined) => role === "admin" || role === "owner";

async function isLockedDown(): Promise<boolean> {
  return (await getSetting("CHAT_LOCKDOWN")) === "1";
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const content = typeof body.content === "string" ? body.content : "";
    const bypassLockdown = body.bypassLockdown === true;

    if (content.trim().length === 0) {
      return NextResponse.json({ error: "Message cannot be empty" }, { status: 400 });
    }
    if (content.length > 2000) {
      return NextResponse.json({ error: "Message too long (max 2000 chars)" }, { status: 400 });
    }

    // Lockdown is checked in the DB on every send so an admin toggle applies
    // immediately. The admin "test message" panel may bypass it, but only for
    // a verified admin/owner.
    if (await isLockedDown()) {
      let allowed = false;
      if (bypassLockdown) {
        const dbUser = await getDbAuthUser(session.user.id);
        allowed = hasPermission(dbUser, "discord.manage");
      }
      if (!allowed) {
        return NextResponse.json(
          { error: "Chat is locked down by an administrator", lockedDown: true },
          { status: 403 }
        );
      }
    }

    // Fixed 1s per-user cooldown, enforced server-side too.
    const remaining = getCooldownRemainingMs(session.user.id);
    if (remaining > 0) {
      return NextResponse.json(
        { error: "Cooldown active", retryAfterMs: remaining, cooldownMs: USER_COOLDOWN_MS },
        { status: 429 }
      );
    }

    const chatMessage = await prisma.chatMessage.create({
      data: {
        authorId: session.user.id,
        authorName: session.user.name || "Anonymous",
        authorAvatar: session.user.image,
        content: content.trim(),
      },
    });
    markUserSend(session.user.id);

    const totalCount = await prisma.chatMessage.count();

    const username = session.user.name || "Anonymous";
    const avatarUrl = session.user.image || undefined;
    const queueDepth = enqueueDiscordMessage({
      content: content.trim(),
      username: `${username} (via site)`,
      ...(avatarUrl ? { avatar_url: avatarUrl } : {}),
    });

    return NextResponse.json({
      success: true,
      queued: true,
      queueDepth,
      cooldownMs: USER_COOLDOWN_MS,
      message: {
        id: chatMessage.id,
        content: chatMessage.content,
        author: {
          name: chatMessage.authorName || "Unknown",
          avatar: chatMessage.authorAvatar,
        },
        timestamp: chatMessage.createdAt.toISOString(),
      },
      totalCount,
    });
  } catch (error) {
    console.error("Chat send error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// GET /api/discord/send — current queue depth + chat lockdown state
export async function GET() {
  const lockedDown = await isLockedDown();
  return NextResponse.json({ queueDepth: getQueueDepth(), lockedDown });
}
