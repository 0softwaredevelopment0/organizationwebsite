"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import WikiManager from "./WikiManager";
import PermissionEditor, { type ActorUser, type EditorUser } from "./PermissionEditor";
import AccessDenied from "@/components/AccessDenied";
import { DEFAULT_LICENSE_LABEL, DEFAULT_LICENSE_URL } from "@/lib/license";
import Icon from "@/components/Icon";
import ConfirmModal from "@/components/ConfirmModal";
import {
  NEWS_PERMISSIONS,
  WIKI_PERMISSIONS,
  hasAnyPermission,
  hasPermission,
  type Permission,
} from "@/lib/permissions";

interface Author {
  name: string | null;
  image: string | null;
}

interface NewsItem {
  id: string;
  title: string;
  content: string;
  slug: string;
  published: boolean;
  syncedToDiscord: boolean;
  discordMessageId: string | null;
  createdAt: string;
  author: Author;
}

interface DiscordMsg {
  id: string;
  content: string;
  authorName: string | null;
  createdAt: string;
}

export type AdminUser = {
  id: string;
  name: string | null;
  email: string | null;
  image: string | null;
  role: string;
  suffix: string;
  suffixColor: string;
  priority: number;
  permissions: string[];
  permissionsCustomized: boolean;
};

interface AdminClientProps {
  adminUser: AdminUser;
  initialNews: NewsItem[];
  initialDiscordMessages: DiscordMsg[];
}

type AdminTab = "news" | "wiki" | "discord" | "users" | "github" | "site";

const USER_TAB_PERMISSIONS: Permission[] = [
  "users.view",
  "users.edit.self",
  "users.edit.lower",
  "users.edit.higher",
  "users.edit.equal",
  "users.edit.all",
];

const TAB_REQUIREMENTS: Record<AdminTab, Permission[]> = {
  news: NEWS_PERMISSIONS,
  wiki: WIKI_PERMISSIONS,
  discord: ["discord.manage"],
  users: USER_TAB_PERMISSIONS,
  github: ["github.view"],
  site: ["site.settings"],
};

