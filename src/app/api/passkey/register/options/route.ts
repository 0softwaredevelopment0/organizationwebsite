import { NextResponse, type NextRequest } from "next/server";
import { generateRegistrationOptions } from "@simplewebauthn/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requireStepUp } from "@/lib/stepup";
import {
  CHALLENGE_COOKIE,
  MAX_PASSKEYS,
  challengeCookieOptions,
  createChallenge,
  getWebAuthnConfig,
  parseTransports,
} from "@/lib/webauthn";

export const dynamic = "force-dynamic";

/** Step 1 of adding a passkey to the signed-in account. */
export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const stepUpError = requireStepUp(request, session.user.id);
  if (stepUpError) return stepUpError;

  try {
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        name: true,
        username: true,
        email: true,
        passkeys: { select: { credentialId: true, transports: true } },
      },
    });
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (user.passkeys.length >= MAX_PASSKEYS) {
      return NextResponse.json(
        { error: `You can register at most ${MAX_PASSKEYS} passkeys. Remove one first.` },
        { status: 409 },
      );
    }

    const { rpID, rpName } = getWebAuthnConfig();
    const options = await generateRegistrationOptions({
      rpName,
      rpID,
      userID: new TextEncoder().encode(user.id),
      userName: user.email || user.username || user.id,
      userDisplayName: user.name || user.username || user.email || "Member",
      attestationType: "none",
      excludeCredentials: user.passkeys.map((passkey) => ({
        id: passkey.credentialId,
        transports: parseTransports(passkey.transports),
      })),
      authenticatorSelection: {
        residentKey: "preferred",
        userVerification: "preferred",
      },
    });

    const row = await createChallenge("registration", options.challenge, user.id);
    const response = NextResponse.json(options);
    response.cookies.set(CHALLENGE_COOKIE, row.id, challengeCookieOptions());
    return response;
  } catch (error) {
    console.error("Failed to generate passkey registration options:", error);
    return NextResponse.json({ error: "Could not start passkey registration" }, { status: 500 });
  }
}
