"use client";

import { useEffect, useState, useRef } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import DiscordWidget from "@/components/DiscordWidget";
import Icon from "@/components/Icon";

interface ChatMsg {
  id: string;
  content: string;
  author: { name: string; avatar: string | null };
  timestamp: string;
}

interface ServerPreview {
  name: string;
  icon: string | null;
  memberCount: number;
  onlineCount: number;
  online: boolean;
  configured: boolean;
  description: string | null;
  webhook?: {
    configured: boolean;
    valid: boolean;
    name: string | null;
  };
}

export default function ChatPage() {
  const { data: session } = useSession();
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [input, setInput] = useState("");
  const [sendStatus, setSendStatus] = useState<"idle" | "sent" | "error">("idle");
  const [preview, setPreview] = useState<ServerPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(true);
  const [showPurgeModal, setShowPurgeModal] = useState(false);
  const [purgeConfirmed, setPurgeConfirmed] = useState(false);
  const [purging, setPurging] = useState(false);
  const [cooldownLeftMs, setCooldownLeftMs] = useState(0);
  const [queueDepth, setQueueDepth] = useState(0);
  const [lockedDown, setLockedDown] = useState(false);
  const cooldownUntilRef = useRef(0);
  const messagesScrollRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const DISCORD_INVITE = "https://discord.com/invite/ASfVV3gCcM";
  const isAdmin = session?.user?.role === "admin" || session?.user?.role === "owner";

  // Fixed 1s cooldown after each send, displayed with 0.1s precision.
  useEffect(() => {
    if (cooldownLeftMs <= 0) return;
    const interval = setInterval(() => {
      const left = Math.max(0, cooldownUntilRef.current - Date.now());
      setCooldownLeftMs(left);
    }, 100);
    return () => clearInterval(interval);
  }, [cooldownLeftMs > 0]);

  // Poll the global send queue and the admin lockdown flag.
  useEffect(() => {
    if (!session) return;
    let cancelled = false;

    const poll = async () => {
      try {
        const res = await fetch("/api/discord/send");
        if (res.ok) {
          const data = await res.json();
          if (!cancelled) {
            setQueueDepth(data.queueDepth ?? 0);
            setLockedDown(Boolean(data.lockedDown));
          }
        }
      } catch {}
    };

    poll();
    const interval = setInterval(poll, 1000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [session]);

  useEffect(() => {
    fetchMessages();
    fetchPreview();
  }, []);

  // Keep the message list pinned to the newest message unless the user has
  // scrolled up to read older ones.
  useEffect(() => {
    const el = messagesScrollRef.current;
    if (el && stickToBottomRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length, loading]);

  const handleMessagesScroll = () => {
    const el = messagesScrollRef.current;
    if (!el) return;
    stickToBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  const fetchMessages = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/chat/messages");
      if (!res.ok) throw new Error("Failed to load");
      const data = await res.json();
      setMessages(Array.isArray(data.messages) ? data.messages : []);
      setTotalCount(data.totalCount ?? 0);
    } catch {
      setError("Failed to load messages");
    } finally {
      setLoading(false);
    }
  };

  const fetchPreview = async () => {
    setPreviewLoading(true);
    try {
      const res = await fetch("/api/discord/preview");
      if (res.ok) {
        const data = await res.json();
        setPreview(data);
      }
    } catch {} finally {
      setPreviewLoading(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || sending || cooldownLeftMs > 0 || lockedDown) return;

    setSending(true);
    setSendStatus("idle");
    try {
      const res = await fetch("/api/discord/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: text }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (res.status === 403 && data.lockedDown) {
          setLockedDown(true);
        }
        if (res.status === 429) {
          const retryMs = typeof data.retryAfterMs === "number" ? data.retryAfterMs : 1000;
          cooldownUntilRef.current = Date.now() + retryMs;
          setCooldownLeftMs(retryMs);
        }
        throw new Error(data.error || "Failed");
      }

      if (data.message) {
        stickToBottomRef.current = true;
        setMessages((prev) => [...prev, data.message]);
      }
      if (data.totalCount !== undefined) setTotalCount(data.totalCount);
      if (data.queueDepth !== undefined) setQueueDepth(data.queueDepth);

      const cooldownMs = typeof data.cooldownMs === "number" ? data.cooldownMs : 1000;
      cooldownUntilRef.current = Date.now() + cooldownMs;
      setCooldownLeftMs(cooldownMs);
      setSendStatus("sent");
      setInput("");
      setTimeout(() => setSendStatus("idle"), 3000);
    } catch {
      setSendStatus("error");
      setTimeout(() => setSendStatus("idle"), 3000);
    } finally {
      setSending(false);
    }
  };

  const handlePurge = async () => {
    if (!purgeConfirmed) return;
    setPurging(true);
    try {
      const res = await fetch("/api/chat/messages", { method: "DELETE" });
      if (!res.ok) throw new Error("Failed");
      setMessages([]);
      setTotalCount(0);
      setShowPurgeModal(false);
      setPurgeConfirmed(false);
    } catch {
      alert("Failed to clear history");
    } finally {
      setPurging(false);
    }
  };

  const formatTime = (ts: string) => {
    const d = new Date(ts);
    const now = new Date();
    const diff = now.getTime() - d.getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return `${mins} min ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    return d.toLocaleDateString("en-US", { day: "numeric", month: "short" });
  };

  const serverState = previewLoading
    ? { label: "Checking…", color: "var(--text-muted)" }
    : preview?.configured && preview?.online
      ? { label: "Online", color: "var(--success)" }
      : preview?.configured && !preview?.online
        ? { label: "Unavailable", color: "var(--danger)" }
        : { label: "Not configured", color: "var(--text-muted)" };

  const canSend = Boolean(input.trim()) && !sending && cooldownLeftMs <= 0 && !lockedDown;

  return (
    <div>
      {/* Header */}
      <section className="blueprint border-b" style={{ borderColor: "var(--line)" }}>
        <div className="wrap py-12 md:py-16">
          <div className="flex flex-wrap items-end justify-between gap-5">
            <div>
              <p className="eyebrow">Community</p>
              <h1 className="font-display font-bold tracking-[-0.035em] leading-[0.95] mt-5 text-[clamp(2.5rem,6vw,4rem)]">
                Chat
              </h1>
              <p className="lede mt-3">
                Messages from the Software Development Discord server, mirrored on the site.
              </p>
            </div>
            <a href={DISCORD_INVITE} target="_blank" rel="noopener" className="btn btn-secondary">
              <Icon name="discord" className="text-[16px]" />
              Open in Discord
              <Icon name="external-link" className="text-[13px]" />
            </a>
          </div>
        </div>
      </section>

      <div className="wrap py-10 pb-20">
        {/* Server preview */}
        <a
          href={DISCORD_INVITE}
          target="_blank"
          rel="noopener"
          className="panel group block mb-8 overflow-hidden transition-colors hover:border-[var(--line-strong)]"
        >
          <div className="flex items-center gap-4 sm:gap-5 p-5 sm:p-6">
            <div
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-[3px] border flex-shrink-0 flex items-center justify-center text-2xl overflow-hidden"
              style={{
                background: preview?.icon ? "transparent" : "var(--accent-soft)",
                borderColor: "var(--line)",
                color: "var(--accent)",
              }}
            >
              {preview?.icon ? (
                <img src={preview.icon} alt="" className="w-full h-full object-cover" />
              ) : (
                <Icon name="discord" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <h2 className="font-display text-xl font-semibold tracking-[-0.02em] truncate">
                  {preview?.name || "Discord Server"}
                </h2>
                <span className="badge" style={{ color: serverState.color }}>
                  {previewLoading ? (
                    <Icon name="loader" className="animate-spin text-[11px]" />
                  ) : (
                    <span className="inline-block h-1.5 w-1.5" style={{ background: "currentColor" }} />
                  )}
                  {serverState.label}
                </span>
              </div>
              {preview?.description && (
                <p className="text-sm mt-1 line-clamp-1" style={{ color: "var(--text-secondary)" }}>
                  {preview.description}
                </p>
              )}
              <div
                className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1 mono text-[11px]"
                style={{ color: "var(--text-muted)" }}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Icon name="users" className="text-[13px]" />
                  {previewLoading ? "…" : preview?.memberCount || 0} members
                </span>
                {preview?.configured && (
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="inline-block h-1.5 w-1.5"
                      style={{ background: preview?.online ? "var(--success)" : "var(--danger)" }}
                    />
                    {previewLoading ? "…" : `${preview?.onlineCount || 0} online`}
                  </span>
                )}
                <span className="hidden sm:inline-flex items-center gap-1.5 sm:ml-auto transition-colors group-hover:text-[var(--text)]">
                  <Icon name="external-link" className="text-[12px]" />
                  Open in Discord
                </span>
              </div>
            </div>
          </div>
        </a>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8">
          {/* Main chat area */}
          <div className="lg:col-span-2 flex flex-col gap-5 min-w-0">
            {/* Messages */}
            <div className="panel overflow-hidden">
              <div
                className="flex items-center justify-between gap-3 px-5 py-3 border-b"
                style={{ borderColor: "var(--line)", background: "var(--bg-inset)" }}
              >
                <span
                  className="mono text-[11px] uppercase tracking-[0.12em] flex items-center gap-2"
                  style={{ color: "var(--text-muted)" }}
                >
                  <Icon name="hash" className="text-[13px]" />
                  message-history
                </span>
                <div className="flex items-center gap-2">
                  {isAdmin && messages.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowPurgeModal(true);
                        setPurgeConfirmed(false);
                      }}
                      className="btn btn-danger btn-sm"
                    >
                      <Icon name="trash" className="text-[13px]" />
                      Clear
                    </button>
                  )}
                  <button type="button" onClick={fetchMessages} className="btn btn-ghost btn-sm">
                    <Icon name="refresh" className="text-[13px]" />
                    Refresh
                  </button>
                </div>
              </div>

              <div
                ref={messagesScrollRef}
                onScroll={handleMessagesScroll}
                className="overflow-y-auto"
                style={{ maxHeight: "min(60vh, 540px)" }}
              >
                {loading ? (
                  <div
                    className="flex items-center justify-center gap-2 py-16 mono text-xs"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <Icon name="loader" className="animate-spin text-[15px]" />
                    Loading messages…
                  </div>
                ) : error ? (
                  <div className="py-14 px-6 flex flex-col items-center text-center gap-3">
                    <Icon name="alert-circle" className="text-[22px]" style={{ color: "var(--danger)" }} />
                    <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
                      {error}
                    </p>
                    <button type="button" onClick={fetchMessages} className="btn btn-primary btn-sm">
                      Try again
                    </button>
                  </div>
                ) : messages.length === 0 ? (
                  <div className="py-14 px-6 text-center">
                    <Icon
                      name="comment-slash"
                      className="text-[22px] mb-3"
                      style={{ color: "var(--text-muted)" }}
                    />
                    <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
                      No messages yet.
                    </p>
                    <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>
                      Sign in and send the first one.
                    </p>
                  </div>
                ) : (
                  messages.map((msg) => (
                    <div
                      key={msg.id}
                      className="px-5 py-4 border-b last:border-b-0"
                      style={{ borderColor: "var(--line)" }}
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className="w-9 h-9 rounded-[3px] border flex-shrink-0 flex items-center justify-center mono text-[12px] font-semibold overflow-hidden"
                          style={{
                            background: msg.author.avatar ? "transparent" : "var(--accent-soft)",
                            borderColor: "var(--line)",
                            color: "var(--accent)",
                          }}
                        >
                          {msg.author.avatar ? (
                            <img src={msg.author.avatar} alt="" className="w-full h-full object-cover" />
                          ) : (
                            msg.author.name.charAt(0).toUpperCase()
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 mb-0.5">
                            <span className="text-sm font-medium truncate">{msg.author.name}</span>
                            <span className="mono text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                              {formatTime(msg.timestamp)}
                            </span>
                          </div>
                          <p
                            className="text-sm whitespace-pre-wrap break-words leading-relaxed"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            {msg.content}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))
                )}
                <div ref={messagesEndRef} />
              </div>
            </div>

            {/* Send */}
            <div className="panel p-5">
              {session ? (
                <>
                  {lockedDown && (
                    <div
                      className="mb-4 flex items-center gap-2 px-3.5 py-2.5 border-l-2 text-[13px]"
                      style={{ background: "var(--danger-soft)", borderColor: "var(--danger)", color: "var(--danger)" }}
                    >
                      <Icon name="lock" className="text-[14px]" />
                      Messages are disabled by an administrator.
                    </div>
                  )}
                  <form onSubmit={handleSend} className="flex gap-2.5">
                    <input
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      placeholder={lockedDown ? "Chat is locked down" : "Write a message…"}
                      maxLength={2000}
                      aria-label="Message"
                      className="field flex-1 min-w-0"
                      disabled={sending || lockedDown}
                    />
                    <button
                      type="submit"
                      disabled={!canSend}
                      className="btn btn-primary px-5 min-w-[96px]"
                    >
                      {sending ? (
                        <Icon name="loader" className="animate-spin text-[15px]" />
                      ) : sendStatus === "sent" ? (
                        <Icon name="check" className="text-[15px]" />
                      ) : sendStatus === "error" ? (
                        <Icon name="x" className="text-[15px]" />
                      ) : lockedDown ? (
                        <Icon name="lock" className="text-[15px]" />
                      ) : cooldownLeftMs > 0 ? (
                        <Icon name="hourglass" className="text-[15px]" />
                      ) : (
                        <Icon name="send" className="text-[15px]" />
                      )}
                      <span className="hidden sm:inline">
                        {sending
                          ? "Sending…"
                          : sendStatus === "sent"
                            ? "Sent"
                            : sendStatus === "error"
                              ? "Error"
                              : lockedDown
                                ? "Locked"
                                : cooldownLeftMs > 0
                                  ? `${(Math.min(cooldownLeftMs, 1000) / 1000).toFixed(1)}s`
                                  : "Send"}
                      </span>
                    </button>
                  </form>

                  {/* Cooldown + queue indicators */}
                  <div
                    className="flex flex-wrap items-center gap-x-5 gap-y-1.5 mt-3 mono text-[11px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="inline-block h-1.5 w-1.5"
                        style={{ background: cooldownLeftMs > 0 ? "var(--warning)" : "var(--success)" }}
                      />
                      CD: {(Math.min(cooldownLeftMs, 1000) / 1000).toFixed(1)}s
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Icon name="list-ol" className="text-[13px]" />
                      Queue: {queueDepth}
                    </span>
                    <span className="ml-auto inline-flex items-center gap-1.5">
                      <Icon name="gauge" className="text-[13px]" />
                      1 msg/sec
                    </span>
                  </div>
                </>
              ) : (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-sm inline-flex items-center gap-2" style={{ color: "var(--text-secondary)" }}>
                    <Icon name="lock" className="text-[14px]" style={{ color: "var(--text-muted)" }} />
                    Sign in to send messages.
                  </p>
                  <Link href="/auth/signin" className="btn btn-secondary btn-sm">
                    <Icon name="login" className="text-[14px]" />
                    Sign in
                  </Link>
                </div>
              )}
            </div>
          </div>

          {/* Sidebar */}
          <aside className="flex flex-col gap-5">
            <div className="panel p-5">
              <div
                className="flex items-center gap-2.5 pb-4 mb-4 border-b"
                style={{ borderColor: "var(--line)" }}
              >
                <Icon name="discord" className="text-[18px]" style={{ color: "var(--accent)" }} />
                <h3 className="font-display text-[17px] font-semibold tracking-[-0.015em]">Discord server</h3>
              </div>
              <div
                className="border overflow-hidden mb-4 mx-auto w-full"
                style={{ borderColor: "var(--line)", maxWidth: "350px" }}
              >
                <DiscordWidget />
              </div>
              <a href={DISCORD_INVITE} target="_blank" rel="noopener" className="btn btn-secondary w-full">
                <Icon name="discord" className="text-[15px]" />
                Join the server
              </a>
            </div>

            {/* Stats */}
            <div className="panel p-5">
              <h4
                className="mono text-[11px] font-medium uppercase tracking-[0.12em] mb-4 flex items-center gap-2"
                style={{ color: "var(--text-muted)" }}
              >
                <Icon name="bar-chart" className="text-[13px]" />
                Statistics
              </h4>
              <dl className="space-y-2.5 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <dt style={{ color: "var(--text-secondary)" }}>Messages sent</dt>
                  <dd className="mono text-[13px] font-medium">{totalCount}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt style={{ color: "var(--text-secondary)" }}>Showing</dt>
                  <dd className="mono text-xs" style={{ color: "var(--text-muted)" }}>{messages.length}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt style={{ color: "var(--text-secondary)" }}>Server</dt>
                  <dd className="mono text-xs" style={{ color: serverState.color }}>
                    {previewLoading ? "…" : serverState.label}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt style={{ color: "var(--text-secondary)" }}>Webhook</dt>
                  <dd className="mono text-xs">
                    {previewLoading ? (
                      <span style={{ color: "var(--text-muted)" }}>…</span>
                    ) : preview?.webhook?.valid ? (
                      <span style={{ color: "var(--success)" }}>Active</span>
                    ) : preview?.webhook?.configured ? (
                      <span style={{ color: "var(--danger)" }}>Invalid</span>
                    ) : (
                      <span style={{ color: "var(--text-muted)" }}>Not configured</span>
                    )}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Purge (admin only) */}
            {isAdmin && totalCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setShowPurgeModal(true);
                  setPurgeConfirmed(false);
                }}
                className="btn btn-danger w-full"
              >
                <Icon name="trash" className="text-[15px]" />
                Clear history
              </button>
            )}
          </aside>
        </div>
      </div>

      {/* Purge confirmation modal */}
      {showPurgeModal && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center px-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby="purge-title"
          onClick={() => setShowPurgeModal(false)}
        >
          <div className="absolute inset-0" style={{ background: "rgba(0,0,0,0.55)" }} />
          <div
            className="relative w-full max-w-md panel z-10 p-6 sm:p-7"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3.5 mb-5">
              <span
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center border"
                style={{ borderColor: "var(--danger)", color: "var(--danger)", background: "var(--danger-soft)" }}
              >
                <Icon name="alert-triangle" className="text-[17px]" />
              </span>
              <div>
                <h2 id="purge-title" className="font-display text-xl font-semibold tracking-[-0.02em]">
                  Clear chat history?
                </h2>
                <p className="text-[13px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                  This action cannot be undone.
                </p>
              </div>
            </div>

            <div
              className="p-4 border mb-5"
              style={{ background: "var(--bg-inset)", borderColor: "var(--line)" }}
            >
              <p
                className="mono text-[10.5px] uppercase tracking-[0.12em] mb-2.5"
                style={{ color: "var(--text-muted)" }}
              >
                Will be deleted
              </p>
              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span style={{ color: "var(--text-secondary)" }}>Messages in history</span>
                  <span className="mono font-medium" style={{ color: "var(--danger)" }}>{totalCount}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span style={{ color: "var(--text-secondary)" }}>Send statistics</span>
                  <span className="mono text-xs" style={{ color: "var(--danger)" }}>Reset</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span style={{ color: "var(--text-secondary)" }}>Discord messages</span>
                  <span className="mono text-xs" style={{ color: "var(--text-muted)" }}>Unaffected</span>
                </div>
              </div>
            </div>

            <label className="flex items-start gap-3 mb-6 cursor-pointer">
              <input
                type="checkbox"
                checked={purgeConfirmed}
                onChange={(e) => setPurgeConfirmed(e.target.checked)}
                className="mt-1 w-4 h-4 accent-[var(--danger)]"
              />
              <span className="text-[13px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                I understand that {totalCount} message{totalCount !== 1 ? "s" : ""} will be permanently
                deleted and statistics will be reset.
              </span>
            </label>

            <div className="flex gap-2.5">
              <button type="button" onClick={() => setShowPurgeModal(false)} className="btn btn-ghost flex-1">
                Cancel
              </button>
              <button
                type="button"
                onClick={handlePurge}
                disabled={!purgeConfirmed || purging}
                className="btn btn-danger flex-1"
              >
                {purging ? (
                  <>
                    <Icon name="loader" className="animate-spin text-[15px]" />
                    Clearing…
                  </>
                ) : (
                  "Clear history"
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
