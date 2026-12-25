import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { finalizeStaleLoginEvents } from "@/lib/auth-events";
import {
  effectivePriority,
  effectiveSuffix,
  effectiveSuffixColor,
  resolvePermissions,
} from "@/lib/permissions";
import AccountClient from "./AccountClient";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    redirect("/auth/signin?callbackUrl=/account");
  }

  // Close out abandoned pending sign-in chains before showing the monitor.
  await finalizeStaleLoginEvents(session.user.id);

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      username: true,
      email: true,
      image: true,
      role: true,
      suffix: true,
      suffixColor: true,
      priority: true,
      permissions: true,
      permissionsCustomized: true,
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

  const loginEvents = await prisma.loginEvent
    .findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 50,
    })
    .catch(() => []);

  const currentSessionId = session.user.sessionId || null;
  const activeOthersCount = await prisma.loginEvent
    .count({
      where: {
        userId: user.id,
        sessionId: { not: null },
        success: true,
        logoutAt: null,
        ...(currentSessionId ? { NOT: { sessionId: currentSessionId } } : {}),
      },
    })
    .catch(() => 0);

  return (
    <AccountClient
      user={{
        id: user.id,
        name: user.name,
        username: user.username,
        email: user.email,
        image: user.image,
        role: user.role,
        suffix: effectiveSuffix(user),
        suffixColor: effectiveSuffixColor(user),
        priority: effectivePriority(user),
        permissions: resolvePermissions(user),
        createdAt: user.createdAt.toISOString(),
      }}
      currentSessionId={currentSessionId}
      activeOthersCount={activeOthersCount}
      loginEvents={loginEvents.map((event) => {
        let steps: Array<{ step: string; ok: boolean; at: string; detail?: string }> = [];
        try {
          const parsed = JSON.parse(event.steps);
          if (Array.isArray(parsed)) steps = parsed;
        } catch {
          steps = [];
        }
        return {
          id: event.id,
          success: event.success,
          step: event.step,
          failedStep: event.failedStep,
          steps,
          provider: event.provider,
          ip: event.ip,
          browser: event.browser,
          os: event.os,
          device: event.device,
          suspicious: event.suspicious,
          suspiciousReason: event.suspiciousReason,
          createdAt: event.createdAt.toISOString(),
          logoutAt: event.logoutAt ? event.logoutAt.toISOString() : null,
          logoutReason: event.logoutReason,
          sessionId: event.sessionId,
          isCurrent: Boolean(currentSessionId && event.sessionId === currentSessionId),
        };
      })}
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
