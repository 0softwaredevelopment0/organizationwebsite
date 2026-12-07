import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import type { Session } from "next-auth";
import { readCookie } from "@/lib/mfa";

/**
 * Step-up (re-authentication) session for sensitive account changes.
 *
 * Managing credentials — passkeys, the sign-in password and TOTP — is
 * destructive if done by someone who merely has a stolen browser session. So
 * every create/remove action asks the user to prove they are the account owner
 * again. A successful proof (a passkey assertion, the current sign-in password,
 * a current TOTP code, or a fresh OAuth sign-in) issues a short-lived
 * "elevation" cookie.
 *
 * The cookie is stateless: an HMAC-signed payload with the user id, the client
 * IP and the expiry. It is valid for 15 minutes, and it stops working at once
 * if the account changes (user id mismatch) or the IP changes. Nothing is
 * written to the database, so no schema change is needed.
 */
export const STEP_UP_COOKIE = "step-up";
export const STEP_UP_TTL_MS = 15 * 60 * 1000;

type StepUpPayload = {
  /** user id the elevation belongs to */
  u: string;
  /** client IP the elevation was issued to */
  i: string;
  /** expiry, ms since epoch */
  e: number;
  /** random nonce, so two tokens are never byte-identical */
  n: string;
};

function stepUpSecret(): string {
  return `${process.env.NEXTAUTH_SECRET || "insecure-development-secret"}:step-up`;
}

function sign(value: string): string {
  return createHmac("sha256", stepUpSecret()).update(value).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const expected = Buffer.from(a);
  const provided = Buffer.from(b);
  return expected.length === provided.length && timingSafeEqual(expected, provided);
}

/**
 * Client IP as seen by the host nginx. `x-real-ip` is overwritten by nginx with
 * `$remote_addr`, so it cannot be spoofed by the browser; `x-forwarded-for` is
 * only a fallback for a different proxy setup. Without either header (local
 * `next start`, health checks) every request maps to "unknown", which still
 * keeps the binding consistent.
 */
export function getClientIp(request: Request): string {
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }

  return "unknown";
}

export function createStepUpToken(
  userId: string,
  ip: string,
  expiresAt = Date.now() + STEP_UP_TTL_MS,
): { token: string; expiresAt: number } {
  const payload: StepUpPayload = {
    u: userId,
    i: ip,
    e: expiresAt,
    n: randomBytes(12).toString("base64url"),
  };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return { token: `${body}.${sign(body)}`, expiresAt };
}

/** Returns the expiry when the token is genuine, unexpired and matches user/IP. */
export function verifyStepUpToken(
  token: string | null | undefined,
  userId: string,
  ip: string,
): number | null {
  if (!token) return null;

  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, signature] = parts;
  if (!safeEqual(sign(body), signature)) return null;

  let payload: StepUpPayload;
  try {
    payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as StepUpPayload;
  } catch {
    return null;
  }

  if (typeof payload?.u !== "string" || typeof payload?.i !== "string") return null;
  if (typeof payload?.e !== "number" || payload.e <= Date.now()) return null;
  if (payload.u !== userId) return null;
  if (payload.i !== ip) return null;

  return payload.e;
}

/** Expiry of the elevation carried by the request cookie, or null. */
export function getStepUpExpiry(request: Request, userId: string): number | null {
  const token = readCookie(request.headers.get("cookie"), STEP_UP_COOKIE);
  return verifyStepUpToken(token, userId, getClientIp(request));
}

/**
 * A sign-in that completed less than 15 minutes ago counts as a full OAuth
 * cycle and can be promoted to an elevation without another prompt. The
 * timestamp is written into the NextAuth JWT in the `jwt` callback, so the
 * client cannot fake it.
 */
export function getFreshLoginExpiry(session: Session | null): number | null {
  const authTime = session?.user?.authTime;
  if (typeof authTime !== "number" || !Number.isFinite(authTime)) return null;
  const expiry = authTime + STEP_UP_TTL_MS;
  return expiry > Date.now() ? expiry : null;
}

export function stepUpCookieOptions(expiresAt: number) {
  const origin = (
    process.env.PASSKEY_ORIGIN ||
    process.env.NEXTAUTH_URL ||
    "http://localhost:3000"
  ).replace(/\/+$/, "");
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: origin.startsWith("https://"),
    path: "/",
    maxAge: Math.max(0, Math.floor((expiresAt - Date.now()) / 1000)),
  };
}

/** Issue (or refresh) the elevation cookie on a response. */
export function setStepUpCookie(
  response: NextResponse,
  request: Request,
  userId: string,
  expiresAt = Date.now() + STEP_UP_TTL_MS,
): number {
  const { token } = createStepUpToken(userId, getClientIp(request), expiresAt);
  response.cookies.set(STEP_UP_COOKIE, token, stepUpCookieOptions(expiresAt));
  return expiresAt;
}

/** Shared 403 body for sensitive endpoints that need a step-up first. */
export function stepUpRequiredResponse(): NextResponse {
  return NextResponse.json(
    { error: "Verify it's you to continue.", code: "step_up_required" },
    { status: 403 },
  );
}

/** Null when elevated, otherwise the 403 response the route should return. */
export function requireStepUp(request: Request, userId: string): NextResponse | null {
  if (getStepUpExpiry(request, userId) !== null) return null;
  return stepUpRequiredResponse();
}
