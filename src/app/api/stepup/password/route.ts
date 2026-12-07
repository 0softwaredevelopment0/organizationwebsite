import { NextResponse, type NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { verifySignInPassword } from "@/lib/mfa";
import { STEP_UP_TTL_MS, setStepUpCookie } from "@/lib/stepup";

export const dynamic = "force-dynamic";

/**
 * Step-up by entering the account's sign-in password. This doubles as the
 * "enter it before deleting" proof when the password itself is being removed.
 */
export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const password = typeof body?.password === "string" ? body.password : "";
    if (!password) {
      return NextResponse.json({ error: "Enter your sign-in password" }, { status: 400 });
    }

    const passwords = await prisma.signInPassword.findMany({
      where: { userId: session.user.id },
      select: { passwordHash: true },
    });
    if (passwords.length === 0) {
      return NextResponse.json(
        { error: "This account has no sign-in password. Use another method." },
        { status: 409 },
      );
    }

    let valid = false;
    for (const candidate of passwords) {
      if (await verifySignInPassword(password, candidate.passwordHash)) {
        valid = true;
        break;
      }
    }
    if (!valid) {
      return NextResponse.json({ error: "Incorrect password. Try again." }, { status: 401 });
    }

    const expiresAt = Date.now() + STEP_UP_TTL_MS;
    const response = NextResponse.json({
      elevated: true,
      expiresAt: new Date(expiresAt).toISOString(),
    });
    setStepUpCookie(response, request, session.user.id, expiresAt);
    return response;
  } catch (error) {
    console.error("Failed to verify step-up password:", error);
    return NextResponse.json({ error: "Could not verify the password" }, { status: 500 });
  }
}
