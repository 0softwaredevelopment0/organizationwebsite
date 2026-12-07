import { NextResponse, type NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getFreshLoginExpiry, getStepUpExpiry, setStepUpCookie } from "@/lib/stepup";

export const dynamic = "force-dynamic";

/**
 * Promote a just-completed sign-in (OAuth cycle or passkey, completed less than
 * 15 minutes ago) to an elevation. The sign-in time lives in the signed JWT, so
 * an old session cannot claim it. The resulting cookie is bound to the current
 * account and IP and lasts until `signIn + 15 min`.
 */
export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // An elevation from a previous proof is still good: do not ask again inside
  // the 15-minute window.
  const existing = getStepUpExpiry(request, session.user.id);
  if (existing) {
    return NextResponse.json({
      elevated: true,
      expiresAt: new Date(existing).toISOString(),
    });
  }

  const expiresAt = getFreshLoginExpiry(session);
  if (!expiresAt) {
    return NextResponse.json(
      {
        error: "Your last sign-in is too old. Verify it's you to continue.",
        code: "step_up_required",
      },
      { status: 403 },
    );
  }

  const response = NextResponse.json({
    elevated: true,
    expiresAt: new Date(expiresAt).toISOString(),
  });
  setStepUpCookie(response, request, session.user.id, expiresAt);
  return response;
}
