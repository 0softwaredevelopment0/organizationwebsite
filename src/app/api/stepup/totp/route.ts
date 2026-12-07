import { NextResponse, type NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { verifyTotp } from "@/lib/totp";
import { STEP_UP_TTL_MS, setStepUpCookie } from "@/lib/stepup";

export const dynamic = "force-dynamic";

/**
 * Step-up by entering a current authenticator code. Also the "enter it before
 * deleting" proof when TOTP is being turned off.
 */
export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const code = typeof body?.code === "string" ? body.code.trim() : "";
    if (!code) {
      return NextResponse.json({ error: "Enter the 6-digit code" }, { status: 400 });
    }

    const credential = await prisma.totpCredential.findUnique({
      where: { userId: session.user.id },
    });
    if (!credential || !credential.enabled) {
      return NextResponse.json(
        { error: "Two-factor authentication is not enabled. Use another method." },
        { status: 409 },
      );
    }
    if (!verifyTotp(credential.secret, code)) {
      return NextResponse.json(
        { error: "That code is not valid. Check your authenticator and try again." },
        { status: 401 },
      );
    }

    await prisma.totpCredential.update({
      where: { userId: session.user.id },
      data: { lastUsedAt: new Date() },
    });

    const expiresAt = Date.now() + STEP_UP_TTL_MS;
    const response = NextResponse.json({
      elevated: true,
      expiresAt: new Date(expiresAt).toISOString(),
    });
    setStepUpCookie(response, request, session.user.id, expiresAt);
    return response;
  } catch (error) {
    console.error("Failed to verify step-up TOTP code:", error);
    return NextResponse.json({ error: "Could not verify the code" }, { status: 500 });
  }
}
