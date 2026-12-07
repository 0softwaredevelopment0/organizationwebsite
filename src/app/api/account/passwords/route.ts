import { NextResponse, type NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  MAX_SIGN_IN_PASSWORDS,
  hashSignInPassword,
  validateSignInPassword,
} from "@/lib/mfa";
import { requireStepUp } from "@/lib/stepup";

export const dynamic = "force-dynamic";

/** Add the sign-in password (one per account). */
export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const stepUpError = requireStepUp(request, session.user.id);
  if (stepUpError) return stepUpError;

  try {
    const body = await request.json().catch(() => ({}));
    const password = body?.password;
    const policyError = validateSignInPassword(password);
    if (policyError) {
      return NextResponse.json({ error: policyError }, { status: 400 });
    }
    const label =
      typeof body?.label === "string" && body.label.trim()
        ? body.label.trim().slice(0, 60)
        : null;

    const count = await prisma.signInPassword.count({ where: { userId: session.user.id } });
    if (count >= MAX_SIGN_IN_PASSWORDS) {
      return NextResponse.json(
        { error: "Only one sign-in password is allowed. Remove the existing one first." },
        { status: 409 },
      );
    }

    const passwordHash = await hashSignInPassword(password);
    const created = await prisma.signInPassword.create({
      data: { userId: session.user.id, label, passwordHash },
      select: { id: true, label: true, useCount: true, createdAt: true, lastUsedAt: true },
    });

    return NextResponse.json({ password: created }, { status: 201 });
  } catch (error) {
    console.error("Failed to add sign-in password:", error);
    return NextResponse.json({ error: "Could not add the password" }, { status: 500 });
  }
}
