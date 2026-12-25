import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";

/**
 * WebAuthn (passkey) configuration.
 *
 * The browser-facing origin matters here, not the internal one: passkeys are
 * bound to the domain the user sees. `NEXTAUTH_URL` is the public URL of the
 * site (`https://rizer001.opik.net`), so it is the default; the PASSKEY_*
 * variables exist for local development or a different public URL.
 */
export function getWebAuthnConfig() {
  const origin = (
    process.env.PASSKEY_ORIGIN ||
    process.env.NEXTAUTH_URL ||
    "http://localhost:3000"
  ).replace(/\/+$/, "");
  const rpID = process.env.PASSKEY_RP_ID || new URL(origin).hostname;
  const rpName = process.env.PASSKEY_RP_NAME || "Software Development";
  return { origin, rpID, rpName };
}

export const CHALLENGE_COOKIE = "webauthn-challenge";
export const CHALLENGE_TTL_MS = 5 * 60 * 1000;

/** Hard cap per account: passkeys are sign-in methods, not collectibles. */
export const MAX_PASSKEYS = 10;

/** Wrong passkey attempts allowed in one sign-in chain before it is cancelled. */
export const MAX_PASSKEY_ATTEMPTS = 5;

export const challengeCookieOptions = () => {
  const { origin } = getWebAuthnConfig();
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: origin.startsWith("https://"),
    path: "/",
    maxAge: CHALLENGE_TTL_MS / 1000,
  };
};

export type ChallengeType = "registration" | "authentication";

/**
 * Persist the challenge server-side so it can be consumed exactly once,
 * even though the browser only carries an opaque row id in the cookie.
 */
export async function createChallenge(type: ChallengeType, challenge: string, userId?: string) {
  // Opportunistic cleanup of expired rows; cheap because the table is tiny.
  prisma.webAuthnChallenge
    .deleteMany({ where: { expires: { lt: new Date() } } })
    .catch(() => undefined);

  return prisma.webAuthnChallenge.create({
    data: {
      challenge,
      type,
      userId: userId || null,
      expires: new Date(Date.now() + CHALLENGE_TTL_MS),
    },
    select: { id: true },
  });
}

export type ChallengeEntry = {
  id: string;
  challenge: string;
  type: string;
  userId: string | null;
  expires: Date;
  attempts: number;
  loginEventId: string | null;
};

/** Read the challenge row referenced by the request cookie without consuming it. */
export async function getChallengeEntry(
  cookieHeader: string | null | undefined,
): Promise<ChallengeEntry | null> {
  const id = readCookie(cookieHeader, CHALLENGE_COOKIE);
  if (!id) return null;
  return prisma.webAuthnChallenge.findUnique({
    where: { id },
    select: {
      id: true,
      challenge: true,
      type: true,
      userId: true,
      expires: true,
      attempts: true,
      loginEventId: true,
    },
  });
}

/**
 * Create a fresh usernameless sign-in challenge. When a previous sign-in
 * challenge is still alive, its failed-attempt count and LoginEvent chain are
 * carried over so retries stay in one monitored attempt.
 */
export async function createSignInChallenge(
  challenge: string,
  cookieHeader: string | null | undefined,
) {
  const previous = await getChallengeEntry(cookieHeader);
  let attempts = 0;
  let loginEventId: string | null = null;

  if (previous) {
    const reusable =
      previous.type === "authentication" &&
      !previous.userId &&
      previous.expires.getTime() >= Date.now() &&
      previous.attempts < MAX_PASSKEY_ATTEMPTS;
    if (reusable) {
      attempts = previous.attempts;
      loginEventId = previous.loginEventId;
    }
    await prisma.webAuthnChallenge.delete({ where: { id: previous.id } }).catch(() => undefined);
  }

  // Opportunistic cleanup of expired rows and abandoned anonymous chains.
  prisma.webAuthnChallenge
    .deleteMany({ where: { expires: { lt: new Date() } } })
    .catch(() => undefined);
  prisma.loginEvent
    .deleteMany({
      where: {
        provider: "passkey",
        success: null,
        userId: null,
        createdAt: { lt: new Date(Date.now() - CHALLENGE_TTL_MS) },
      },
    })
    .catch(() => undefined);

  return prisma.webAuthnChallenge.create({
    data: {
      challenge,
      type: "authentication",
      userId: null,
      expires: new Date(Date.now() + CHALLENGE_TTL_MS),
      attempts,
      loginEventId,
    },
    select: { id: true },
  });
}

function readCookie(cookieHeader: string | null | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

/**
 * Look up and delete the challenge referenced by the request cookie.
 * Returns null when the cookie is missing, expired, already used or belongs
 * to a different flow/user.
 */
export async function consumeChallenge(
  cookieHeader: string | null | undefined,
  type: ChallengeType,
  userId?: string,
): Promise<string | null> {
  const id = readCookie(cookieHeader, CHALLENGE_COOKIE);
  if (!id) return null;

  const row = await prisma.webAuthnChallenge.findUnique({ where: { id } });
  if (!row) return null;

  // Single use: remove it before verification so a replayed response cannot
  // be checked twice.
  await prisma.webAuthnChallenge.delete({ where: { id } }).catch(() => undefined);

  if (row.type !== type) return null;
  if (row.expires.getTime() < Date.now()) return null;
  if (userId && row.userId !== userId) return null;

  return row.challenge;
}

export function consumeChallengeFromRequest(
  request: NextRequest,
  type: ChallengeType,
  userId?: string,
): Promise<string | null> {
  return consumeChallenge(request.headers.get("cookie"), type, userId);
}

export function parseTransports(value: string | null | undefined): string[] | undefined {
  const list = (value || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  return list.length ? list : undefined;
}

export function serializeTransports(value: string[] | undefined): string | null {
  return value && value.length ? value.join(",") : null;
}
