import { NextResponse, type NextRequest } from "next/server";
import { verifyAuthenticationResponse } from "@simplewebauthn/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { consumeChallengeFromRequest, getWebAuthnConfig, parseTransports } from "@/lib/webauthn";
import { STEP_UP_TTL_MS, setStepUpCookie } from "@/lib/stepup";

export const dynamic = "force-dynamic";

/**
 * Step-up with a passkey: step 2 verifies the assertion against a credential
 * that belongs to the signed-in user, then issues the 15-minute elevation.
 */
export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;
  const challenge = await consumeChallengeFromRequest(request, "authentication", userId);
  if (!challenge) {
    return NextResponse.json(
      { error: "Verification challenge expired. Please try again." },
      { status: 400 },
    );
  }

  try {
    const body = await request.json().catch(() => ({}));
    const response = body?.response;
    if (!response?.id) {
      return NextResponse.json({ error: "Missing passkey response" }, { status: 400 });
    }

    const passkey = await prisma.passkey.findFirst({
      where: { credentialId: response.id, userId },
    });
    if (!passkey) {
      return NextResponse.json({ error: "Passkey not found for this account" }, { status: 404 });
    }

    const { origin, rpID } = getWebAuthnConfig();
    const verification = await verifyAuthenticationResponse({
      response,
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
      return NextResponse.json({ error: "Passkey verification failed" }, { status: 400 });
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

    const expiresAt = Date.now() + STEP_UP_TTL_MS;
    const result = NextResponse.json({
      elevated: true,
      expiresAt: new Date(expiresAt).toISOString(),
    });
    setStepUpCookie(result, request, userId, expiresAt);
    return result;
  } catch (error) {
    console.error("Failed to verify step-up passkey:", error);
    return NextResponse.json({ error: "Could not verify the passkey" }, { status: 400 });
  }
}
