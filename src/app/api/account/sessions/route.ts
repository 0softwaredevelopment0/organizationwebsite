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
  if (!session?.user?.id || !session.user.sessionId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const userId = session.user.id;
  const currentSessionId = session.user.sessionId;

  const body = await request.json().catch(() => ({}));
  const scope = body?.scope;

  try {
    if (scope === "one") {
      const sessionId = typeof body?.sessionId === "string" ? body.sessionId : "";
      if (!sessionId) {
        return NextResponse.json({ error: "Missing session" }, { status: 400 });
      }
      if (sessionId === currentSessionId) {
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
          sessionId: { notIn: [currentSessionId] },
          success: true,
          logoutAt: null,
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
