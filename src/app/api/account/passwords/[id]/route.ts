import { NextResponse, type NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requireStepUp } from "@/lib/stepup";

export const dynamic = "force-dynamic";

/**
 * Remove one of the signed-in user's sign-in passwords. Requires a step-up
 * proof — typically the password itself entered in the confirmation dialog.
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const stepUpError = requireStepUp(request, session.user.id);
  if (stepUpError) return stepUpError;

  const { id } = await params;
  const result = await prisma.signInPassword.deleteMany({
    where: { id, userId: session.user.id },
  });
  if (result.count === 0) {
    return NextResponse.json({ error: "Password not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
