import { NextResponse, type NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { verifyTotp } from "@/lib/totp";

export const dynamic = "force-dynamic";

/** Turn TOTP off. Requires a valid current code, not just a live session. */
export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const code = typeof body?.code === "string" ? body.code.trim() : "";

    const credential = await prisma.totpCredential.findUnique({
      where: { userId: session.user.id },
    });
    if (!credential || !credential.enabled) {
      return NextResponse.json({ error: "Two-factor authentication is not enabled" }, { status: 400 });
    }
    if (!verifyTotp(credential.secret, code)) {
      return NextResponse.json({ error: "That code is not valid. Check your authenticator and try again." }, { status: 400 });
    }

    await prisma.totpCredential.delete({ where: { userId: session.user.id } });
    return NextResponse.json({ enabled: false });
  } catch (error) {
    console.error("Failed to disable TOTP:", error);
    return NextResponse.json({ error: "Could not disable two-factor authentication" }, { status: 500 });
  }
}
