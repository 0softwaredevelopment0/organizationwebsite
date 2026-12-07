import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { argon2Verify, argon2id } from "hash-wasm";

/**
 * Sign-in passwords are an extra MFA factor for OAuth logins (never a primary
 * credential). Only one is allowed: several valid secrets would widen the
 * attack surface for no real benefit. Hashes are Argon2id PHC strings; the raw
 * password is never stored or logged.
 */
export const MAX_SIGN_IN_PASSWORDS = 1;
export const MAX_MFA_ATTEMPTS = 5;
export const SIGN_IN_PASSWORD_MIN_LENGTH = 8;
export const SIGN_IN_PASSWORD_MAX_LENGTH = 200;

// OWASP-recommended Argon2id baseline (64 MiB, 3 passes). Each login verifies
// at most MAX_SIGN_IN_PASSWORDS hashes.
const ARGON2_MEMORY_KIB = 65536;
const ARGON2_ITERATIONS = 3;
const ARGON2_PARALLELISM = 1;
const ARGON2_HASH_LENGTH = 32;

export async function hashSignInPassword(password: string): Promise<string> {
  return argon2id({
    password,
    salt: randomBytes(16),
    parallelism: ARGON2_PARALLELISM,
    iterations: ARGON2_ITERATIONS,
    memorySize: ARGON2_MEMORY_KIB,
    hashLength: ARGON2_HASH_LENGTH,
    outputType: "encoded",
  });
}

export async function verifySignInPassword(password: string, hash: string): Promise<boolean> {
  try {
    return await argon2Verify({ password, hash });
  } catch {
    return false;
  }
}

export function validateSignInPassword(password: unknown): string | null {
  if (typeof password !== "string") return "Password is required";
  if (password.length < SIGN_IN_PASSWORD_MIN_LENGTH) {
    return `Use at least ${SIGN_IN_PASSWORD_MIN_LENGTH} characters`;
  }
  if (password.length > SIGN_IN_PASSWORD_MAX_LENGTH) {
    return `Use at most ${SIGN_IN_PASSWORD_MAX_LENGTH} characters`;
  }
  return null;
}

export const MFA_PROOF_COOKIE = "mfa-proof";

function proofSecret(): string {
  return process.env.NEXTAUTH_SECRET || "insecure-development-secret";
}

/**
 * Short-lived cookie proof that the password stage passed. Without it the
 * final credentials provider refuses to issue a session, so the challenge id
 * alone (visible in the URL) is not enough to skip the password.
 */
export function createMfaProof(challengeId: string): string {
  return createHmac("sha256", proofSecret()).update(`mfa-proof:${challengeId}`).digest("base64url");
}

export function verifyMfaProof(challengeId: string, proof: string | null | undefined): boolean {
  if (!proof) return false;
  const expected = Buffer.from(createMfaProof(challengeId));
  const provided = Buffer.from(proof);
  return expected.length === provided.length && timingSafeEqual(expected, provided);
}

export function mfaProofCookieOptions() {
  const origin = (process.env.PASSKEY_ORIGIN || process.env.NEXTAUTH_URL || "http://localhost:3000").replace(/\/+$/, "");
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: origin.startsWith("https://"),
    path: "/",
    maxAge: 5 * 60,
  };
}

export function readCookie(cookieHeader: string | null | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}
