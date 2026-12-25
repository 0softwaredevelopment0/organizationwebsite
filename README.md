<div align="center">
  <br />
  <img src="https://avatars.githubusercontent.com/u/0?v=4" width="120" style="border-radius: 50%;" alt="Software Development" />

  # OrganizationWebsite

  ### Website of the Software Development organization

  <p align="center">
    <a href="https://github.com/0softwaredevelopment0/OrganizationWebsite/blob/main/LICENSE.md">
      <img src="https://img.shields.io/badge/license-AGPLv3-blue.svg" alt="License: AGPL v3" />
    </a>
    <a href="https://nextjs.org/">
      <img src="https://img.shields.io/badge/Next.js-16-black" alt="Next.js 16" />
    </a>
    <a href="https://www.prisma.io/">
      <img src="https://img.shields.io/badge/Prisma-SQLite-green" alt="Prisma" />
    </a>
    <a href="https://www.typescriptlang.org/">
      <img src="https://img.shields.io/badge/TypeScript-5-blue" alt="TypeScript" />
    </a>
    <img src="https://img.shields.io/github/v/release/0softwaredevelopment0/OrganizationWebsite" alt="Latest release" />
  </p>

  <br />
</div>

---

## 📋 Overview

The organization website — a public face for the **[Software Development](https://github.com/0softwaredevelopment0)** GitHub organization. Features:

- **Landing page** — organization overview, project catalog from GitHub, community links
- **Blog/News** — post updates with cross-posting to Discord
- **Wiki** — DB-backed documentation articles with sections, drafts, ordering and a Markdown editor with live preview in the admin panel
- **Discord Chat** — send messages via webhook, message history in DB
- **GitHub Activity** — event logs with pagination, repo tabs, commit display
- **Admin Panel** — granular permission editor (suffix, frame color, priority), news, Discord webhook config, site license link config
- **Account session monitor** — login chains with the failing step, success/failure, login/logout time, masked IP addresses, device/browser/OS and automatic suspicious-login flags
- **Authentication** — sign in with GitHub, Discord or Google OAuth, or with a passkey
- **Passkeys** — add WebAuthn passkeys to an existing account and sign in with fingerprint, face, screen lock or a security key
- **Two-factor authentication** — optional TOTP codes for OAuth sign-ins (passkey sign-ins skip 2FA)
- **Sign-in password** — one extra Argon2id-hashed password required after OAuth sign-in, before any TOTP code

## 🚀 Tech Stack

| Technology | Version | Purpose |
|-----------|--------|---------|
| **Next.js** | 16 | React framework (App Router) |
| **React** | 19 | UI library |
| **TypeScript** | 5 | Type safety |
| **Tailwind CSS** | 4 | Styling |
| **Prisma** | 6 | ORM (SQLite) |
| **NextAuth** | 4 | OAuth (GitHub) |

## 🏃 Getting Started

```bash
# Install dependencies
npm install

# Set up the database
npm run db:push

# Start the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Environment variables (`.env`):

| Variable | Purpose |
|----------|---------|
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | GitHub OAuth app (sign-in) |
| `DISCORD_CLIENT_ID` / `DISCORD_CLIENT_SECRET` | Discord OAuth app (sign-in) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google OAuth client (sign-in) |
| `NEXTAUTH_SECRET` | NextAuth JWT/session encryption secret |
| `NEXTAUTH_URL` | Public site URL, e.g. `https://rizer001.opik.net` |
| `GITHUB_TOKEN` | GitHub API token (higher rate limits) |
| `GITHUB_USERNAME` | GitHub org name to fetch repos/activity for |
| `DISCORD_WEBHOOK_URL` | Discord webhook for news cross-posting and chat |
| `OWNER_EMAILS` | Comma-separated emails that always receive `owner` (any provider) |
| `ADMIN_EMAILS` | Comma-separated emails that always receive `admin` (any provider) |
| `OWNER_DISCORD_IDS` | Comma-separated Discord user IDs that always receive `owner` |
| `PASSKEY_ORIGIN` | Optional. Browser-facing origin for passkeys; defaults to `NEXTAUTH_URL` |
| `PASSKEY_RP_ID` | Optional. WebAuthn Relying Party ID (main domain); defaults to the hostname of `PASSKEY_ORIGIN` |
| `PASSKEY_RP_NAME` | Optional. Name shown by the browser during passkey prompts; defaults to `Software Development` |
| `TOTP_ISSUER` | Optional. Issuer shown in authenticator apps for 2FA; defaults to `Software Development` |

OAuth redirect (callback) URLs to register for each provider:

```
https://rizer001.opik.net/api/auth/callback/github
https://rizer001.opik.net/api/auth/callback/discord
https://rizer001.opik.net/api/auth/callback/google
```

For local development use `http://localhost:3000/api/auth/callback/<provider>`.

## 🔑 Passkeys (WebAuthn)

Passkeys are added to an existing account — there is no passkey-only signup:

1. Sign in with GitHub, Discord or Google.
2. Open `/account` and click **Add passkey** (fingerprint, face, screen lock or a security key).
   Up to **10** passkeys per account are allowed; the card shows how many slots are used.
3. Next time, use **Continue with Passkey** on `/auth/signin` — no email needed.

The browser binds a passkey to the public origin, so `NEXTAUTH_URL` (or `PASSKEY_ORIGIN`) must be the
real HTTPS URL in production. The server stores only the public key, the signature counter and a
label; the private key stays on the device. Challenges are single-use and expire after 5 minutes.
`prisma db push` creates the `Passkey` and `WebAuthnChallenge` tables.

## 🔐 Two-factor authentication (TOTP)

Optional second factor for **OAuth sign-ins only** — GitHub, Discord and Google. Passkey sign-ins
skip it, because a passkey is already a strong, phishing-resistant factor.

1. Sign in, open `/account`, and click **Set up 2FA** under Two-factor authentication.
2. Scan the QR code (or enter the secret) in any authenticator app, then confirm a 6-digit code.
3. Next OAuth sign-in redirects to `/auth/2fa` and asks for the current code before a session is
   issued. Codes are validated server-side (RFC 6238, SHA-1, 6 digits, 30 s, ±1 step drift).
4. Turn 2FA off from the same page by entering a current code.

The TOTP secret is stored in the `TotpCredential` row; pending login steps live in
`TwoFactorChallenge` (single-use, 5-minute TTL, 5 attempts). If the authenticator is lost, sign in
with a passkey (or ask an admin to clear the `TotpCredential` row).

## 🔑 Sign-in password (extra MFA factor)

Another optional factor for **OAuth sign-ins only** — passkey sign-ins skip it. It is not a login
credential: the OAuth provider still proves who you are, then this password proves it again.

- Exactly **one** password per account (several valid secrets only widen the attack surface). Set,
  replace or remove it under `/account` → Sign-in password.
- Stored only as an **Argon2id** hash (PHC string, 64 MiB / 3 passes). `useCount` and `lastUsedAt`
  are shown in the account page.
- Ordering: OAuth callback → `/auth/password` → (if TOTP is enabled) `/auth/2fa` → session. The
  password step is enforced server-side before the TOTP step and before the final session step.
- The password stage issues a short-lived HttpOnly proof cookie; the session-issuing credentials
  provider refuses to run without a verified challenge and that proof.
- `SignInPassword` stores the hashes; the shared `TwoFactorChallenge` gains `passwordVerified`.

## 🐳 Docker

```bash
docker build -t organization-website .
docker run -p 3000:3000 organization-website
```

## 📄 License

This project is licensed under the **GNU Affero General Public License v3.0 (AGPLv3)** — see [LICENSE](LICENSE.md).
