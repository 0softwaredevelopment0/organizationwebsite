import { NextResponse, type NextRequest } from "next/server";
import { generateAuthenticationOptions } from "@simplewebauthn/server";
import {
  CHALLENGE_COOKIE,
  challengeCookieOptions,
  createSignInChallenge,
  getWebAuthnConfig,
} from "@/lib/webauthn";

export const dynamic = "force-dynamic";

/**
 * Step 1 of passkey sign-in. Usernameless: the browser offers any discoverable
 * passkey registered for this site, and verification identifies the account
 * from the credential id.
 */
export async function POST(request: NextRequest) {
  try {
    const { rpID } = getWebAuthnConfig();
    const options = await generateAuthenticationOptions({
      rpID,
      userVerification: "preferred",
    });

    const row = await createSignInChallenge(options.challenge, request.headers.get("cookie"));
    const response = NextResponse.json(options);
    response.cookies.set(CHALLENGE_COOKIE, row.id, challengeCookieOptions());
    return response;
  } catch (error) {
    console.error("Failed to generate passkey sign-in options:", error);
    return NextResponse.json({ error: "Could not start passkey sign-in" }, { status: 500 });
  }
}
