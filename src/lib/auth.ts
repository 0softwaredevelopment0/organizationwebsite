import { NextAuthOptions } from "next-auth";
import DiscordProvider from "next-auth/providers/discord";
import GitHubProvider from "next-auth/providers/github";
import GoogleProvider from "next-auth/providers/google";
import { prisma } from "@/lib/prisma";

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
        } catch (err) {
          console.error("Failed to save user to DB:", err);
        }
      }
      return true;
    },

    async jwt({ token, account, user }) {
      if (account?.providerAccountId) {
        token.provider = account.provider;
        // signIn stores the resolved site id on `user` (email-linked accounts
        // reuse an existing row); fall back to the provider-derived id.
        token.id = user?.id || siteUserId(account.provider, account.providerAccountId);
        token.role = "user";
      }

      // Always check role from DB on every request
      // (not just on login, so owner/admin role applies instantly)
      // Use token.id or token.sub (for old tokens without id)
      const userId = token.id || token.sub;
      try {
        let dbUser = userId
          ? await prisma.user.findUnique({
              where: { id: userId as string },
              select: { id: true, role: true, username: true, email: true },
            })
          : null;

        // Self-heal tokens issued before email linking existed (e.g. an old
        // Google session whose id is google:<sub> but the person already has
        // a GitHub row with the same email).
        if (!dbUser && token.email) {
          dbUser = await prisma.user.findUnique({
            where: { email: token.email as string },
            select: { id: true, role: true, username: true, email: true },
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
        }
      } catch (err) {
        console.error("Failed to read user role from DB:", err);
      }

      return token;
    },

    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = (token.role as string) || "user";
      }
      return session;
    },
  },
  pages: {
    signIn: "/auth/signin",
    error: "/auth/error",
  },
};
