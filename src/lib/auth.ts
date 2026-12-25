import { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import DiscordProvider from "next-auth/providers/discord";
import GitHubProvider from "next-auth/providers/github";
import GoogleProvider from "next-auth/providers/google";
import { verifyAuthenticationResponse } from "@simplewebauthn/server";
import { prisma } from "@/lib/prisma";
import { consumeChallenge, getWebAuthnConfig, parseTransports } from "@/lib/webauthn";
import { MAX_TWO_FACTOR_ATTEMPTS, TWO_FACTOR_TTL_MS, verifyTotp } from "@/lib/totp";
import { MAX_MFA_ATTEMPTS, MFA_PROOF_COOKIE, readCookie, verifyMfaProof } from "@/lib/mfa";
import { randomUUID } from "node:crypto";
import {
  appendLoginStep,
  attachSessionToLoginEvent,
  completeLoginEvent,
  createLoginEvent,
  failLoginEvent,
  findLatestPendingLoginEvent,
  getRequestMeta,
  logLogout,
  metaFromHeaders,
  recordFailedLogin,
  type RequestMeta,
} from "@/lib/auth-events";
import { effectivePriority, effectiveSuffix, effectiveSuffixColor, resolvePermissions } from "@/lib/permissions";

type AuthRequest = { headers?: Record<string, string | string[] | undefined> };

function metaFromReq(req: AuthRequest | undefined): RequestMeta {
  return metaFromHeaders(req?.headers || {});
}

/**
 * Site user id derived from the OAuth account.
 *
 * GitHub and Discord keep the raw provider id because existing rows (owner,
 * roles, news authors) were created that way. Google ids are prefixed so they
 * can never collide with the numeric GitHub/Discord ids.
 */
function siteUserId(provider: string, providerAccountId: string): string {
  if (provider === "github" || provider === "discord") return providerAccountId;
  return `${provider}:${providerAccountId}`;
}

function parseList(value: string | undefined): string[] {
  return (value || "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

const AUTH_PROVIDERS = new Set(["github", "discord", "google"]);

/**
 * Passkey sign-in: the browser sends the WebAuthn assertion through the
 * credentials provider. The assertion is verified against the challenge that
 * /api/passkey/login/options stored, then the owning account is returned.
 */
async function authorizePasskey(
  credentials: Record<string, string> | undefined,
  req: AuthRequest,
) {
  const meta = metaFromReq(req);
  const fail = async (detail: string) => {
    await recordFailedLogin({ provider: "passkey", failedStep: "passkey", detail, meta });
    return null;
  };
  try {
    if (!credentials?.payload) return fail("Missing passkey assertion");
    const payload = JSON.parse(credentials.payload) as {
      type?: string;
      response?: { id?: string };
    };
    if (payload.type !== "authentication" || !payload.response?.id) {
      return fail("Invalid passkey assertion");
    }

    const cookieHeader = req.headers?.cookie;
    const challenge = await consumeChallenge(
      Array.isArray(cookieHeader) ? cookieHeader[0] : cookieHeader ?? null,
      "authentication",
    );
    if (!challenge) return fail("Passkey challenge expired or missing");

    const passkey = await prisma.passkey.findUnique({
      where: { credentialId: payload.response.id },
      include: { user: true },
    });
    if (!passkey) return fail("Unknown passkey credential");

    const { origin, rpID } = getWebAuthnConfig();
    const verification = await verifyAuthenticationResponse({
      response: payload.response as Parameters<typeof verifyAuthenticationResponse>[0]["response"],
      expectedChallenge: challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      credential: {
        id: passkey.credentialId,
        publicKey: new Uint8Array(passkey.publicKey),
        counter: Number(passkey.counter),
        transports: parseTransports(passkey.transports),
      },
      requireUserVerification: false,
    });
    if (!verification.verified) {
      await recordFailedLogin({
        userId: passkey.user.id,
        identifier: passkey.user.email,
        provider: "passkey",
        failedStep: "passkey",
        detail: "Passkey signature verification failed",
        meta,
      });
      return null;
    }

    await prisma.passkey.update({
      where: { id: passkey.id },
      data: {
        counter: BigInt(verification.authenticationInfo.newCounter),
        lastUsedAt: new Date(),
        deviceType: verification.authenticationInfo.credentialDeviceType,
        backedUp: verification.authenticationInfo.credentialBackedUp,
      },
    });

    const loginEventId = await createLoginEvent({
      userId: passkey.user.id,
      identifier: passkey.user.email,
      provider: "passkey",
      step: "passkey",
      meta,
    });

    return {
      id: passkey.user.id,
      name: passkey.user.name,
      email: passkey.user.email,
      image: passkey.user.image,
      role: passkey.user.role,
      loginEventId,
    };
  } catch (error) {
    console.error("Passkey sign-in failed:", error);
    await recordFailedLogin({ provider: "passkey", failedStep: "passkey", detail: "Passkey verification error", meta });
    return null;
  }
}

/**
 * Second step of an OAuth sign-in for accounts with TOTP enabled. The
 * challenge row was created by the signIn callback; a valid code completes the
 * login. Passkey sign-ins never reach this path.
 */
async function authorizeTotp(credentials: Record<string, string> | undefined, req: AuthRequest) {
  const meta = metaFromReq(req);
  try {
    const challengeId = credentials?.challenge;
    const code = credentials?.code?.replace(/[\s-]/g, "");
    if (!challengeId || !code) {
      await recordFailedLogin({ provider: "totp", failedStep: "totp", detail: "Missing code", meta });
      return null;
    }

    const challenge = await prisma.twoFactorChallenge.findUnique({
      where: { id: challengeId },
    });
    if (!challenge) {
      await recordFailedLogin({ provider: "totp", failedStep: "totp", detail: "Unknown or expired challenge", meta });
      return null;
    }
    const eventId = challenge.loginEventId;

    if (challenge.expires.getTime() < Date.now() || challenge.attempts >= MAX_TWO_FACTOR_ATTEMPTS) {
      await prisma.twoFactorChallenge.delete({ where: { id: challenge.id } }).catch(() => undefined);
      await failLoginEvent(eventId, "totp", "Code expired or too many attempts");
      return null;
    }

    // Count the attempt before checking, so wrong guesses burn the budget.
    const updatedChallenge = await prisma.twoFactorChallenge.update({
      where: { id: challenge.id },
      data: { attempts: { increment: 1 } },
      select: { attempts: true },
    });

    // When the account has sign-in passwords, the password stage must be done
    // first. This is enforced here as well as in the redirect to prevent a
    // direct call to the TOTP provider from skipping it.
    const passwordCount = await prisma.signInPassword.count({
      where: { userId: challenge.userId },
    });
    if (passwordCount > 0 && !challenge.passwordVerified) {
      await failLoginEvent(eventId, "password", "Password step was not completed");
      return null;
    }

    const credential = await prisma.totpCredential.findUnique({
      where: { userId: challenge.userId },
      include: { user: true },
    });
    if (!credential || !credential.enabled) {
      await failLoginEvent(eventId, "totp", "Authenticator is not enabled");
      return null;
    }
    if (!verifyTotp(credential.secret, code)) {
      if (updatedChallenge.attempts >= MAX_TWO_FACTOR_ATTEMPTS) {
        await prisma.twoFactorChallenge.delete({ where: { id: challenge.id } }).catch(() => undefined);
        await failLoginEvent(eventId, "totp", "Too many invalid codes");
      } else {
        await appendLoginStep(eventId, { step: "totp", ok: false, detail: "Invalid code" });
      }
      return null;
    }

    await prisma.twoFactorChallenge.delete({ where: { id: challenge.id } }).catch(() => undefined);
    await prisma.totpCredential.update({
      where: { userId: challenge.userId },
      data: { lastUsedAt: new Date() },
    });
    await completeLoginEvent(eventId, "totp", "Code verified");

    return {
      id: credential.user.id,
      name: credential.user.name,
      email: credential.user.email,
      image: credential.user.image,
      role: credential.user.role,
      loginEventId: eventId,
    };
  } catch (error) {
    console.error("TOTP sign-in failed:", error);
    await recordFailedLogin({ provider: "totp", failedStep: "totp", detail: "TOTP verification error", meta });
    return null;
  }
}

/**
 * Final step for accounts protected by sign-in passwords when TOTP is not
 * enabled. The password itself was verified by /api/mfa/password, which set an
 * HttpOnly proof cookie; this provider only turns that proof into a session.
 */
async function authorizeMfa(
  credentials: Record<string, string> | undefined,
  req: AuthRequest,
) {
  const meta = metaFromReq(req);
  try {
    const challengeId = credentials?.challenge;
    if (!challengeId) {
      await recordFailedLogin({ provider: "password", failedStep: "session", detail: "Missing challenge", meta });
      return null;
    }

    const challenge = await prisma.twoFactorChallenge.findUnique({
      where: { id: challengeId },
    });
    if (!challenge) {
      await recordFailedLogin({ provider: "password", failedStep: "session", detail: "Unknown or expired challenge", meta });
      return null;
    }
    const eventId = challenge.loginEventId;
    if (challenge.expires.getTime() < Date.now() || challenge.attempts >= MAX_MFA_ATTEMPTS) {
      await prisma.twoFactorChallenge.delete({ where: { id: challenge.id } }).catch(() => undefined);
      await failLoginEvent(eventId, "session", "Challenge expired or too many attempts");
      return null;
    }
    if (!challenge.passwordVerified) {
      await failLoginEvent(eventId, "password", "Password step was not completed");
      return null;
    }

    const cookieHeader = req.headers?.cookie;
    const proof = readCookie(
      Array.isArray(cookieHeader) ? cookieHeader[0] : cookieHeader ?? null,
      MFA_PROOF_COOKIE,
    );
    if (!verifyMfaProof(challenge.id, proof)) {
      await failLoginEvent(eventId, "session", "Missing or invalid password proof");
      return null;
    }

    const [user, totp] = await Promise.all([
      prisma.user.findUnique({ where: { id: challenge.userId } }),
      prisma.totpCredential.findUnique({
        where: { userId: challenge.userId },
        select: { enabled: true },
      }),
    ]);
    // With TOTP enabled the session may only come from the TOTP provider.
    if (!user || totp?.enabled) {
      await failLoginEvent(eventId, "session", "Session not allowed for this account state");
      return null;
    }

    await prisma.twoFactorChallenge.delete({ where: { id: challenge.id } }).catch(() => undefined);
    await completeLoginEvent(eventId, "session", "Session issued");
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      image: user.image,
      role: user.role,
      loginEventId: eventId,
    };
  } catch (error) {
    console.error("Password MFA sign-in failed:", error);
    await recordFailedLogin({ provider: "password", failedStep: "session", detail: "Session step error", meta });
    return null;
  }
}

function resolveEmailRole(email: string | null | undefined): "owner" | "admin" | null {
  const normalizedEmail = email?.trim().toLowerCase() || "";
  if (!normalizedEmail) return null;
  if (parseList(process.env.OWNER_EMAILS).includes(normalizedEmail)) return "owner";
  if (parseList(process.env.ADMIN_EMAILS).includes(normalizedEmail)) return "admin";
  return null;
}

/**
 * Owner/admin is decided by email (or an explicit Discord user id), never by
 * a provider username: usernames differ per provider and can be changed.
 */
function resolvePrivilegedRole({
  provider,
  providerAccountId,
  email,
}: {
  provider: string | null | undefined;
  providerAccountId: string | null | undefined;
  email: string | null | undefined;
}): "owner" | "admin" | null {
  const emailRole = resolveEmailRole(email);
  if (emailRole) return emailRole;

  if (provider === "discord" && providerAccountId) {
    const ownerDiscordIds = parseList(process.env.OWNER_DISCORD_IDS);
    if (ownerDiscordIds.includes(providerAccountId.toLowerCase())) return "owner";
  }

  return null;
}

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      id: "passkey",
      name: "Passkey",
      credentials: {
        payload: { label: "Passkey assertion", type: "text" },
      },
      authorize: authorizePasskey,
    }),
    CredentialsProvider({
      id: "totp",
      name: "Two-factor code",
      credentials: {
        challenge: { label: "Challenge", type: "text" },
        code: { label: "Code", type: "text" },
      },
      authorize: authorizeTotp,
    }),
    CredentialsProvider({
      id: "mfa",
      name: "Sign-in password",
      credentials: {
        challenge: { label: "Challenge", type: "text" },
      },
      authorize: authorizeMfa,
    }),
    ...(process.env.DISCORD_CLIENT_ID && process.env.DISCORD_CLIENT_SECRET
      ? [
          DiscordProvider({
            clientId: process.env.DISCORD_CLIENT_ID,
            clientSecret: process.env.DISCORD_CLIENT_SECRET,
            // Discord sends iss=https://discord.com (RFC 9207). NextAuth's
            // bundled openid-client requires the issuer to be configured or
            // the callback fails with "issuer must be configured on the issuer".
            issuer: "https://discord.com",
          }),
        ]
      : []),
    ...(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET
      ? [GitHubProvider({ clientId: process.env.GITHUB_CLIENT_ID, clientSecret: process.env.GITHUB_CLIENT_SECRET })]
      : []),
    ...(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ? [
          GoogleProvider({
            clientId: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
            authorization: { params: { prompt: "select_account" } },
          }),
        ]
      : []),
  ],
  session: {
    strategy: "jwt",
  },
  callbacks: {
    async signIn({ user, account, profile }) {
      const providerId = account?.providerAccountId;
      let twoFactorRedirect: string | null = null;
      if (providerId && account?.provider && AUTH_PROVIDERS.has(account.provider)) {
        try {
          const profileData = profile as any;
          const userId = siteUserId(account.provider, providerId);
          // GitHub login (username) comes from profile.login; Discord uses
          // profile.username. Google has no public username.
          const username =
            account.provider === "github"
              ? profileData?.login || null
              : account.provider === "discord"
                ? profileData?.username || null
                : null;
          const privilegedRole = resolvePrivilegedRole({
            provider: account.provider,
            providerAccountId: providerId,
            email: user.email,
          });

          const existingUser = await prisma.user.findUnique({
            where: { id: userId },
          });

          // Link providers by verified email instead of failing on the unique
          // User.email constraint. The resolved site id is written back to
          // `user.id` so the JWT callback uses the same row.
          let siteUser = existingUser;
          if (!siteUser && user.email) {
            const byEmail = await prisma.user.findUnique({
              where: { email: user.email },
            });
            if (byEmail) {
              siteUser = byEmail;
            }
          }

          if (siteUser) {
            // Keep the NextAuth user id in sync with the site row so the JWT
            // callback resolves the same user.
            user.id = siteUser.id;
            // Owner must always be owner in DB (protection against removal)
            const role =
              privilegedRole === "owner"
                ? "owner"
                : privilegedRole === "admin" && siteUser.role !== "owner"
                  ? "admin"
                  : siteUser.role;
            await prisma.user.update({
              where: { id: siteUser.id },
              data: {
                name: user.name,
                username: username || siteUser.username,
                image: user.image,
                email: user.email,
                role,
              },
            });
          } else {
            const role = privilegedRole || "user";
            user.id = userId;
            await prisma.user.create({
              data: {
                id: userId,
                name: user.name,
                username,
                email: user.email,
                image: user.image,
                role,
              },
            });
          }

          // Extra factors apply to OAuth logins only. Password (if any) comes
          // first, then TOTP. Passkey sign-ins use a separate provider and
          // never hit this branch.
          const [totp, passwordCount] = await Promise.all([
            prisma.totpCredential.findUnique({
              where: { userId: user.id },
              select: { enabled: true },
            }),
            prisma.signInPassword.count({ where: { userId: user.id } }),
          ]);
          const meta = await getRequestMeta();
          const loginEventId = await createLoginEvent({
            userId: user.id,
            identifier: user.email || username || null,
            provider: account.provider,
            step: "oauth",
            meta,
            pending: true,
          });
          (user as typeof user & { loginEventId?: string | null }).loginEventId = loginEventId;

          if (passwordCount > 0 || totp?.enabled) {
            prisma.twoFactorChallenge
              .deleteMany({ where: { expires: { lt: new Date() } } })
              .catch(() => undefined);
            const challenge = await prisma.twoFactorChallenge.create({
              data: {
                userId: user.id,
                expires: new Date(Date.now() + TWO_FACTOR_TTL_MS),
                loginEventId: loginEventId || null,
              },
              select: { id: true },
            });
            twoFactorRedirect =
              passwordCount > 0
                ? `/auth/password?challenge=${challenge.id}`
                : `/auth/2fa?challenge=${challenge.id}`;
          }
        } catch (err) {
          console.error("Failed to save user to DB:", err);
        }
      }
      if (twoFactorRedirect) return twoFactorRedirect;
      return true;
    },

    async jwt({ token, account, user }) {
      if (account?.providerAccountId) {
        token.provider = account.provider;
        // signIn stores the resolved site id on `user` (email-linked accounts
        // reuse an existing row); fall back to the provider-derived id.
        token.id = user?.id || siteUserId(account.provider, account.providerAccountId);
        token.role = "user";
        // A completed sign-in (OAuth cycle or passkey) is a strong proof of
        // identity; sensitive account changes accept it as a 15-minute
        // step-up. `account` is only present when a session is first issued.
        token.authTime = Date.now();
        token.sid = randomUUID();
        // Finish the login chain created by the provider/passkey authorize
        // step and remember which session row it belongs to (for logout time).
        const explicitEventId = (user as (typeof user & { loginEventId?: string | null }))?.loginEventId || null;
        const finalUserId = token.id as string | undefined;
        if (finalUserId) {
          const eventId = explicitEventId || (await findLatestPendingLoginEvent(finalUserId));
          await completeLoginEvent(eventId, "session", "Session issued");
          await attachSessionToLoginEvent(eventId, token.sid as string);
        }
      }

      // Tokens issued before session tracking have no sid. Derive a stable
      // fallback so account routes still know which session is current.
      if (!token.sid) {
        const fallbackKey =
          (token.id as string | undefined) ||
          (token.sub as string | undefined) ||
          (token.email as string | undefined) ||
          "unknown";
        token.sid = `legacy:${fallbackKey}`;
      }

      // A revoked session (logoutAt set by the session monitor or a sign-out)
      // must stop working immediately, even if the JWT cookie was copied.
      if (token.sid) {
        try {
          const sessionEvent = await prisma.loginEvent.findUnique({
            where: { sessionId: token.sid as string },
            select: { logoutAt: true },
          });
          if (sessionEvent?.logoutAt) {
            token.revoked = true;
            token.id = "";
            token.role = "user";
            token.permissions = [];
            return token;
          }
        } catch (err) {
          console.error("Failed to check session revocation:", err);
        }
      }

      // Always check permissions from DB on every request
      // (not just on login, so permission/suffix changes apply instantly)
      // Use token.id or token.sub (for old tokens without id)
      const userId = token.id || token.sub;
      try {
        let dbUser = userId
          ? await prisma.user.findUnique({
              where: { id: userId as string },
              select: {
                id: true,
                role: true,
                username: true,
                email: true,
                suffix: true,
                suffixColor: true,
                priority: true,
                permissions: true,
                permissionsCustomized: true,
              },
            })
          : null;

        // Self-heal tokens issued before email linking existed (e.g. an old
        // Google session whose id is google:<sub> but the person already has
        // a GitHub row with the same email).
        if (!dbUser && token.email) {
          dbUser = await prisma.user.findUnique({
            where: { email: token.email as string },
            select: {
              id: true,
              role: true,
              username: true,
              email: true,
              suffix: true,
              suffixColor: true,
              priority: true,
              permissions: true,
              permissionsCustomized: true,
            },
          });
          if (dbUser) token.id = dbUser.id;
        }

        if (dbUser) {
          const privilegedRole = resolvePrivilegedRole({
            provider: token.provider as string | undefined,
            providerAccountId: (token.sub as string | undefined) || null,
            email: dbUser.email || (token.email as string | undefined),
          });
          const role =
            privilegedRole === "owner"
              ? "owner"
              : privilegedRole === "admin" && dbUser.role !== "owner"
                ? "admin"
                : dbUser.role;

          if (role !== dbUser.role) {
            await prisma.user.update({
              where: { id: dbUser.id },
              data: { role },
            });
          }

          token.id = dbUser.id;
          token.role = role;
          token.permissions = resolvePermissions({ ...dbUser, role });
          token.suffix = effectiveSuffix(dbUser);
          token.suffixColor = effectiveSuffixColor(dbUser);
          token.priority = effectivePriority(dbUser);
        }
      } catch (err) {
        console.error("Failed to read user permissions from DB:", err);
      }

      return token;
    },

    async session({ session, token }) {
      // Revoked sessions report no session at all, so pages redirect to
      // sign-in and API routes answer 401.
      if (token.revoked) {
        return null as unknown as typeof session;
      }
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = (token.role as string) || "user";
        session.user.permissions = Array.isArray(token.permissions) ? token.permissions : [];
        session.user.suffix = token.suffix;
        session.user.suffixColor = token.suffixColor;
        session.user.priority = token.priority;
        session.user.sessionId = token.sid;
        session.user.authTime = typeof token.authTime === "number" ? token.authTime : undefined;
      }
      return session;
    },
  },
  events: {
    async signOut(message) {
      const token = (message as { token?: { sid?: string } }).token;
      await logLogout(token?.sid, "signout");
    },
  },
  pages: {
    signIn: "/auth/signin",
    error: "/auth/error",
  },
};