export default function AdminClient({ adminUser, initialNews, initialDiscordMessages }: AdminClientProps) {
  const actor = adminUser as ActorUser & AdminUser;
  const allowedTabs = useMemo(
    () =>
      ([
        { key: "news" as const, label: "News", icon: "fa-newspaper" },
        { key: "wiki" as const, label: "Wiki", icon: "fa-book" },
        { key: "discord" as const, label: "Discord", icon: "fa-discord" },
        { key: "users" as const, label: "Users", icon: "fa-users" },
        { key: "github" as const, label: "GitHub Logs", icon: "fa-code-branch" },
        { key: "site" as const, label: "Site", icon: "fa-globe" },
      ] as { key: AdminTab; label: string; icon: string }[]).filter((tab) =>
        hasAnyPermission(adminUser, TAB_REQUIREMENTS[tab.key]),
      ),
    [adminUser],
  );
  const [activeTab, setActiveTab] = useState<AdminTab>(() => allowedTabs[0]?.key ?? "news");
  const can = (permission: Permission) => hasPermission(adminUser, permission);
  const [news, setNews] = useState<NewsItem[]>(initialNews);
  const [editing, setEditing] = useState<NewsItem | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ title: "", content: "", published: true });
  const [pendingDelete, setPendingDelete] = useState<NewsItem | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/news", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setNews((prev) => [data, ...prev]);
      setShowForm(false);
      setForm({ title: "", content: "", published: true });
    } catch (err) {
      alert("Error: " + (err as Error).message);
    }
  };

  const handleDelete = async () => {
    if (!pendingDelete || deleteBusy) return;
    setDeleteBusy(true);
    try {
      const res = await fetch(`/api/news?id=${pendingDelete.id}`, { method: "DELETE" });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setNews((prev) => prev.filter((n) => n.id !== pendingDelete.id));
      setPendingDelete(null);
    } catch (err) {
      alert("Error: " + (err as Error).message);
      setPendingDelete(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleTogglePublish = async (item: NewsItem) => {
    try {
      const res = await fetch("/api/news", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, published: !item.published }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setNews((prev) => prev.map((n) => (n.id === item.id ? { ...n, published: !n.published } : n)));
    } catch (err) {
      alert("Error: " + (err as Error).message);
    }
  };

  return (
    <div className="px-6 py-8">
      <div className="mx-auto" style={{ maxWidth: "1100px" }}>
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-extrabold gradient-text">Admin Panel</h1>
            <p className="text-sm mt-1" style={{ color: "var(--text-muted)" }}>
              {adminUser.name || "Admin"}
            </p>
          </div>
        </div>

        {/* Tabs — only tabs the user has permission for */}
        <div className="flex flex-wrap gap-2 mb-8 border-b pb-4" style={{ borderColor: "var(--border-color)" }}>
          {allowedTabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className="flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium transition-all"
              style={{
                background: activeTab === tab.key
                  ? "var(--accent)"
                  : "var(--bg-card)",
                color: activeTab === tab.key ? "var(--accent-contrast)" : "var(--text-secondary)",
                border: activeTab === tab.key ? "none" : "1px solid var(--border-color)",
              }}
            >
              <Icon name={tab.icon} />
              {tab.label}
            </button>
          ))}
        </div>

        {/* In-panel access denied when the active tab needs a permission the user lacks */}
        {!allowedTabs.some((tab) => tab.key === activeTab) && (
          <AccessDenied
            compact
            title="Access denied"
            description={`The ${activeTab} section requires a permission you don't have.`}
            requiredPermissions={TAB_REQUIREMENTS[activeTab]}
            icon="ban"
          />
        )}

        {/* TAB: News */}
        {activeTab === "news" && hasAnyPermission(adminUser, NEWS_PERMISSIONS) && (
          <div>
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold">Manage News</h2>
              {can("news.create") && (
                <button
                  onClick={() => { setShowForm(!showForm); setEditing(null); }}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold transition-all"
                  style={{
                    background: "var(--accent)",
                    color: "var(--accent-contrast)",
                  }}
                >
                  <Icon name={showForm ? "fa-times" : "fa-plus"} />
                  {showForm ? "Cancel" : "New Article"}
                </button>
              )}
            </div>
            {!can("news.create") && (
              <p className="text-xs mb-4" style={{ color: "var(--text-muted)" }}>
                <Icon name="lock" className="mr-1.5" />
                Read-only: creating news requires <code className="mono">news.create</code>.
              </p>
            )}

            {/* Create Form */}
            {showForm && can("news.create") && (
              <form
                onSubmit={handleCreate}
                className="p-6 rounded-[4px] border mb-8"
                style={{ background: "var(--bg-card)", borderColor: "var(--border-color)" }}
              >
                <div className="mb-4">
                  <label className="block text-sm font-semibold mb-2">Title</label>
                  <input
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    className="w-full px-4 py-3 rounded-[3px] border text-sm"
                    style={{
                      background: "var(--bg-primary)",
                      borderColor: "var(--border-color)",
                      color: "var(--text-primary)",
                    }}
                    placeholder="News title"
                    required
                  />
                </div>
                <div className="mb-4">
                  <label className="block text-sm font-semibold mb-2">Content</label>
                  <textarea
                    value={form.content}
                    onChange={(e) => setForm({ ...form, content: e.target.value })}
                    className="w-full px-4 py-3 rounded-[3px] border text-sm min-h-[150px]"
                    style={{
                      background: "var(--bg-primary)",
                      borderColor: "var(--border-color)",
                      color: "var(--text-primary)",
                    }}
                    placeholder="News content..."
                    required
                  />
                </div>
                <div className="flex items-center gap-3 mb-4">
                  <input
                    type="checkbox"
                    id="published"
                    checked={form.published}
                    onChange={(e) => setForm({ ...form, published: e.target.checked })}
                  />
                  <label htmlFor="published" className="text-sm">Publish immediately</label>
                </div>
                <button
                  type="submit"
                  className="px-6 py-3 rounded-full text-sm font-semibold"
                  style={{
                    background: "var(--accent)",
                    color: "var(--accent-contrast)",
                  }}
                >
                  Create
                </button>
              </form>
            )}

            {/* News List */}
            <div className="space-y-3">
              {news.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between p-5 rounded-[4px] border"
                  style={{ background: "var(--bg-card)", borderColor: "var(--border-color)" }}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 mb-1">
                      <h3 className="font-semibold text-sm truncate">{item.title}</h3>
                      {!item.published && (
                        <span
                          className="text-xs px-2 py-0.5 rounded-full"
                          style={{ background: "rgba(245, 158, 11, 0.2)", color: "var(--accent-orange)" }}
                        >
                          Draft
                        </span>
                      )}
                      {item.syncedToDiscord && (
                        <Icon name="discord" className="text-xs" style={{ color: "var(--accent)" }} />
                      )}
                    </div>
                    <p className="text-xs truncate" style={{ color: "var(--text-muted)" }}>
                      {new Date(item.createdAt).toLocaleDateString("en-US")} · {item.author.name || "Author"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 ml-4">
                    {can("news.publish") && (
                      <button
                        onClick={() => handleTogglePublish(item)}
                        className="px-4 py-1.5 rounded-full text-xs font-medium border transition-all"
                        style={{ borderColor: "var(--border-color)" }}
                        title={item.published ? "Unpublish" : "Publish"}
                      >
                        <Icon name={item.published ? "fa-eye-slash" : "fa-eye"} />
                      </button>
                    )}
                    {can("news.delete") && (
                      <button
                        onClick={() => setPendingDelete(item)}
                        className="px-4 py-1.5 rounded-full text-xs font-medium border transition-all"
                        style={{ borderColor: "var(--danger)", color: "var(--accent-pink)" }}
                      >
                        <Icon name="trash" />
                      </button>
                    )}
                  </div>
                </div>
              ))}

              {news.length === 0 && (
                <div className="text-center py-10" style={{ color: "var(--text-muted)" }}>
                  <p>No news yet</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB: Wiki */}
        {activeTab === "wiki" && hasAnyPermission(adminUser, WIKI_PERMISSIONS) && <WikiManager />}

        {/* TAB: Discord */}
        {activeTab === "discord" && can("discord.manage") && (
          <div>
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold">Discord Management</h2>
              <Link
                href="/chat"
                className="flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold transition-all"
                style={{
                  background: "var(--accent)",
                  color: "var(--accent-contrast)",
                }}
              >
                <Icon name="comment" />
                Open Chat
              </Link>
            </div>

            {/* Chat lockdown */}
            <ChatLockdownPanel />

            {/* Webhook config */}
            <DiscordWebhookConfig />

            {/* Send test message */}
            <DiscordSendPanel />

            {/* Recent Discord Messages */}
            <h3 className="font-semibold mb-4 mt-8">Recent Messages</h3>
            <div className="space-y-3">
              {initialDiscordMessages.map((msg) => (
                <div
                  key={msg.id}
                  className="p-4 rounded-[3px] border"
                  style={{ background: "var(--bg-card)", borderColor: "var(--border-color)" }}
                >
                  <p className="text-sm mb-2">{msg.content.slice(0, 200)}</p>
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                    {msg.authorName} · {new Date(msg.createdAt).toLocaleString("en-US")}
                  </p>
                </div>
              ))}
              {initialDiscordMessages.length === 0 && (
                <p className="text-sm" style={{ color: "var(--text-muted)" }}>
                  No messages. Set up the Discord bot.
                </p>
              )}
            </div>
          </div>
        )}

        {/* TAB: Users */}
        {activeTab === "users" && hasAnyPermission(adminUser, USER_TAB_PERMISSIONS) && (
          <UsersList currentUser={actor} />
        )}

        {/* TAB: GitHub */}
        {activeTab === "github" && can("github.view") && (
          <div>
            <h2 className="text-xl font-bold mb-6">GitHub Activity</h2>
            <GitHubLogs />
          </div>
        )}

        {/* TAB: Site */}
        {activeTab === "site" && can("site.settings") && (
          <div>
            <h2 className="text-xl font-bold mb-6">Site Settings</h2>
            <LicenseConfig />
          </div>
        )}
      </div>

      {pendingDelete && (
        <ConfirmModal
          title={`Delete news article "${pendingDelete.title}"?`}
          message="This permanently removes the article and its public page."
          details={[
            `"${pendingDelete.title}" will be removed from the news list`,
            "The public news page will no longer be available",
          ]}
          confirmLabel="Delete article"
          busy={deleteBusy}
          onConfirm={handleDelete}
          onCancel={() => {
            if (!deleteBusy) setPendingDelete(null);
          }}
        />
      )}
    </div>
  );
}

function LicenseConfig() {
  const [label, setLabel] = useState(DEFAULT_LICENSE_LABEL);
  const [url, setUrl] = useState(DEFAULT_LICENSE_URL);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<"idle" | "saved" | "error">("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/admin/settings")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.LICENSE_LABEL) setLabel(data.LICENSE_LABEL);
        if (data?.LICENSE_URL) setUrl(data.LICENSE_URL);
      })
      .catch(() => setError("Failed to load license settings"))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setStatus("idle");
    setError("");
    try {
      const trimmedLabel = label.trim();
      const trimmedUrl = url.trim();
      if (trimmedUrl && !/^https?:\/\//i.test(trimmedUrl)) {
        throw new Error("License URL must start with http:// or https://");
      }
      for (const [key, value] of [
        ["LICENSE_LABEL", trimmedLabel],
        ["LICENSE_URL", trimmedUrl],
      ] as const) {
        const res = await fetch("/api/admin/settings", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ key, value }),
        });
        if (!res.ok) throw new Error("Failed to save");
      }
      setStatus("saved");
      setTimeout(() => setStatus("idle"), 3000);
    } catch (err) {
      setError((err as Error).message || "Failed to save");
      setStatus("error");
      setTimeout(() => setStatus("idle"), 3000);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="p-6 rounded-[4px] border"
      style={{ background: "var(--bg-card)", borderColor: "var(--border-color)" }}
    >
      <h3 className="font-semibold mb-1 flex items-center gap-2">
        <Icon name="scale-balanced" style={{ color: "var(--accent-cyan)" }} />
        Footer License
      </h3>
      <p className="text-sm mb-4" style={{ color: "var(--text-secondary)" }}>
        Text and link shown in the footer as &quot;Licensed under …&quot;. Leave a field empty to use the default.
      </p>

      <div className="grid gap-3 md:grid-cols-3">
        <div>
          <label className="block text-xs font-semibold mb-1.5">Label</label>
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder={DEFAULT_LICENSE_LABEL}
            className="w-full px-3 py-2 rounded-[3px] border text-sm"
            style={{ background: "var(--bg-primary)", borderColor: "var(--border-color)", color: "var(--text-primary)" }}
            disabled={loading || saving}
            maxLength={80}
          />
        </div>
        <div className="md:col-span-2">
          <label className="block text-xs font-semibold mb-1.5">Link URL</label>
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder={DEFAULT_LICENSE_URL}
            className="w-full px-3 py-2 rounded-[3px] border text-sm font-mono"
            style={{ background: "var(--bg-primary)", borderColor: "var(--border-color)", color: "var(--text-primary)" }}
            disabled={loading || saving}
          />
        </div>
      </div>

      <div className="mt-4 flex items-center gap-3 flex-wrap">
        <button
          onClick={handleSave}
          disabled={loading || saving}
          className="px-5 py-2.5 rounded-[3px] text-sm font-semibold transition-all disabled:opacity-50"
          style={{ background: "var(--accent)", color: "var(--accent-contrast)" }}
        >
          {saving ? (
            <Icon name="spinner" className="animate-spin" />
          ) : status === "saved" ? (
            <Icon name="check" />
          ) : status === "error" ? (
            <Icon name="xmark" />
          ) : (
            <Icon name="floppy-disk" />
          )}
          <span className="ml-2">{saving ? "Saving..." : status === "saved" ? "Saved" : "Save"}</span>
        </button>
        {error && <span className="text-xs" style={{ color: "var(--accent-pink)" }}>{error}</span>}
        <span className="text-xs" style={{ color: "var(--text-muted)" }}>
          Default: {DEFAULT_LICENSE_LABEL} → LICENSE.md
        </span>
      </div>
    </div>
  );
}

