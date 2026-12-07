import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import AccountClient from "./AccountClient";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    redirect("/auth/signin?callbackUrl=/account");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      username: true,
      email: true,
      image: true,
      role: true,
      createdAt: true,
      totp: { select: { enabled: true, enabledAt: true } },
      signInPasswords: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          label: true,
          useCount: true,
          createdAt: true,
          lastUsedAt: true,
        },
      },
      passkeys: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          name: true,
          deviceType: true,
          backedUp: true,
          createdAt: true,
          lastUsedAt: true,
        },
      },
    },
  });

  if (!user) {
    redirect("/auth/signin?callbackUrl=/account");
  }

  return (
    <AccountClient
      user={{
        id: user.id,
        name: user.name,
        username: user.username,
        email: user.email,
        image: user.image,
        role: user.role,
        createdAt: user.createdAt.toISOString(),
      }}
      totp={{
        enabled: user.totp?.enabled ?? false,
        enabledAt: user.totp?.enabledAt ? user.totp.enabledAt.toISOString() : null,
      }}
      passwords={user.signInPasswords.map((password) => ({
        id: password.id,
        label: password.label,
        useCount: password.useCount,
        createdAt: password.createdAt.toISOString(),
        lastUsedAt: password.lastUsedAt ? password.lastUsedAt.toISOString() : null,
      }))}
      passkeys={user.passkeys.map((passkey) => ({
        id: passkey.id,
        name: passkey.name,
        deviceType: passkey.deviceType,
        backedUp: passkey.backedUp,
        createdAt: passkey.createdAt.toISOString(),
        lastUsedAt: passkey.lastUsedAt ? passkey.lastUsedAt.toISOString() : null,
      }))}
    />
  );
}
