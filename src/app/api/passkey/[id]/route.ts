import { NextResponse, type NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requireStepUp } from "@/lib/stepup";

export const dynamic = "force-dynamic";

/** Remove one of the signed-in user's passkeys. Requires a step-up proof. */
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
  const result = await prisma.passkey.deleteMany({
    where: { id, userId: session.user.id },
  });

  if (result.count === 0) {
    return NextResponse.json({ error: "Passkey not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