function ChatLockdownPanel() {
  const [lockedDown, setLockedDown] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/admin/settings")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setLockedDown(data.CHAT_LOCKDOWN === "1");
      })
      .catch(() => setError("Failed to load lockdown state"))
      .finally(() => setLoading(false));
  }, []);

  const toggleLockdown = async () => {
    const next = !lockedDown;
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: "CHAT_LOCKDOWN", value: next ? "1" : "0" }),
      });
      if (!res.ok) throw new Error("Failed");
      setLockedDown(next);
    } catch {
      setError("Failed to update lockdown");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="p-6 rounded-[4px] border mb-6"
      style={{
        background: "var(--bg-card)",
        borderColor: lockedDown ? "var(--danger)" : "var(--border-color)",
      }}
    >
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h3 className="font-semibold mb-1 flex items-center gap-2">
            <Icon name="lock" style={{ color: lockedDown ? "var(--accent-pink)" : "var(--accent-cyan)" }} />
            Chat Lockdown
          </h3>
          <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
            {lockedDown
              ? "Chat sending is disabled for everyone. Message history stays available."
              : "Lock down the site chat to stop all users from sending messages."}
          </p>
        </div>
        <span
          className="px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1.5"
          style={{
            background: lockedDown ? "var(--danger-soft)" : "var(--success-soft)",
            color: lockedDown ? "var(--accent-pink)" : "var(--accent-green)",
            border: "1px solid",
            borderColor: lockedDown ? "var(--danger)" : "var(--success)",
          }}
        >
          <Icon name={lockedDown ? "fa-lock" : "fa-lock-open"} />
          {loading ? "..." : lockedDown ? "LOCKED" : "OPEN"}
        </span>
      </div>

      <div className="mt-4 flex items-center gap-3 flex-wrap">
        <button
          onClick={toggleLockdown}
          disabled={loading || saving}
          className="px-5 py-2.5 rounded-[3px] text-sm font-semibold transition-all disabled:opacity-50"
          style={{
            background: lockedDown
              ? "var(--success)"
              : "var(--danger)",
            color: "var(--accent-contrast)",
          }}
        >
          {saving ? (
            <Icon name="spinner" className="animate-spin" />
          ) : lockedDown ? (
            <Icon name="lock-open" />
          ) : (
            <Icon name="lock" />
          )}
          <span className="ml-2">{lockedDown ? "Lift lockdown" : "Lock down chat"}</span>
        </button>
        {error && <span className="text-xs" style={{ color: "var(--accent-pink)" }}>{error}</span>}
        {!loading && !error && (
          <span className="text-xs" style={{ color: "var(--text-muted)" }}>
            Applies immediately to the /chat send form.
          </span>
        )}
      </div>
    </div>
  );
}

