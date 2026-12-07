import { NextResponse, type NextRequest } from "next/server";
import QRCode from "qrcode";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildTotpUri, generateTotpSecret } from "@/lib/totp";
import { requireStepUp } from "@/lib/stepup";

export const dynamic = "force-dynamic";

/**
 * Step 1 of enabling TOTP: create (or rotate) a pending secret and return the
 * provisioning URI plus a QR image. Nothing is enforced until the user proves
 * they can generate a code via /setup/confirm.
 */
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
      select: { id: true, email: true, username: true, totp: { select: { enabled: true } } },
    });
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (user.totp?.enabled) {
      return NextResponse.json({ error: "Two-factor authentication is already enabled" }, { status: 409 });
    }

    const secret = generateTotpSecret();
    await prisma.totpCredential.upsert({
      where: { userId: user.id },
      create: { userId: user.id, secret, enabled: false },
      update: { secret, enabled: false, enabledAt: null },
    });

    const accountName = user.email || user.username || user.id;
    const otpauthUrl = buildTotpUri(secret, accountName);
    const qrDataUrl = await QRCode.toDataURL(otpauthUrl, {
      margin: 1,
      width: 240,
      errorCorrectionLevel: "M",
    });

    return NextResponse.json({ secret, otpauthUrl, qrDataUrl });
  } catch (error) {
    console.error("Failed to start TOTP setup:", error);
    return NextResponse.json({ error: "Could not start two-factor setup" }, { status: 500 });
  }
}
