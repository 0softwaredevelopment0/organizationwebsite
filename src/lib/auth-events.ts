import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";

export type LoginStep = {
  step: string;
  ok: boolean;
  at: string;
  detail?: string;
};

export type RequestMeta = {
  ip: string | null;
  userAgent: string | null;
  browser: string | null;
  os: string | null;
  device: string | null;
};

const STEP_LABELS: Record<string, string> = {
  oauth: "OAuth provider",
  passkey: "Passkey",
  password: "Sign-in password",
  totp: "Authenticator code",
  refused: "Refused",
  session: "Session",
  complete: "Signed in",
};

export function stepLabel(step: string): string {
  return STEP_LABELS[step] || step;
}

export function parseUserAgent(ua: string | null | undefined): Pick<RequestMeta, "browser" | "os" | "device"> {
  const value = ua || "";
  if (!value) return { browser: "Unknown", os: "Unknown", device: "Unknown" };

  let browser = "Unknown";
  if (/Edg\//i.test(value)) browser = "Microsoft Edge";
  else if (/OPR\/|Opera/i.test(value)) browser = "Opera";
  else if (/Firefox\//i.test(value) && !/Seamonkey/i.test(value)) browser = "Firefox";
  else if (/Chrome\//i.test(value) && !/Chromium\//i.test(value)) browser = "Chrome";
  else if (/Chromium\//i.test(value)) browser = "Chromium";
  else if (/Safari\//i.test(value) && /Version\//i.test(value)) browser = "Safari";
  else if (/curl\//i.test(value)) browser = "curl";
  else if (/PostmanRuntime/i.test(value)) browser = "Postman";
  else if (/bot|crawler|spider/i.test(value)) browser = "Bot";

  let os = "Unknown";
  if (/Windows NT 10\.0/i.test(value)) os = "Windows 10/11";
  else if (/Windows NT 6\.3/i.test(value)) os = "Windows 8.1";
  else if (/Windows NT 6\.1/i.test(value)) os = "Windows 7";
  else if (/Windows/i.test(value)) os = "Windows";
  else if (/Android/i.test(value)) os = "Android";
  else if (/iPhone|iPad|iPod/i.test(value)) os = "iOS";
  else if (/Mac OS X/i.test(value)) os = "macOS";
  else if (/CrOS/i.test(value)) os = "ChromeOS";
  else if (/Linux/i.test(value)) os = "Linux";

  let device = "Desktop";
  if (/iPad|Tablet/i.test(value)) device = "Tablet";
  else if (/Mobi|iPhone|Android/i.test(value)) device = "Mobile";
  else if (/bot|crawler|spider|curl|Postman/i.test(value)) device = "Other";

  return { browser, os, device };
}

function firstHeader(headersList: Headers | Record<string, string | string[] | undefined>, name: string): string | null {
  if (typeof (headersList as Headers).get === "function") {
    return (headersList as Headers).get(name);
  }
  const raw = (headersList as Record<string, string | string[] | undefined>)[name.toLowerCase()];
  if (Array.isArray(raw)) return raw[0] ?? null;
  return raw ?? null;
}

export function metaFromHeaders(headersList: Headers | Record<string, string | string[] | undefined>): RequestMeta {
  const forwarded = firstHeader(headersList, "x-forwarded-for");
  const ip =
    (forwarded ? forwarded.split(",")[0]?.trim() : null) ||
    firstHeader(headersList, "x-real-ip") ||
    firstHeader(headersList, "cf-connecting-ip") ||
    null;
  const ua = firstHeader(headersList, "user-agent");
  return {
    ip: ip || null,
    userAgent: ua || null,
    ...parseUserAgent(ua),
  };
}

/** Read request metadata from the current Next.js server request context. */
export async function getRequestMeta(): Promise<RequestMeta> {
  try {
    const store = await headers();
    return metaFromHeaders(store as unknown as Headers);
  } catch {
    return { ip: null, userAgent: null, browser: null, os: null, device: null };
  }
}

function parseSteps(raw: string): LoginStep[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LoginStep[]) : [];
  } catch {
    return [];
  }
}

function nowIso() {
  return new Date().toISOString();
}

async function assessSuspicious(
  eventId: string | null,
  userId: string | null,
  meta: { ip?: string | null; userAgent?: string | null; browser?: string | null; os?: string | null; device?: string | null },
  success: boolean,
): Promise<string[]> {
  const reasons: string[] = [];
  if (!success) reasons.push("Failed login attempt");
  if (!userId) return reasons;

  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [previousSuccesses, recentFailures] = await Promise.all([
    prisma.loginEvent.findMany({
      where: {
        userId,
        success: true,
        ...(eventId ? { id: { not: eventId } } : {}),
      },
      select: { ip: true, userAgent: true, browser: true, os: true, device: true },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    prisma.loginEvent.findMany({
      where: {
        userId,
        success: false,
        createdAt: { gte: since24h },
        ...(eventId ? { id: { not: eventId } } : {}),
      },
      select: { ip: true },
    }),
  ]);

  if (success && previousSuccesses.length > 0) {
    const knownIps = new Set(previousSuccesses.map((item) => item.ip).filter(Boolean));
    const knownDevices = new Set(
      previousSuccesses.map((item) => `${item.browser}|${item.os}|${item.device}`),
    );
    if (meta.ip && knownIps.size > 0 && !knownIps.has(meta.ip)) {
      reasons.push("New IP address");
    }
    const deviceKey = `${meta.browser}|${meta.os}|${meta.device}`;
    if (knownDevices.size > 0 && !knownDevices.has(deviceKey)) {
      reasons.push("New device or browser");
    }
  }

  if (meta.ip) {
    const sameIpFailures = recentFailures.filter((item) => item.ip === meta.ip).length;
    if ((!success && sameIpFailures >= 2) || (success && sameIpFailures >= 3)) {
      reasons.push("Repeated failures from this IP");
    }
  }

  return reasons;
}

/** Maximum LoginEvent rows kept per account; older rows are deleted on insert. */
export const MAX_LOGIN_EVENTS_PER_USER = 50;

async function trimLoginEvents(userId: string | null | undefined): Promise<void> {
  if (!userId) return;
  try {
    const stale = await prisma.loginEvent.findMany({
      where: { userId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: MAX_LOGIN_EVENTS_PER_USER,
      select: { id: true },
    });
    if (stale.length === 0) return;
    await prisma.loginEvent.deleteMany({
      where: { id: { in: stale.map((item) => item.id) } },
    });
  } catch (error) {
    console.error("Failed to trim login events:", error);
  }
}

export async function createLoginEvent(params: {
  userId?: string | null;
  identifier?: string | null;
  provider: string;
  step: string;
  meta?: RequestMeta;
  pending?: boolean;
}): Promise<string | null> {
  try {
    const meta = params.meta || (await getRequestMeta());
    const steps: LoginStep[] = [{ step: params.step, ok: true, at: nowIso() }];
    const event = await prisma.loginEvent.create({
      data: {
        userId: params.userId || null,
        identifier: params.identifier || null,
        provider: params.provider,
        step: params.step,
        success: params.pending ? null : true,
        steps: JSON.stringify(steps),
        ip: meta.ip,
        userAgent: meta.userAgent,
        browser: meta.browser,
        os: meta.os,
        device: meta.device,
      },
      select: { id: true },
    });
    await trimLoginEvents(params.userId);
    return event.id;
  } catch (error) {
    console.error("Failed to create login event:", error);
    return null;
  }
}

/** Start an empty pending chain that will collect retryable failure steps. */
export async function createPendingLoginEvent(params: {
  userId?: string | null;
  identifier?: string | null;
  provider: string;
  meta?: RequestMeta;
}): Promise<string | null> {
  try {
    const meta = params.meta || (await getRequestMeta());
    const event = await prisma.loginEvent.create({
      data: {
        userId: params.userId || null,
        identifier: params.identifier || null,
        provider: params.provider,
        step: "started",
        success: null,
        steps: "[]",
        ip: meta.ip,
        userAgent: meta.userAgent,
        browser: meta.browser,
        os: meta.os,
        device: meta.device,
      },
      select: { id: true },
    });
    await trimLoginEvents(params.userId);
    return event.id;
  } catch (error) {
    console.error("Failed to create pending login event:", error);
    return null;
  }
}

/** Attach the resolved account to a chain that started before the user was known. */
export async function assignLoginEventUser(
  eventId: string | null | undefined,
  userId: string,
  identifier?: string | null,
): Promise<void> {
  if (!eventId) return;
  try {
    await prisma.loginEvent.update({
      where: { id: eventId },
      data: { userId, identifier: identifier || null },
    });
  } catch (error) {
    console.error("Failed to attach user to login event:", error);
  }
}

/** Record a single-shot failed attempt (unknown user or early failure). */
export async function recordFailedLogin(params: {
  userId?: string | null;
  identifier?: string | null;
  provider: string;
  failedStep: string;
  detail?: string;
  meta?: RequestMeta;
}): Promise<void> {
  try {
    const meta = params.meta || (await getRequestMeta());
    const event = await prisma.loginEvent.create({
      data: {
        userId: params.userId || null,
        identifier: params.identifier || null,
        provider: params.provider,
        step: params.failedStep,
        success: false,
        failedStep: params.failedStep,
        steps: JSON.stringify([{ step: params.failedStep, ok: false, at: nowIso(), detail: params.detail }]),
        ip: meta.ip,
        userAgent: meta.userAgent,
        browser: meta.browser,
        os: meta.os,
        device: meta.device,
      },
      select: { id: true },
    });
    const reasons = await assessSuspicious(event.id, params.userId || null, meta, false);
    if (reasons.length > 0) {
      await prisma.loginEvent.update({
        where: { id: event.id },
        data: { suspicious: true, suspiciousReason: reasons.join("; ") },
      });
    }
    await trimLoginEvents(params.userId);
  } catch (error) {
    console.error("Failed to record failed login:", error);
  }
}

/** Append a step to a pending login chain. Finalizes on failure/success when asked. */
export async function appendLoginStep(
  eventId: string | null | undefined,
  step: { step: string; ok: boolean; detail?: string },
  finalize?: { success: boolean; failedStep?: string | null },
): Promise<void> {
  if (!eventId) return;
  try {
    const event = await prisma.loginEvent.findUnique({
      where: { id: eventId },
      select: { steps: true, userId: true, ip: true, userAgent: true, browser: true, os: true, device: true },
    });
    if (!event) return;
    const steps = parseSteps(event.steps);
    steps.push({ step: step.step, ok: step.ok, at: nowIso(), detail: step.detail });
    if (!finalize) {
      await prisma.loginEvent.update({
        where: { id: eventId },
        data: { steps: JSON.stringify(steps), step: step.step },
      });
      return;
    }
    const reasons = await assessSuspicious(
      eventId,
      event.userId,
      { ip: event.ip, userAgent: event.userAgent, browser: event.browser, os: event.os, device: event.device },
      finalize.success,
    );
    await prisma.loginEvent.update({
      where: { id: eventId },
      data: {
        steps: JSON.stringify(steps),
        step: finalize.success ? "complete" : step.step,
        success: finalize.success,
        failedStep: finalize.success ? null : finalize.failedStep || step.step,
        suspicious: reasons.length > 0,
        suspiciousReason: reasons.length > 0 ? reasons.join("; ") : null,
      },
    });
  } catch (error) {
    console.error("Failed to append login step:", error);
  }
}

/** Mark a pending chain as successfully completed. */
export async function completeLoginEvent(eventId: string | null | undefined, finalStep: string = "session", detail?: string): Promise<void> {
  if (!eventId) return;
  try {
    const event = await prisma.loginEvent.findUnique({
      where: { id: eventId },
      select: { steps: true, userId: true, ip: true, userAgent: true, browser: true, os: true, device: true, success: true },
    });
    if (!event) return;
    const steps = parseSteps(event.steps);
    if (steps.length === 0 || steps[steps.length - 1].step !== finalStep || !steps[steps.length - 1].ok) {
      steps.push({ step: finalStep, ok: true, at: nowIso(), detail });
    }
    const reasons = await assessSuspicious(
      eventId,
      event.userId,
      { ip: event.ip, userAgent: event.userAgent, browser: event.browser, os: event.os, device: event.device },
      true,
    );
    await prisma.loginEvent.update({
      where: { id: eventId },
      data: {
        steps: JSON.stringify(steps),
        step: "complete",
        success: true,
        failedStep: null,
        suspicious: reasons.length > 0,
        suspiciousReason: reasons.length > 0 ? reasons.join("; ") : null,
      },
    });
  } catch (error) {
    console.error("Failed to complete login event:", error);
  }
}

/** Mark a pending chain as failed at the given step. */
export async function failLoginEvent(eventId: string | null | undefined, failedStep: string, detail?: string): Promise<void> {
  await appendLoginStep(eventId, { step: failedStep, ok: false, detail }, { success: false, failedStep });
}

/**
 * End a pending chain with a main "Refused" step and a human-readable reason.
 * The original failing step stays in the chain, so repeated mistakes still
 * show as stacked step badges before the refusal.
 */
export async function refuseLoginEvent(
  eventId: string | null | undefined,
  reason?: string | null,
): Promise<void> {
  const normalized = reason && reason.trim() ? reason.trim() : "Unknown";
  await appendLoginStep(
    eventId,
    { step: "refused", ok: false, detail: normalized },
    { success: false, failedStep: "refused" },
  );
}

export async function attachSessionToLoginEvent(eventId: string | null | undefined, sessionId: string): Promise<void> {
  if (!eventId) return;
  try {
    await prisma.loginEvent.update({
      where: { id: eventId },
      data: { sessionId },
    });
  } catch (error) {
    console.error("Failed to attach session to login event:", error);
  }
}

/** Find the most recent pending chain for a user (fallback linking). */
export async function findLatestPendingLoginEvent(userId: string, provider?: string): Promise<string | null> {
  try {
    const since = new Date(Date.now() - 10 * 60 * 1000);
    const row = await prisma.loginEvent.findFirst({
      where: {
        userId,
        success: null,
        createdAt: { gte: since },
        ...(provider ? { provider } : {}),
      },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    });
    return row?.id ?? null;
  } catch {
    return null;
  }
}

/** Pending chains older than 15 minutes are treated as abandoned failures. */
export async function finalizeStaleLoginEvents(userId: string): Promise<void> {
  const cutoff = new Date(Date.now() - 15 * 60 * 1000);
  const stale = await prisma.loginEvent
    .findMany({
      where: { userId, success: null, createdAt: { lt: cutoff } },
      select: { id: true },
    })
    .catch(() => []);
  for (const event of stale) {
    await refuseLoginEvent(event.id, "Login was timed out");
  }
}

export async function logLogout(sessionId: string | null | undefined, reason: string = "signout"): Promise<void> {
  if (!sessionId) return;
  try {
    await prisma.loginEvent.updateMany({
      where: { sessionId, logoutAt: null },
      data: { logoutAt: new Date(), logoutReason: reason },
    });
  } catch (error) {
    console.error("Failed to log logout:", error);
  }
}