function DiscordWebhookConfig() {
  const [webhookUrl, setWebhookUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<"idle" | "saved" | "error">("idle");
  const [testStatus, setTestStatus] = useState<"idle" | "testing" | "valid" | "invalid">("idle");

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/settings");
      if (res.ok) {
        const data = await res.json();
        if (data.DISCORD_WEBHOOK_URL) {
          setWebhookUrl(data.DISCORD_WEBHOOK_URL);
        }
      }
    } catch {}
    setLoading(false);
  };

  const handleTest = async () => {
    if (!webhookUrl.trim()) {
      setTestStatus("invalid");
      setTimeout(() => setTestStatus("idle"), 5000);
      return;
    }
    setTestStatus("testing");
    try {
      const res = await fetch("/api/admin/discord/webhook-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: webhookUrl.trim() }),
      });
      setTestStatus(res.ok ? "valid" : "invalid");
    } catch {
      setTestStatus("invalid");
    }
    setTimeout(() => setTestStatus("idle"), 5000);
  };

  const handleSave = async () => {
    setSaving(true);
    setStatus("idle");
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: "DISCORD_WEBHOOK_URL", value: webhookUrl }),
      });
      if (!res.ok) throw new Error("Failed");
      setStatus("saved");
      setTimeout(() => setStatus("idle"), 3000);
    } catch {
      setStatus("error");
      setTimeout(() => setStatus("idle"), 3000);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="p-6 rounded-[4px] border mb-6"
      style={{ background: "var(--bg-card)", borderColor: "var(--border-color)" }}
    >
      <h3 className="font-semibold mb-3 flex items-center gap-2">
        <Icon name="link" style={{ color: "var(--accent-cyan)" }} />
        Discord Webhook URL
      </h3>
      <p className="text-sm mb-4" style={{ color: "var(--text-secondary)" }}>
        Copy the webhook URL from your Discord channel and paste it here
      </p>

      <div className="flex gap-2 mb-4">
        <input
          value={webhookUrl}
          onChange={(e) => setWebhookUrl(e.target.value)}
          placeholder="https://discord.com/api/webhooks/..."
          className="flex-1 px-4 py-2.5 rounded-[3px] border text-sm font-mono"
          style={{
            background: loading ? "var(--bg-primary)" : "var(--bg-primary)",
            borderColor: "var(--border-color)",
            color: "var(--text-primary)",
          }}
          disabled={loading || saving}
        />
        <button
          onClick={handleTest}
          disabled={saving || loading || testStatus === "testing"}
          className="px-4 py-2.5 rounded-[3px] text-sm font-semibold border transition-all disabled:opacity-50"
          style={{
            background: "var(--bg-primary)",
            borderColor: testStatus === "valid" ? "var(--success)" : testStatus === "invalid" ? "var(--danger)" : "var(--border-color)",
            color: testStatus === "valid" ? "var(--accent-green)" : testStatus === "invalid" ? "var(--accent-pink)" : "var(--text-secondary)",
          }}
          title="Test this webhook against Discord before saving"
        >
          {testStatus === "testing" ? (
            <Icon name="spinner" className="animate-spin" />
          ) : testStatus === "valid" ? (
            <Icon name="circle-check" />
          ) : testStatus === "invalid" ? (
            <Icon name="circle-xmark" />
          ) : (
            <Icon name="vial" />
          )}
          <span className="ml-2 hidden sm:inline">
            {testStatus === "testing" ? "Testing" : testStatus === "valid" ? "Valid" : testStatus === "invalid" ? "Invalid" : "Test"}
          </span>
        </button>
        <button
          onClick={handleSave}
          disabled={saving || loading}
          className="px-5 py-2.5 rounded-[3px] text-sm font-semibold transition-all disabled:opacity-50"
          style={{
            background: "var(--accent)",
            color: "var(--accent-contrast)",
          }}
        >
          {saving ? (
            <Icon name="spinner" className="animate-spin" />
          ) : status === "saved" ? (
            <Icon name="check" />
          ) : status === "error" ? (
            <Icon name="xmark" />
          ) : (
            "Save"
          )}
        </button>
      </div>

      <div className="text-xs space-y-1.5" style={{ color: "var(--text-muted)" }}>
        <p>1. Go to Discord → Edit Channel → Integrations → Webhooks</p>
        <p>2. Create a webhook → copy URL → paste above → Save</p>
        <p>3. If empty — the value from <code className="px-1 py-0.5 rounded" style={{ background: "var(--bg-primary)" }}>.env</code> is used</p>
      </div>
    </div>
  );
}

