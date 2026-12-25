import { NextResponse, type NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/**
 * Revoke sessions listed in the account session monitor.
 *
 * The caller's own session cannot be revoked here — ending it is what the
 * Sign out button does. Revoking marks the matching LoginEvent as logged out,
 * and the JWT callback refuses any token whose sessionId has a logoutAt.
 */
export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const userId = session.user.id;
  const currentSessionId = session.user.sessionId || null;

  const body = await request.json().catch(() => ({}));
  const scope = body?.scope;

  try {
    if (scope === "one") {
      const sessionId = typeof body?.sessionId === "string" ? body.sessionId : "";
      if (!sessionId) {
        return NextResponse.json({ error: "Missing session" }, { status: 400 });
      }
      if (currentSessionId && sessionId === currentSessionId) {
        return NextResponse.json(
          { error: "You cannot revoke your current session. Use Sign out instead." },
          { status: 400 },
        );
      }

      const event = await prisma.loginEvent.findFirst({
        where: {
          userId,
          sessionId,
          success: true,
        },
        select: { id: true, logoutAt: true },
      });
      if (!event) {
        return NextResponse.json({ error: "Session not found" }, { status: 404 });
      }

      // Ended sessions (signed out or already revoked) have no live token left;
      // answer idempotently so a repeated click explains instead of failing.
      if (event.logoutAt) {
        return NextResponse.json({ revoked: 0, alreadyEnded: true });
      }

      await prisma.loginEvent.update({
        where: { id: event.id },
        data: { logoutAt: new Date(), logoutReason: "revoked" },
      });
      return NextResponse.json({ revoked: 1 });
    }

    if (scope === "others") {
      const result = await prisma.loginEvent.updateMany({
        where: {
          userId,
          success: true,
          logoutAt: null,
          ...(currentSessionId
            ? { NOT: { sessionId: currentSessionId } }
            : { sessionId: { not: null } }),
        },
        data: { logoutAt: new Date(), logoutReason: "revoked" },
      });
      return NextResponse.json({ revoked: result.count });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (error) {
    console.error("Failed to revoke session:", error);
    return NextResponse.json({ error: "Could not revoke the session" }, { status: 500 });
  }
}

/**
 * Clear inactive entries from the account session monitor: failed sign-in
 * attempts and ended sessions (logged out or revoked). Active sessions and the
 * caller's current session are never deleted.
 */
export async function DELETE(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const userId = session.user.id;
  const body = await request.json().catch(() => ({}));
  const scope = body?.scope;

  try {
    if (scope === "failed") {
      const eventId = typeof body?.eventId === "string" ? body.eventId : "";
      if (!eventId) {
        return NextResponse.json({ error: "Missing login event" }, { status: 400 });
      }
      const result = await prisma.loginEvent.deleteMany({
        where: { id: eventId, userId, success: false },
      });
      if (result.count === 0) {
        return NextResponse.json({ error: "Failed login not found" }, { status: 404 });
      }
      return NextResponse.json({ cleared: result.count });
    }

    if (scope === "ended") {
      const eventId = typeof body?.eventId === "string" ? body.eventId : "";
      if (!eventId) {
        return NextResponse.json({ error: "Missing login event" }, { status: 400 });
      }
      const currentSessionId = session.user.sessionId || null;
      const result = await prisma.loginEvent.deleteMany({
        where: {
          id: eventId,
          userId,
          success: true,
          logoutAt: { not: null },
          ...(currentSessionId ? { NOT: { sessionId: currentSessionId } } : {}),
        },
      });
      if (result.count === 0) {
        return NextResponse.json({ error: "Ended session not found" }, { status: 404 });
      }
      return NextResponse.json({ cleared: result.count });
    }

    if (scope === "inactive-all" || scope === "failed-all") {
      const currentSessionId = session.user.sessionId || null;
      const result = await prisma.loginEvent.deleteMany({
        where: {
          userId,
          OR: [
            { success: false },
            {
              success: true,
              logoutAt: { not: null },
              ...(currentSessionId ? { NOT: { sessionId: currentSessionId } } : {}),
            },
          ],
        },
      });
      return NextResponse.json({ cleared: result.count });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (error) {
    console.error("Failed to clear inactive entries:", error);
    return NextResponse.json({ error: "Could not clear inactive entries" }, { status: 500 });
  }
}
