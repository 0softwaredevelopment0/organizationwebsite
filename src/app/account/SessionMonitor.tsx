"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Icon from "@/components/Icon";
import ConfirmModal from "@/components/ConfirmModal";

export type LoginStepData = {
  step: string;
  ok: boolean;
  at: string;
  detail?: string;
};

export type LoginEventData = {
  id: string;
  success: boolean | null;
  step: string;
  failedStep: string | null;
  steps: LoginStepData[];
  provider: string | null;
  ip: string | null;
  browser: string | null;
  os: string | null;
  device: string | null;
  suspicious: boolean;
  suspiciousReason: string | null;
  createdAt: string;
  logoutAt: string | null;
  logoutReason: string | null;
  sessionId: string | null;
  isCurrent: boolean;
};

type RevokeTarget =
  | { kind: "one"; sessionId: string; device: string | null; browser: string | null; createdAt: string }
  | { kind: "others"; count: number };

const STEP_LABELS: Record<string, string> = {
  oauth: "OAuth",
  passkey: "Passkey",
  password: "Password",
  totp: "2FA code",
  refused: "Refused",
  session: "Session",
  complete: "Complete",
};

function stepName(step: string) {
  return STEP_LABELS[step] || step;
}

const REFUSAL_PATTERNS: Array<[RegExp, string]> = [
  [/too many.*password/i, "Too many incorrect password attempts"],
  [/too many.*(code|totp)/i, "Too many incorrect code attempts"],
  [/too many.*passkey/i, "Too many incorrect passkey attempts"],
  [/password step was not completed/i, "Password step was not completed"],
  [/authenticator is not enabled/i, "Authenticator is not enabled"],
  [/missing or invalid password proof/i, "Missing or invalid password proof"],
  [/session not allowed/i, "Session not allowed for this account state"],
  [/expired|timed out|timeout|not completed/i, "Login was timed out"],
  [/too many/i, "Too many attempts"],
];

/** Normalize a refusal reason; unknown/empty reasons display as "Unknown". */
function refusalReason(detail: string | undefined): string {
  const value = (detail || "").trim();
  if (!value) return "Unknown";
  for (const [pattern, reason] of REFUSAL_PATTERNS) {
    if (pattern.test(value)) return reason;
  }
  return "Unknown";
}

const RETRYABLE_DETAILS = new Set([
  "Incorrect password",
  "Invalid code",
  "Incorrect code",
  "Incorrect passkey",
]);

type ChainBadge = {
  key: string;
  label: string;
  detail?: string;
  ok: boolean;
  at: string;
  count: number;
};

/**
 * Convert stored steps into display badges. Legacy refusal steps (stored on
 * the failing step itself) become a main "Refused" badge, and consecutive
 * identical labels collapse into "(xN)" instead of repeating.
 */
function buildChain(steps: LoginStepData[], eventSuccess: boolean | null): ChainBadge[] {
  const badges: ChainBadge[] = [];
  steps.forEach((step, index) => {
    const detail = step.detail?.trim();
    const finalFailedStep = eventSuccess === false && index === steps.length - 1 && !step.ok;
    const legacyRefusal =
      finalFailedStep && (!detail || !RETRYABLE_DETAILS.has(detail));
    const refused = step.step === "refused" || legacyRefusal;
    const label = refused ? "Refused" : stepName(step.step);
    const shownDetail = step.ok
      ? undefined
      : refused
        ? refusalReason(detail)
        : detail === "Invalid code"
          ? "Incorrect code"
          : detail || undefined;
    const key = `${label}|${shownDetail || ""}|${step.ok ? "ok" : "fail"}`;
    const last = badges[badges.length - 1];
    if (last && last.key === key) {
      last.count += 1;
    } else {
      badges.push({
        key,
        label,
        detail: shownDetail,
        ok: step.ok,
        at: step.at,
        count: 1,
      });
    }
  });
  return badges;
}

function isInactiveEvent(event: LoginEventData) {
  if (event.success === false) return true;
  return event.success === true && Boolean(event.logoutAt) && !event.isCurrent;
}