function DiscordSendPanel() {
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState<"idle" | "sent" | "error">("idle");

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim() || sending) return;

    setSending(true);
    setStatus("idle");
    try {
      const res = await fetch("/api/discord/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: message.trim(), bypassLockdown: true }),
      });
      if (!res.ok) throw new Error("Failed");
      setStatus("sent");
      setMessage("");
      setTimeout(() => setStatus("idle"), 3000);
    } catch {
      setStatus("error");
      setTimeout(() => setStatus("idle"), 3000);
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="p-6 rounded-[4px] border mb-6"
      style={{ background: "var(--bg-card)", borderColor: "var(--border-color)" }}
    >
      <h3 className="font-semibold mb-3 flex items-center gap-2">
        <Icon name="paper-plane" style={{ color: "var(--accent-cyan)" }} />
        Send Test Message
      </h3>
      <p className="text-sm mb-4" style={{ color: "var(--text-secondary)" }}>
        Send a message to the Discord channel via webhook
      </p>
      <form onSubmit={handleSend} className="flex gap-2">
        <input
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Message text..."
          className="flex-1 px-4 py-2.5 rounded-[3px] border text-sm"
          style={{
            background: "var(--bg-primary)",
            borderColor: "var(--border-color)",
            color: "var(--text-primary)",
          }}
          disabled={sending}
        />
        <button
          type="submit"
          disabled={sending || !message.trim()}
          className="px-5 py-2.5 rounded-[3px] text-sm font-semibold transition-all disabled:opacity-50"
          style={{
            background: "var(--accent)",
            color: "var(--accent-contrast)",
          }}
        >
          {sending ? (
            <Icon name="spinner" className="animate-spin" />
          ) : status === "sent" ? (
            <Icon name="check" />
          ) : status === "error" ? (
            <Icon name="xmark" />
          ) : (
            <Icon name="paper-plane" />
          )}
          <span className="ml-2">{sending ? "..." : status === "sent" ? "Ok" : status === "error" ? "Error" : "Test"}</span>
        </button>
      </form>
    </div>
  );
}

