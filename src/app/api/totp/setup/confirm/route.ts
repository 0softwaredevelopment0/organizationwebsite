import { NextResponse, type NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { verifyTotp } from "@/lib/totp";
import { requireStepUp } from "@/lib/stepup";

export const dynamic = "force-dynamic";

/** Step 2 of enabling TOTP: prove a code from the authenticator, then enable. */
export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const stepUpError = requireStepUp(request, session.user.id);
  if (stepUpError) return stepUpError;

  try {
    const body = await request.json().catch(() => ({}));
    const code = typeof body?.code === "string" ? body.code.trim() : "";
    if (!code) {
      return NextResponse.json({ error: "Enter the 6-digit code" }, { status: 400 });
    }

    const credential = await prisma.totpCredential.findUnique({
      where: { userId: session.user.id },
    });
    if (!credential || credential.enabled) {
      return NextResponse.json({ error: "Start two-factor setup first" }, { status: 400 });
    }
    if (!verifyTotp(credential.secret, code)) {
      return NextResponse.json({ error: "That code is not valid. Check your authenticator and try again." }, { status: 400 });
    }

    const enabledAt = new Date();
    await prisma.totpCredential.update({
      where: { userId: session.user.id },
      data: { enabled: true, enabledAt, lastUsedAt: enabledAt },
    });

    return NextResponse.json({ enabled: true, enabledAt: enabledAt.toISOString() });
  } catch (error) {
    console.error("Failed to confirm TOTP setup:", error);
    return NextResponse.json({ error: "Could not enable two-factor authentication" }, { status: 500 });
  }
}