function formatDateTime(value: string | null) {
  if (!value) return "—";
  try {
    return new Date(value).toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "medium",
    });
  } catch {
    return value;
  }
}

function timeOfDay(value: string) {
  try {
    return new Date(value).toLocaleTimeString(undefined, { timeStyle: "medium" });
  } catch {
    return value;
  }
}

export default function SessionMonitor({
  events,
  currentSessionId,
  activeOthersCount = 0,
  onSignOut,
}: {
  events: LoginEventData[];
  currentSessionId?: string;
  activeOthersCount?: number;
  onSignOut?: () => void;
}) {
  const router = useRouter();
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [filter, setFilter] = useState<"all" | "suspicious" | "failed" | "success">("all");
  const [revokeTarget, setRevokeTarget] = useState<RevokeTarget | null>(null);
  const [revokeBusy, setRevokeBusy] = useState(false);
  const [revokeError, setRevokeError] = useState<string | null>(null);
  const [revokeNotice, setRevokeNotice] = useState<string | null>(null);
  const [clearBusy, setClearBusy] = useState(false);
  const [localEvents, setLocalEvents] = useState(events);

  useEffect(() => {
    setLocalEvents(events);
  }, [events]);

  const activeOthers = useMemo(
    () =>
      localEvents.filter(
        (event) => event.success === true && !event.logoutAt && !event.isCurrent && event.sessionId,
      ),
    [localEvents],
  );
  const otherSessionCount = Math.max(activeOthersCount, activeOthers.length);

  const runRevoke = async () => {
    if (!revokeTarget || revokeBusy) return;
    const target = revokeTarget;
    setRevokeBusy(true);
    setRevokeError(null);
    setRevokeNotice(null);
    try {
      const response = await fetch("/api/account/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          target.kind === "one"
            ? { scope: "one", sessionId: target.sessionId }
            : { scope: "others" },
        ),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setRevokeError(
          typeof data?.error === "string" ? data.error : "Could not revoke the session.",
        );
        setRevokeBusy(false);
        setRevokeTarget(null);
        return;
      }
      const count = typeof data?.revoked === "number" ? data.revoked : 1;
      const endedAt = new Date().toISOString();
      if (target.kind === "one") {
        if (!data?.alreadyEnded) {
          setLocalEvents((prev) =>
            prev.map((event) =>
              event.sessionId === target.sessionId && !event.logoutAt
                ? { ...event, logoutAt: endedAt, logoutReason: "revoked" }
                : event,
            ),
          );
        }
      } else if (count > 0) {
        setLocalEvents((prev) =>
          prev.map((event) =>
            event.success === true && !event.logoutAt && !event.isCurrent && event.sessionId
              ? { ...event, logoutAt: endedAt, logoutReason: "revoked" }
              : event,
          ),
        );
      }
      setRevokeNotice(
        target.kind === "one"
          ? data?.alreadyEnded
            ? "This session has already ended — there is no active session left to revoke."
            : "Session revoked."
          : count === 0
            ? "No other active sessions to revoke."
            : `${count} other ${count === 1 ? "session" : "sessions"} revoked.`,
      );
      setRevokeBusy(false);
      setRevokeTarget(null);
      router.refresh();
    } catch {
      setRevokeError("Could not revoke the session. Please try again.");
      setRevokeBusy(false);
      setRevokeTarget(null);
    }
  };

  const clearEvent = async (eventId?: string, mode: "failed" | "ended" = "failed") => {
    if (clearBusy) return;
    setClearBusy(true);
    setRevokeError(null);
    setRevokeNotice(null);
    try {
      const response = await fetch("/api/account/sessions", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          eventId
            ? { scope: mode === "ended" ? "ended" : "failed", eventId }
            : { scope: "inactive-all" },
        ),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setRevokeError(
          typeof data?.error === "string" ? data.error : "Could not clear the login entry.",
        );
        setClearBusy(false);
        return;
      }
      const count = typeof data?.cleared === "number" ? data.cleared : eventId ? 1 : 0;
      if (eventId) {
        setLocalEvents((prev) => prev.filter((event) => event.id !== eventId));
        setRevokeNotice(
          mode === "ended" ? "Ended session cleared from history." : "Failed login cleared.",
        );
      } else {
        setLocalEvents((prev) => prev.filter((event) => !isInactiveEvent(event)));
        setRevokeNotice(
          count === 0
            ? "No failed logins or ended sessions to clear."
            : `${count} inactive ${count === 1 ? "entry" : "entries"} cleared.`,
        );
      }
      setClearBusy(false);
      router.refresh();
    } catch {
      setRevokeError("Could not clear the login entry. Please try again.");
      setClearBusy(false);
    }
  };

  const stats = useMemo(() => {
    const successful = localEvents.filter((event) => event.success === true).length;
    const failed = localEvents.filter((event) => event.success === false).length;
    const suspicious = localEvents.filter((event) => event.suspicious).length;
    const inactive = localEvents.filter(isInactiveEvent).length;
    return { total: localEvents.length, successful, failed, suspicious, inactive };
  }, [localEvents]);

  const visible = useMemo(() => {
    if (filter === "suspicious") return localEvents.filter((event) => event.suspicious);
    if (filter === "failed") return localEvents.filter((event) => event.success === false);
    if (filter === "success") return localEvents.filter((event) => event.success === true);
    return localEvents;
  }, [localEvents, filter]);

  const toggleIp = (id: string) =>
    setRevealed((prev) => ({ ...prev, [id]: !prev[id] }));

  const filters: { key: typeof filter; label: string; count: number }[] = [
    { key: "all", label: "All", count: stats.total },
    { key: "suspicious", label: "Suspicious", count: stats.suspicious },
    { key: "failed", label: "Failed", count: stats.failed },
    { key: "success", label: "Successful", count: stats.successful },
  ];

  return (
    <div
      className="p-8 sm:p-10 rounded-[4px] border mt-6"
      style={{ background: "var(--bg-card)", borderColor: "var(--border-color)" }}
    >
      <div className="flex items-start justify-between gap-4 flex-wrap mb-5">
        <div>
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Icon name="shield-halved" style={{ color: "var(--accent-cyan)" }} />
            Session activity
          </h2>
          <p className="text-sm mt-1" style={{ color: "var(--text-muted)" }}>
            Every sign-in attempt on your account, the full login chain, device details and when
            each session ended. Suspicious attempts are flagged automatically. IP addresses stay
            hidden until you reveal them.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span
            className="text-xs font-semibold px-3 py-1 rounded-full"
            style={{
              background: "var(--code-bg)",
              color: "var(--text-muted)",
              border: "1px solid var(--border-color)",
            }}
          >
            Last {localEvents.length} events
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={stats.inactive === 0 || clearBusy}
            title={
              stats.inactive === 0
                ? "No failed logins or ended sessions to clear"
                : "Delete every failed login attempt and ended session from this list"
            }
            onClick={() => void clearEvent()}
          >
            <Icon name="trash" />
            Clear all inactive ({stats.inactive})
          </button>
          <button
            type="button"
            className="btn btn-danger btn-sm"
            disabled={otherSessionCount === 0}
            title={
              otherSessionCount === 0
                ? "No other active sessions — use Sign out to end your current session"
                : "Revoke every active session except this one"
            }
            onClick={() => {
              if (otherSessionCount === 0) return;
              setRevokeError(null);
              setRevokeNotice(null);
              setRevokeTarget({ kind: "others", count: otherSessionCount });
            }}
          >
            <Icon name="ban" />
            Revoke all other sessions ({otherSessionCount})
          </button>
        </div>
      </div>

      {revokeError && (
        <div
          className="text-xs p-3 rounded-[3px] mb-4"
          style={{
            background: "var(--danger-soft)",
            color: "var(--danger)",
            border: "1px solid var(--danger)",
          }}
        >
          <Icon name="alert-circle" className="mr-2" />
          {revokeError}
        </div>
      )}

      {revokeNotice && (
        <div
          className="text-xs p-3 rounded-[3px] mb-4"
          style={{
            background: "var(--success-soft)",
            color: "var(--success)",
            border: "1px solid var(--success)",
          }}
        >
          <Icon name="check-circle" className="mr-2" />
          {revokeNotice}
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        {[
          { label: "Total", value: stats.total, color: "var(--text)" },
          { label: "Successful", value: stats.successful, color: "var(--success)" },
          { label: "Failed", value: stats.failed, color: "var(--danger)" },
          { label: "Suspicious", value: stats.suspicious, color: "var(--warning)" },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-[3px] border px-4 py-3"
            style={{ background: "var(--code-bg)", borderColor: "var(--border-color)" }}
          >
            <p className="eyebrow mb-1" style={{ fontSize: 10 }}>
              {item.label}
            </p>
            <p className="text-xl font-bold" style={{ color: item.color }}>
              {item.value}
            </p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 mb-5">
        {filters.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setFilter(item.key)}
            className="text-xs font-semibold px-3 py-1.5 rounded-[3px] border transition-colors cursor-pointer"
            style={{
              background: filter === item.key ? "var(--accent)" : "transparent",
              borderColor: filter === item.key ? "var(--accent)" : "var(--border-color)",
              color: filter === item.key ? "var(--accent-contrast)" : "var(--text-secondary)",
            }}
          >
            {item.label} ({item.count})
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div
          className="text-sm p-4 rounded-[3px]"
          style={{ background: "var(--code-bg)", color: "var(--text-secondary)" }}
        >
          <Icon name="circle-info" className="mr-2" style={{ color: "var(--accent-cyan)" }} />
          {localEvents.length === 0
            ? "No sign-in activity recorded yet."
            : "No sessions match this filter."}
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {visible.map((event) => {
            const isSuccess = event.success === true;
            const isFailed = event.success === false;
            const isPending = event.success === null;
            const statusColor = isSuccess
              ? "var(--success)"
              : isFailed
                ? "var(--danger)"
                : "var(--warning)";
            const statusBg = isSuccess
              ? "var(--success-soft)"
              : isFailed
                ? "var(--danger-soft)"
                : "var(--warning-soft)";
            const statusLabel = isSuccess ? "Successful" : isFailed ? "Failed" : "Pending";
            const ipRevealed = Boolean(revealed[event.id]);
            return (
              <li
                key={event.id}
                className="rounded-[4px] border p-4"
                style={{
                  background: event.isCurrent ? "var(--accent-soft)" : "var(--code-bg)",
                  borderColor: event.suspicious
                    ? "var(--warning)"
                    : event.isCurrent
                      ? "var(--accent)"
                      : "var(--border-color)",
                }}
              >
                <div className="flex items-start justify-between gap-3 flex-wrap mb-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full"
                      style={{ background: statusBg, color: statusColor, border: `1px solid ${statusColor}` }}
                    >
                      <Icon name={isSuccess ? "check-circle" : isFailed ? "x-circle" : "hourglass"} />
                      {statusLabel}
                    </span>
                    {event.isCurrent && (
                      <span
                        className="text-[11px] font-semibold px-2.5 py-1 rounded-full"
                        style={{
                          background: "var(--accent)",
                          color: "var(--accent-contrast)",
                        }}
                      >
                        This session
                      </span>
                    )}
                    {event.suspicious && (
                      <span
                        className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full"
                        style={{
                          background: "var(--warning-soft)",
                          color: "var(--warning)",
                          border: "1px solid var(--warning)",
                        }}
                        title={event.suspiciousReason || "Suspicious activity"}
                      >
                        <Icon name="alert-triangle" />
                        Suspicious
                        {event.suspiciousReason ? ` · ${event.suspiciousReason}` : ""}
                      </span>
                    )}
                    {event.provider && (
                      <span
                        className="text-[11px] font-semibold px-2.5 py-1 rounded-full"
                        style={{
                          border: "1px solid var(--border-color)",
                          color: "var(--text-muted)",
                        }}
                      >
                        {event.provider}
                      </span>
                    )}
                    {isFailed && (
                      <span
                        className="text-[11px] font-semibold px-2.5 py-1 rounded-full"
                        style={{
                          border: "1px solid var(--border-color)",
                          color: "var(--text-muted)",
                        }}
                      >
                        Login attempt only — no session created
                      </span>
                    )}
                    {isSuccess && event.logoutAt && (
                      <span
                        className="text-[11px] font-semibold px-2.5 py-1 rounded-full"
                        style={{
                          border: "1px solid var(--border-color)",
                          color: "var(--text-muted)",
                        }}
                      >
                        Ended
                      </span>
                    )}
                  </div>
                  <div className="ml-auto flex items-center justify-end gap-2 flex-wrap">
                    <span className="text-xs mono" style={{ color: "var(--text-muted)" }}>
                      {formatDateTime(event.createdAt)}
                    </span>
                    {isFailed && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={clearBusy}
                        title="Delete this failed login from the list"
                        onClick={() => void clearEvent(event.id, "failed")}
                      >
                        <Icon name="trash" />
                        Clear
                      </button>
                    )}
                    {isSuccess && !event.isCurrent && event.logoutAt && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={clearBusy}
                        title="Delete this ended session from the history"
                        onClick={() => void clearEvent(event.id, "ended")}
                      >
                        <Icon name="trash" />
                        Clear
                      </button>
                    )}
                    {isSuccess && !event.logoutAt && event.isCurrent && onSignOut && (
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        title="This is your current session — use Sign out to end it"
                        onClick={onSignOut}
                      >
                        <Icon name="right-from-bracket" />
                        Sign out
                      </button>
                    )}
                    {isSuccess && !event.logoutAt && !event.isCurrent && event.sessionId && (
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        title="End this session now"
                        onClick={() => {
                          setRevokeError(null);
                          setRevokeNotice(null);
                          setRevokeTarget({
                            kind: "one",
                            sessionId: event.sessionId as string,
                            device: event.device,
                            browser: event.browser,
                            createdAt: event.createdAt,
                          });
                        }}
                      >
                        <Icon name="ban" />
                        Revoke
                      </button>
                    )}
                  </div>
                </div>

                {/* Login chain */}
                <div className="flex items-center gap-1.5 flex-wrap mb-3" aria-label="Login chain">
                  {event.steps.length === 0 ? (
                    <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                      No steps recorded
                    </span>
                  ) : (
                    buildChain(event.steps, event.success).map((step, index) => (
                      <span key={`${step.key}-${step.at}-${index}`} className="inline-flex items-center gap-1.5">
                        {index > 0 && (
                          <Icon
                            name="arrow-right"
                            className="text-[11px]"
                            style={{ color: "var(--text-muted)" }}
                          />
                        )}
                        <span
                          className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-[3px] border"
                          style={{
                            background: step.ok ? "var(--success-soft)" : "var(--danger-soft)",
                            color: step.ok ? "var(--success)" : "var(--danger)",
                            borderColor: step.ok ? "var(--success)" : "var(--danger)",
                          }}
                          title={`${timeOfDay(step.at)}${
                            step.detail ? ` — ${step.detail}` : ""
                          }${step.count > 1 ? ` (${step.count} attempts)` : ""}`}
                        >
                          <Icon name={step.ok ? "check" : "x"} className="text-[11px]" />
                          {step.label}
                          {!step.ok && step.detail ? ` · ${step.detail}` : ""}
                          {step.count > 1 ? ` (x${step.count})` : ""}
                        </span>
                      </span>
                    ))
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon name="globe" style={{ color: "var(--text-muted)" }} className="shrink-0" />
                    <span style={{ color: "var(--text-muted)" }}>IP</span>
                    <span className="mono truncate" style={{ color: "var(--text)" }}>
                      {event.ip ? (ipRevealed ? event.ip : "•••.•••.•••.•••") : "—"}
                    </span>
                    {event.ip && (
                      <button
                        type="button"
                        onClick={() => toggleIp(event.id)}
                        aria-label={ipRevealed ? "Hide IP address" : "Show IP address"}
                        title={ipRevealed ? "Hide IP address" : "Show IP address"}
                        className="ml-auto w-7 h-7 rounded-[3px] border inline-flex items-center justify-center shrink-0 cursor-pointer"
                        style={{
                          borderColor: "var(--border-color)",
                          color: "var(--text-secondary)",
                          background: "transparent",
                        }}
                      >
                        <Icon name={ipRevealed ? "eye-slash" : "eye"} />
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon name="smartphone" style={{ color: "var(--text-muted)" }} className="shrink-0" />
                    <span style={{ color: "var(--text-muted)" }}>Device</span>
                    <span className="truncate" style={{ color: "var(--text)" }}>
                      {event.device || "Unknown"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon name="globe" style={{ color: "var(--text-muted)" }} className="shrink-0" />
                    <span style={{ color: "var(--text-muted)" }}>Browser</span>
                    <span className="truncate" style={{ color: "var(--text)" }}>
                      {event.browser || "Unknown"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon name="terminal" style={{ color: "var(--text-muted)" }} className="shrink-0" />
                    <span style={{ color: "var(--text-muted)" }}>OS</span>
                    <span className="truncate" style={{ color: "var(--text)" }}>
                      {event.os || "Unknown"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon name="login" style={{ color: "var(--text-muted)" }} className="shrink-0" />
                    <span style={{ color: "var(--text-muted)" }}>Login</span>
                    <span className="truncate" style={{ color: "var(--text)" }}>
                      {formatDateTime(event.createdAt)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon name="logout" style={{ color: "var(--text-muted)" }} className="shrink-0" />
                    <span style={{ color: "var(--text-muted)" }}>Logout</span>
                    <span className="truncate" style={{ color: "var(--text)" }}>
                      {event.logoutAt
                        ? `${formatDateTime(event.logoutAt)}${
                            event.logoutReason === "signout"
                              ? " (sign out)"
                              : event.logoutReason === "revoked"
                                ? " (revoked)"
                                : ""
                          }`
                        : isSuccess
                          ? event.isCurrent
                            ? "Active now — use Sign out above to end it"
                            : "Active"
                          : "—"}
                    </span>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {currentSessionId ? (
        <p className="mt-4 text-[11px] mono" style={{ color: "var(--text-muted)" }}>
          Session ID: {currentSessionId.slice(0, 8)}… · IP addresses are only visible to you
        </p>
      ) : null}

      {revokeTarget && (
        <ConfirmModal
          title={
            revokeTarget.kind === "one" ? "Revoke this session?" : "Revoke all other sessions?"
          }
          message={
            revokeTarget.kind === "one"
              ? `The session on ${revokeTarget.device || "Unknown device"} · ${
                  revokeTarget.browser || "Unknown browser"
                } (signed in ${formatDateTime(revokeTarget.createdAt)}) will be ended immediately.`
              : "Every active session except the one you are using now will be ended immediately."
          }
          details={
            revokeTarget.kind === "one"
              ? [
                  "That device will be signed out right away",
                  "It will need to sign in again to access the site",
                  "Your current session stays active",
                ]
              : [
                  `${revokeTarget.count} other active ${
                    revokeTarget.count === 1 ? "session" : "sessions"
                  } will be signed out right away`,
                  "Your current session stays active",
                  "To end your current session, use Sign out",
                ]
          }
          confirmLabel={
            revokeTarget.kind === "one"
              ? "Revoke session"
              : `Revoke ${revokeTarget.count} other ${revokeTarget.count === 1 ? "session" : "sessions"}`
          }
          confirmIcon="ban"
          busy={revokeBusy}
          onConfirm={runRevoke}
          onCancel={() => {
            if (!revokeBusy) setRevokeTarget(null);
          }}
        />
      )}
    </div>
  );
}