function UsersList({ currentUser }: { currentUser: ActorUser & AdminUser }) {
  const router = useRouter();
  const [users, setUsers] = useState<EditorUser[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<EditorUser | null>(null);
  const [sort, setSort] = useState<
    "name-asc" | "name-desc" | "suffix-asc" | "suffix-desc" | "priority-high" | "priority-low"
  >("name-asc");

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/users");
      if (!res.ok) throw new Error("Failed to fetch");
      const data = await res.json();
      setUsers(data);
    } catch {
      setError("Failed to load users");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const sortedUsers = useMemo(() => {
    if (!users) return null;
    const list = [...users];
    const nameOf = (user: EditorUser) => (user.name || user.username || user.email || "").toLowerCase();
    const suffixOf = (user: EditorUser) => (user.suffix || "").toLowerCase();
    list.sort((a, b) => {
      switch (sort) {
        case "name-desc":
          return nameOf(b).localeCompare(nameOf(a));
        case "suffix-asc":
          return suffixOf(a).localeCompare(suffixOf(b)) || nameOf(a).localeCompare(nameOf(b));
        case "suffix-desc":
          return suffixOf(b).localeCompare(suffixOf(a)) || nameOf(a).localeCompare(nameOf(b));
        case "priority-high":
          return a.priority - b.priority || nameOf(a).localeCompare(nameOf(b));
        case "priority-low":
          return b.priority - a.priority || nameOf(a).localeCompare(nameOf(b));
        case "name-asc":
        default:
          return nameOf(a).localeCompare(nameOf(b));
      }
    });
    return list;
  }, [users, sort]);

  if (error && users === null) {
    return (
      <div>
        <h2 className="text-xl font-bold mb-6">User Management</h2>
        <div
          className="p-6 rounded-[4px] border text-center"
          style={{ background: "var(--bg-card)", borderColor: "var(--border-color)" }}
        >
          <p className="text-sm mb-4" style={{ color: "var(--text-muted)" }}>{error}</p>
          <button
            onClick={fetchUsers}
            className="px-5 py-2.5 rounded-full text-sm font-semibold transition-all"
            style={{
              background: "var(--accent)",
              color: "var(--accent-contrast)",
            }}
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-6 flex-wrap">
        <div>
          <h2 className="text-xl font-bold">User Management</h2>
          <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>
            Suffixes replace roles. Open the permission editor to change granular permissions,
            suffix, frame color and priority.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <label htmlFor="users-sort" className="text-xs" style={{ color: "var(--text-muted)" }}>
            Sort by
          </label>
          <select
            id="users-sort"
            value={sort}
            onChange={(event) => setSort(event.target.value as typeof sort)}
            className="field"
            style={{ width: "auto", minWidth: "190px" }}
          >
            <option value="name-asc">Name (A → Z)</option>
            <option value="name-desc">Name (Z → A)</option>
            <option value="suffix-asc">Suffix (A → Z)</option>
            <option value="suffix-desc">Suffix (Z → A)</option>
            <option value="priority-high">Priority (high → low)</option>
            <option value="priority-low">Priority (low → high)</option>
          </select>
          <button
            onClick={fetchUsers}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium transition-all"
            style={{
              background: "var(--bg-card)",
              color: "var(--text-muted)",
              border: "1px solid var(--border-color)",
            }}
          >
            <Icon name={loading ? "spinner" : "rotate"} className={loading ? "animate-spin" : undefined} />
            Refresh
          </button>
        </div>
      </div>

      {loading && users === null ? (
        <div className="flex items-center justify-center py-16 text-sm" style={{ color: "var(--text-muted)" }}>
          <Icon name="spinner" className="mr-2 animate-spin" />
          Loading users...
        </div>
      ) : users && users.length === 0 ? (
        <div
          className="p-6 rounded-[4px] border text-center"
          style={{ background: "var(--bg-card)", borderColor: "var(--border-color)" }}
        >
          <p style={{ color: "var(--text-muted)" }}>No users</p>
        </div>
      ) : sortedUsers ? (
        <div className="space-y-2">
          {sortedUsers.map((user) => {
            const isSelf = user.id === currentUser.id;
            const isOwner = user.role === "owner";
            const color = user.suffixColor || "var(--text-muted)";
            return (
              <div
                key={user.id}
                className="flex items-center justify-between gap-3 p-4 rounded-[4px] border transition-all flex-wrap sm:flex-nowrap"
                style={{
                  background: isSelf ? "var(--accent-soft)" : "var(--bg-card)",
                  borderColor: isSelf ? "var(--accent)" : isOwner ? color : "var(--border-color)",
                  borderLeft: `3px solid ${color}`,
                }}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  {/* Avatar */}
                  <div
                    className="w-10 h-10 rounded-full flex-shrink-0 flex items-center justify-center text-sm font-bold overflow-hidden"
                    style={{
                      background: user.image ? "transparent" : "var(--accent)",
                      color: "var(--accent-contrast)",
                    }}
                  >
                    {user.image ? (
                      <img src={user.image} alt="" className="w-full h-full object-cover" />
                    ) : (
                      (user.name || "?").charAt(0).toUpperCase()
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm truncate">
                        {user.name || "No name"}
                      </span>
                      <span
                        className="text-[11px] px-2 py-0.5 rounded-[2px] border font-semibold whitespace-nowrap"
                        style={{
                          color,
                          borderColor: color,
                          background: "var(--bg-card)",
                        }}
                        title={`Suffix: ${user.suffix || "(none)"}`}
                      >
                        {user.suffix || "No suffix"}
                      </span>
                      {isSelf && (
                        <span
                          className="text-[10px] px-1.5 py-0.5 rounded-full"
                          style={{
                            background: "var(--accent-soft)",
                            color: "var(--accent-cyan)",
                          }}
                        >
                          You
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-xs flex-wrap" style={{ color: "var(--text-muted)" }}>
                      <span>{user.email || "No email"}</span>
                      <span>·</span>
                      <span className="mono">Priority {user.priority}</span>
                      <span>·</span>
                      <span>{user._count?.news || 0} news</span>
                      <span>·</span>
                      <span>{user.permissions.length} perms</span>
                    </div>
                  </div>
                </div>

                <div className="ml-auto flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => setEditing(user)}
                    className="btn btn-ghost btn-sm"
                  >
                    <Icon name="settings" className="text-[15px]" />
                    Edit permissions
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {editing && (
        <PermissionEditor
          target={editing}
          actor={currentUser}
          onClose={() => setEditing(null)}
          onSaved={(updated) => {
            setUsers((prev) => (prev ? prev.map((u) => (u.id === updated.id ? { ...u, ...updated } : u)) : prev));
            const wasSelf = updated.id === currentUser.id;
            setEditing(null);
            if (wasSelf) router.refresh();
          }}
        />
      )}
    </div>
  );
}

function GitHubLogs() {
  const [repos, setRepos] = useState<any[]>([]);
  const [activeRepo, setActiveRepo] = useState<string | null>(null);
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState("");
  const [initialLoading, setInitialLoading] = useState(true);

  // Define function first, then use it in useEffect
  const fetchLogs = async (repo: string | null, p: number, reset: boolean) => {
    if (reset) {
      setLoading(true);
      setError("");
      setLogs([]);
    } else {
      setLoadingMore(true);
    }

    try {
      const params = new URLSearchParams();
      if (repo) params.set("repo", repo);
      params.set("page", String(p));
      params.set("per_page", "10");

      const res = await fetch(`/api/github?${params}`);
      const data = await res.json();

      if (data.error === "rate_limited") {
        setError("⚠️ " + data.message);
        if (reset) {
          setRepos(data.repos || []);
        }
        return;
      }

      if (!res.ok) {
        throw new Error(data.error || "Failed to fetch");
      }

      if (reset) {
        setRepos(data.repos || []);
        setLogs(data.logs || []);
      } else {
        setLogs((prev) => [...prev, ...(data.logs || [])]);
      }

      setHasMore((data.logs || []).length >= 10);
      setPage(p);
    } catch (err: any) {
      setError(err.message || "Failed to load GitHub logs");
    } finally {
      setLoading(false);
      setLoadingMore(false);
      setInitialLoading(false);
    }
  };

  const switchRepo = (repo: string | null) => {
    setActiveRepo(repo);
    fetchLogs(repo, 1, true);
  };

  const loadMore = () => {
    fetchLogs(activeRepo, page + 1, false);
  };

  // Load logs on mount (all, no filter)
  useEffect(() => {
    fetchLogs(null, 1, true);
  }, []);

  const repoIcons: Record<string, string> = {
    PushEvent: "fa-code-commit",
    CreateEvent: "fa-plus-circle",
    IssuesEvent: "fa-circle-exclamation",
    ReleaseEvent: "fa-tag",
    PullRequestEvent: "fa-code-pull-request",
    WatchEvent: "fa-star",
    ForkEvent: "fa-code-fork",
  };

  return (
    <div>
      {/* Actions */}
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm" style={{ color: "var(--text-muted)" }}>
          {initialLoading ? "Loading..." : `${repos.length} repositories`}
        </p>
        <button
          onClick={() => switchRepo(activeRepo)}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium transition-all"
          style={{
            background: "var(--accent)",
            color: "var(--accent-contrast)",
            opacity: loading ? 0.7 : 1,
          }}
        >
          <Icon name={loading ? "spinner" : "rotate"} className={loading ? "animate-spin" : undefined} />
          {loading ? "Loading..." : "Refresh"}
        </button>
      </div>

      {/* Repo Tabs */}
      {repos.length > 0 && (
        <div
          className="flex gap-1.5 mb-6 overflow-x-auto pb-2 scrollbar-thin"
          style={{ scrollbarWidth: "thin" }}
        >
          <button
            onClick={() => switchRepo(null)}
            className="flex-shrink-0 px-4 py-2 rounded-full text-xs font-medium transition-all"
            style={{
              background: activeRepo === null
                ? "var(--accent)"
                : "var(--bg-card)",
              color: activeRepo === null ? "var(--accent-contrast)" : "var(--text-secondary)",
              border: activeRepo === null ? "none" : "1px solid var(--border-color)",
            }}
          >
            <Icon name="layer-group" className="mr-1.5" />
            All
          </button>
          {repos.map((r: any) => (
            <button
              key={r.fullName}
              onClick={() => switchRepo(r.fullName)}
              className="flex-shrink-0 flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium transition-all"
              style={{
                background: activeRepo === r.fullName
                  ? "var(--accent)"
                  : "var(--bg-card)",
                color: activeRepo === r.fullName ? "var(--accent-contrast)" : "var(--text-secondary)",
                border: activeRepo === r.fullName ? "none" : "1px solid var(--border-color)",
              }}
            >
              <Icon name="folder" />
              {r.name}
            </button>
          ))}
        </div>
      )}

      {/* Error */}
      {error && (
        <div
          className="p-5 rounded-[4px] border mb-6 flex items-start gap-4"
          style={{
            background: "var(--danger-soft)",
            borderColor: "var(--danger)",
          }}
        >
          <div
            className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5"
            style={{ background: "var(--danger-soft)", color: "var(--accent-pink)" }}
          >
            <Icon name="triangle-exclamation" />
          </div>
          <div>
            <p className="text-sm font-semibold mb-1" style={{ color: "var(--accent-pink)" }}>
              GitHub API Error
            </p>
            <p className="text-xs" style={{ color: "var(--text-secondary)" }}>{error}</p>
            <button
              onClick={() => switchRepo(activeRepo)}
              className="mt-3 px-4 py-1.5 rounded-full text-xs font-medium transition-all"
              style={{
                background: "var(--accent)",
                color: "var(--accent-contrast)",
              }}
            >
              Try again
            </button>
          </div>
        </div>
      )}

      {/* Loading */}
      {loading && logs.length === 0 && (
        <div className="flex items-center justify-center py-16 gap-2 text-sm" style={{ color: "var(--text-muted)" }}>
          <Icon name="spinner" className="animate-spin" />
          Loading activity...
        </div>
      )}

      {/* Logs */}
      {logs.length > 0 && (
        <div className="space-y-2">
          {logs.map((log: any) => (
            <a
              key={log.id}
              href={log.url}
              target="_blank"
              rel="noopener"
              className="flex items-start gap-4 p-4 rounded-[3px] border transition-colors hover:border-[var(--line-strong)]"
              style={{ background: "var(--bg-card)", borderColor: "var(--border-color)" }}
            >
              {/* Event icon */}
              <div
                className="w-10 h-10 rounded-[3px] flex items-center justify-center flex-shrink-0 text-sm"
                style={{
                  background: log.type === "PushEvent"
                    ? "var(--success-soft)"
                    : log.type === "IssuesEvent"
                    ? "var(--danger-soft)"
                    : log.type === "ReleaseEvent"
                    ? "rgba(139,92,246,0.12)"
                    : log.type === "CreateEvent"
                    ? "rgba(59,130,246,0.12)"
                    : "var(--bg-primary)",
                  color: log.type === "PushEvent"
                    ? "var(--accent-green)"
                    : log.type === "IssuesEvent"
                    ? "var(--accent-pink)"
                    : log.type === "ReleaseEvent"
                    ? "var(--accent-purple)"
                    : log.type === "CreateEvent"
                    ? "var(--accent-blue)"
                    : "var(--text-muted)",
                }}
              >
                <Icon name={repoIcons[log.type] || "fa-code"} />
              </div>

              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm mb-0.5">{log.title}</p>
                {log.description && (
                  <p
                    className={`text-xs ${log.commitCount > 1 ? "line-clamp-2" : "truncate"}`}
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {log.commitCount > 1 && (
                      <span
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium mr-1.5"
                        style={{ background: "var(--success-soft)", color: "var(--accent-green)" }}
                      >
                        <Icon name="code-commit" />
                        {log.commitCount}
                      </span>
                    )}
                    {log.description}
                  </p>
                )}
                <p className="text-xs mt-1.5 flex items-center gap-2" style={{ color: "var(--text-muted)" }}>
                  <span className="flex items-center gap-1">
                    <Icon name="calendar" />
                    {new Date(log.createdAt).toLocaleDateString("en-US")}
                  </span>
                  <span>·</span>
                  <span className="flex items-center gap-1">
                    <Icon name="folder" />
                    {log.repo?.split("/")[1] || log.repo}
                  </span>
                </p>
              </div>

              <Icon name="arrow-up-right-from-square" className="text-xs mt-2 flex-shrink-0" style={{ color: "var(--text-muted)" }} />
            </a>
          ))}
        </div>
      )}

      {/* Page indicator + Load More */}
      {logs.length > 0 && (
        <div className="text-center mt-6">
          {page > 1 && (
            <p className="text-xs mb-3" style={{ color: "var(--text-muted)" }}>
              Loaded page {page}
            </p>
          )}
          {hasMore && (
            <button
              onClick={loadMore}
              disabled={loadingMore}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-semibold transition-all disabled:opacity-50"
              style={{
                background: "var(--bg-card)",
                color: "var(--text-secondary)",
                border: "1px solid var(--border-color)",
              }}
            >
              {loadingMore ? (
                <><Icon name="spinner" className="animate-spin" /> Loading...</>
              ) : (
                <><Icon name="chevron-down" /> Next page</>
              )}
            </button>
          )}
        </div>
      )}

      {/* Empty state */}
      {!loading && !error && logs.length === 0 && !initialLoading && (
        <div
          className="p-10 rounded-[4px] border text-center"
          style={{ background: "var(--bg-card)", borderColor: "var(--border-color)" }}
        >
          <div
            className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl"
            style={{ background: "var(--accent-soft)", color: "var(--accent-cyan)" }}
          >
            <Icon name="code-branch" />
          </div>
          <p style={{ color: "var(--text-muted)" }}>No GitHub activity</p>
          <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>
            In the last 90 days
          </p>
        </div>
      )}
    </div>
  );
}
