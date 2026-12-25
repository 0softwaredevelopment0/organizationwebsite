import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  MAX_MFA_ATTEMPTS,
  MFA_PROOF_COOKIE,
  createMfaProof,
  mfaProofCookieOptions,
  verifySignInPassword,
} from "@/lib/mfa";
import { appendLoginStep, refuseLoginEvent } from "@/lib/auth-events";

export const dynamic = "force-dynamic";

/**
 * Password stage of an OAuth sign-in. Unauthenticated on purpose: the
 * challenge id is the only handle, it is single-use, expires after 5 minutes
 * and allows 5 attempts. On success a short-lived proof cookie is issued for
 * the final session step (or the TOTP page when TOTP is also enabled).
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const challengeId = typeof body?.challenge === "string" ? body.challenge : "";
    const password = typeof body?.password === "string" ? body.password : "";
    if (!challengeId || !password) {
      return NextResponse.json({ error: "Password is required" }, { status: 400 });
    }

    const challenge = await prisma.twoFactorChallenge.findUnique({
      where: { id: challengeId },
    });
    if (!challenge) {
      return NextResponse.json({ error: "This sign-in attempt has expired. Start again." }, { status: 401 });
    }
    if (challenge.expires.getTime() < Date.now()) {
      await prisma.twoFactorChallenge.delete({ where: { id: challenge.id } }).catch(() => undefined);
      await refuseLoginEvent(challenge.loginEventId, "Login was timed out");
      return NextResponse.json(
        { error: "This sign-in attempt has timed out. Start again." },
        { status: 401 },
      );
    }
    if (challenge.attempts >= MAX_MFA_ATTEMPTS) {
      await prisma.twoFactorChallenge.delete({ where: { id: challenge.id } }).catch(() => undefined);
      await refuseLoginEvent(challenge.loginEventId, "Too many incorrect password attempts");
      return NextResponse.json(
        { error: "Too many incorrect passwords. Start signing in again." },
        { status: 401 },
      );
    }
    if (challenge.passwordVerified) {
      return NextResponse.json({ error: "The password step is already complete." }, { status: 409 });
    }

    const passwords = await prisma.signInPassword.findMany({
      where: { userId: challenge.userId },
      select: { id: true, passwordHash: true },
    });
    if (passwords.length === 0) {
      return NextResponse.json({ error: "No sign-in passwords are configured." }, { status: 400 });
    }

    let matchedId: string | null = null;
    for (const candidate of passwords) {
      if (await verifySignInPassword(password, candidate.passwordHash)) {
        matchedId = candidate.id;
        break;
      }
    }

    if (!matchedId) {
      const updated = await prisma.twoFactorChallenge.update({
        where: { id: challenge.id },
        data: { attempts: { increment: 1 } },
        select: { attempts: true },
      });
      if (updated.attempts >= MAX_MFA_ATTEMPTS) {
        await prisma.twoFactorChallenge.delete({ where: { id: challenge.id } }).catch(() => undefined);
        await refuseLoginEvent(challenge.loginEventId, "Too many incorrect password attempts");
        return NextResponse.json(
          { error: "Too many incorrect passwords. Start signing in again." },
          { status: 401 },
        );
      }
      await appendLoginStep(challenge.loginEventId, {
        step: "password",
        ok: false,
        detail: "Incorrect password",
      });
      return NextResponse.json({ error: "Incorrect password. Try again." }, { status: 401 });
    }

    await prisma.$transaction([
      prisma.signInPassword.update({
        where: { id: matchedId },
        data: { useCount: { increment: 1 }, lastUsedAt: new Date() },
      }),
      prisma.twoFactorChallenge.update({
        where: { id: challenge.id },
        data: { passwordVerified: true, attempts: 0 },
      }),
    ]);
    await appendLoginStep(challenge.loginEventId, { step: "password", ok: true, detail: "Password verified" });

    const totp = await prisma.totpCredential.findUnique({
      where: { userId: challenge.userId },
      select: { enabled: true },
    });

    const response = NextResponse.json({
      next: totp?.enabled ? "totp" : "complete",
      challenge: challenge.id,
    });
    response.cookies.set(
      MFA_PROOF_COOKIE,
      createMfaProof(challenge.id),
      mfaProofCookieOptions(),
    );
    return response;
  } catch (error) {
    console.error("Failed to verify sign-in password:", error);
    return NextResponse.json({ error: "Could not verify the password" }, { status: 500 });
  }
}
