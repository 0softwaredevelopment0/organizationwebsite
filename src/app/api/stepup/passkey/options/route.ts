import { NextResponse } from "next/server";
import { generateAuthenticationOptions } from "@simplewebauthn/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  CHALLENGE_COOKIE,
  challengeCookieOptions,
  createChallenge,
  getWebAuthnConfig,
  parseTransports,
} from "@/lib/webauthn";

export const dynamic = "force-dynamic";

/**
 * Step-up with a passkey: step 1 returns an assertion challenge limited to the
 * signed-in user's own credentials (unlike sign-in, which is usernameless).
 */
export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        passkeys: { select: { credentialId: true, transports: true } },
      },
    });
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (user.passkeys.length === 0) {
      return NextResponse.json(
        { error: "This account has no passkeys yet. Use another method." },
        { status: 409 },
      );
    }

    const { rpID } = getWebAuthnConfig();
    const options = await generateAuthenticationOptions({
      rpID,
      allowCredentials: user.passkeys.map((passkey) => ({
        id: passkey.credentialId,
        transports: parseTransports(passkey.transports),
      })),
      userVerification: "preferred",
    });

    const row = await createChallenge("authentication", options.challenge, user.id);
    const response = NextResponse.json(options);
    response.cookies.set(CHALLENGE_COOKIE, row.id, challengeCookieOptions());
    return response;
  } catch (error) {
    console.error("Failed to generate step-up passkey options:", error);
    return NextResponse.json({ error: "Could not start passkey verification" }, { status: 500 });
  }
}
