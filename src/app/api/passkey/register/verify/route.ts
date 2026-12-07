import { NextResponse, type NextRequest } from "next/server";
import { verifyRegistrationResponse } from "@simplewebauthn/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requireStepUp } from "@/lib/stepup";
import {
  CHALLENGE_COOKIE,
  MAX_PASSKEYS,
  challengeCookieOptions,
  consumeChallengeFromRequest,
  getWebAuthnConfig,
  serializeTransports,
} from "@/lib/webauthn";

export const dynamic = "force-dynamic";

/** Step 2 of adding a passkey: verify the authenticator response and store it. */
export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const stepUpError = requireStepUp(request, session.user.id);
  if (stepUpError) return stepUpError;

  const userId = session.user.id;
  const challenge = await consumeChallengeFromRequest(request, "registration", userId);
  if (!challenge) {
    return NextResponse.json(
      { error: "Registration challenge expired. Please try again." },
      { status: 400 },
    );
  }

  try {
    const body = await request.json();
    const response = body?.response;
    const name = typeof body?.name === "string" ? body.name.trim().slice(0, 60) : "";

    const { origin, rpID } = getWebAuthnConfig();
    const verification = await verifyRegistrationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: false,
    });

    if (!verification.verified || !verification.registrationInfo) {
      return NextResponse.json({ error: "Passkey verification failed" }, { status: 400 });
    }

    const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo;
    // Re-check the cap at the last moment (the options request could race with
    // another registration for the same account).
    const passkeyCount = await prisma.passkey.count({ where: { userId } });
    if (passkeyCount >= MAX_PASSKEYS) {
      return NextResponse.json(
        { error: `You can register at most ${MAX_PASSKEYS} passkeys. Remove one first.` },
        { status: 409 },
      );
    }
    const passkey = await prisma.passkey.create({
      data: {
        userId,
        credentialId: credential.id,
        publicKey: Buffer.from(credential.publicKey),
        counter: BigInt(credential.counter),
        transports: serializeTransports(credential.transports),
        deviceType: credentialDeviceType,
        backedUp: credentialBackedUp,
        name: name || null,
      },
      select: {
        id: true,
        name: true,
        deviceType: true,
        backedUp: true,
        createdAt: true,
        lastUsedAt: true,
      },
    });

    const result = NextResponse.json({ passkey });
    result.cookies.set(CHALLENGE_COOKIE, "", { ...challengeCookieOptions(), maxAge: 0 });
    return result;
  } catch (error) {
    console.error("Failed to verify passkey registration:", error);
    const duplicate =
      typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "P2002";
    return NextResponse.json(
      { error: duplicate ? "This passkey is already registered" : "Could not register the passkey" },
      { status: duplicate ? 409 : 400 },
    );
  }
}
