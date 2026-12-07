import { NextResponse, type NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requireStepUp } from "@/lib/stepup";

export const dynamic = "force-dynamic";

/**
 * Turn TOTP off. The step-up proof can be a current code, a passkey, the
 * sign-in password or a fresh sign-in — all handled before this route runs.
 */
export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const stepUpError = requireStepUp(request, session.user.id);
  if (stepUpError) return stepUpError;

  try {
    const credential = await prisma.totpCredential.findUnique({
      where: { userId: session.user.id },
      select: { enabled: true },
    });
    if (!credential || !credential.enabled) {
      return NextResponse.json(
        { error: "Two-factor authentication is not enabled" },
        { status: 400 },
      );
    }

    await prisma.totpCredential.delete({ where: { userId: session.user.id } });
    return NextResponse.json({ enabled: false });
  } catch (error) {
    console.error("Failed to disable TOTP:", error);
    return NextResponse.json({ error: "Could not disable two-factor authentication" }, { status: 500 });
  }
}
