"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import {
  MAX_PRIORITY,
  MAX_SUFFIX_LENGTH,
  MIN_PRIORITY,
  PERMISSION_GROUPS,
  PERMISSIONS,
  type Permission,
} from "@/lib/permissions";

export type EditorUser = {
  id: string;
  name: string | null;
  username: string | null;
  email: string | null;
  image: string | null;
  role: string;
  suffix: string;
  suffixColor: string;
  priority: number;
  permissions: string[];
  permissionsCustomized: boolean;
  _count?: { news: number };
};

export type ActorUser = {
  id: string;
  name: string | null;
  role: string;
  suffix: string;
  suffixColor: string;
  priority: number;
  permissions: string[];
  permissionsCustomized: boolean;
};

export default function PermissionEditor({
  target,
  actor,
  onClose,
  onSaved,
}: {
  target: EditorUser;
  actor: ActorUser;
  onClose: () => void;
  onSaved: (updated: EditorUser) => void;
}) {
  const [permissions, setPermissions] = useState<Set<string>>(
    () => new Set(target.permissions.filter((p) => (PERMISSIONS as readonly string[]).includes(p))),
  );
  const [suffix, setSuffix] = useState(target.suffix);
  const [suffixColor, setSuffixColor] = useState(
    /^#[0-9a-fA-F]{6}$/.test(target.suffixColor) ? target.suffixColor : "#1f47c5",
  );
  const [priority, setPriority] = useState(String(target.priority));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const actorPerms = new Set(actor.permissions);
  const canEditPermissions = actorPerms.has("users.field.permissions");
  const canEditSuffix = actorPerms.has("users.field.suffix");
  const canEditPriority = actorPerms.has("users.field.priority");

  const isSelf = target.id === actor.id;
  const isOwner = target.role === "owner" || target.suffix.toLowerCase() === "owner";
  const selfLockoutRisk =
    isSelf &&
    ((canEditPermissions &&
      !permissions.has("users.field.permissions")) ||
      !permissions.has("users.edit.self"));

  const toggle = (key: Permission) => {
    setPermissions((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const setGroup = (keys: Permission[], value: boolean) => {
    setPermissions((prev) => {
      const next = new Set(prev);
      for (const key of keys) {
        if (value) next.add(key);
        else next.delete(key);
      }
      return next;
    });
  };

  const save = async () => {
    setError(null);
    const priorityNumber = Number(priority);
    if (!Number.isInteger(priorityNumber) || priorityNumber < MIN_PRIORITY || priorityNumber > MAX_PRIORITY) {
      setError(`Priority must be a whole number between ${MIN_PRIORITY} and ${MAX_PRIORITY}.`);
      return;
    }
    if (suffix.trim().length > MAX_SUFFIX_LENGTH) {
      setError(`Suffix can be at most ${MAX_SUFFIX_LENGTH} characters.`);
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: target.id,
          permissions: Array.from(permissions),
          suffix: suffix.trim(),
          suffixColor,
          priority: priorityNumber,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data?.error === "string" ? data.error : "Could not save permissions");
        return;
      }
      onSaved(data as EditorUser);
    } catch {
      setError("Could not save permissions. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center p-4"
      style={{ background: "rgba(8, 10, 18, 0.66)", backdropFilter: "blur(6px)" }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="permission-editor-title"
        className="w-full rounded-[4px] border flex flex-col"
        style={{
          maxWidth: "760px",
          maxHeight: "90vh",
          background: "var(--bg-card)",
          borderColor: "var(--border-color)",
        }}
      >
        {/* Header */}
        <div
          className="flex items-start justify-between gap-4 p-6 border-b"
          style={{ borderColor: "var(--border-color)" }}
        >
          <div className="min-w-0">
            <p className="eyebrow mb-1">Permission editor</p>
            <h2 id="permission-editor-title" className="text-lg font-bold truncate">
              {target.name || target.email || target.id}
            </h2>
            <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>
              {target.email || "No email"} ·{" "}
              <span className="mono">Priority {target.priority}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="btn btn-ghost btn-icon"
            aria-label="Close permission editor"
          >
            <Icon name="x" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex flex-col gap-5">
          {(isOwner || isSelf) && (
            <div
              className="rounded-[3px] border p-4 text-sm flex items-start gap-3"
              style={{
                background: "var(--warning-soft)",
                borderColor: "var(--warning)",
                color: "var(--text)",
              }}
            >
              <Icon name="alert-triangle" className="mt-0.5 shrink-0" style={{ color: "var(--warning)" }} />
              <div>
                <p className="font-semibold" style={{ color: "var(--warning)" }}>
                  Be careful — you can lose access
                </p>
                <p className="text-xs mt-1" style={{ color: "var(--text-secondary)" }}>
                  {isSelf
                    ? "You are editing your own permissions. Removing your user-editing or admin-panel permissions can lock you out of this editor and the admin panel."
                    : "You are editing an Owner account. Removing its permissions can lock the owner out of the admin panel."}
                  {selfLockoutRisk
                    ? " With the current selection you will no longer be able to edit your own permissions after saving."
                    : ""}
                </p>
              </div>
            </div>
          )}

          {error && (
            <div
              className="text-xs p-3 rounded-[3px]"
              style={{
                background: "var(--danger-soft)",
                color: "var(--danger)",
                border: "1px solid var(--danger)",
              }}
            >
              <Icon name="alert-circle" className="mr-2" />
              {error}
            </div>
          )}

          {/* Suffix, color, priority */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="pe-suffix" className="label">
                Suffix (max {MAX_SUFFIX_LENGTH})
              </label>
              <input
                id="pe-suffix"
                type="text"
                className="field"
                value={suffix}
                maxLength={MAX_SUFFIX_LENGTH}
                disabled={!canEditSuffix}
                onChange={(event) => setSuffix(event.target.value.slice(0, MAX_SUFFIX_LENGTH))}
                placeholder="e.g. Owner"
              />
              <p className="text-[11px] mt-1" style={{ color: "var(--text-muted)" }}>
                {suffix.length}/{MAX_SUFFIX_LENGTH} chars
              </p>
            </div>
            <div>
              <label htmlFor="pe-color" className="label">
                Frame color (HEX)
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="pe-color-picker"
                  type="color"
                  aria-label="Pick frame color"
                  value={/^#[0-9a-fA-F]{6}$/.test(suffixColor) ? suffixColor : "#1f47c5"}
                  disabled={!canEditSuffix}
                  onChange={(event) => setSuffixColor(event.target.value)}
                  className="h-10 w-11 rounded-[3px] border cursor-pointer shrink-0"
                  style={{ borderColor: "var(--border-color)", background: "var(--code-bg)" }}
                />
                <input
                  id="pe-color"
                  type="text"
                  className="field mono"
                  value={suffixColor}
                  disabled={!canEditSuffix}
                  onChange={(event) => {
                    const value = event.target.value;
                    setSuffixColor(value);
                  }}
                  placeholder="#1f47c5"
                />
              </div>
              <p className="text-[11px] mt-1" style={{ color: "var(--text-muted)" }}>
                Preview:{" "}
                <span
                  className="inline-block px-1.5 rounded-[2px] border text-[11px] font-semibold mono"
                  style={{
                    color: /^#[0-9a-fA-F]{6}$/.test(suffixColor) ? suffixColor : "var(--text-muted)",
                    borderColor: /^#[0-9a-fA-F]{6}$/.test(suffixColor) ? suffixColor : "var(--line)",
                  }}
                >
                  {suffix || "No suffix"}
                </span>
              </p>
            </div>
            <div>
              <label htmlFor="pe-priority" className="label">
                Priority ({MIN_PRIORITY}–{MAX_PRIORITY})
              </label>
              <input
                id="pe-priority"
                type="number"
                min={MIN_PRIORITY}
                max={MAX_PRIORITY}
                step={1}
                className="field mono"
                value={priority}
                disabled={!canEditPriority}
                onChange={(event) => setPriority(event.target.value)}
              />
              <p className="text-[11px] mt-1" style={{ color: "var(--text-muted)" }}>
                Less = more priority
              </p>
            </div>
          </div>

          {(!canEditSuffix || !canEditPriority) && (
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              <Icon name="lock" className="mr-1.5" />
              Disabled fields need {!canEditSuffix ? "users.field.suffix" : ""}
              {!canEditSuffix && !canEditPriority ? " and " : ""}
              {!canEditPriority ? "users.field.priority" : ""}.
            </p>
          )}

          {/* Permissions */}
          <div>
            <div className="flex items-center justify-between gap-3 mb-3">
              <div>
                <h3 className="text-sm font-bold">Permissions</h3>
                <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                  Any enabled permission grants admin-panel access. Each area checks its own
                  permission.
                </p>
              </div>
              {canEditPermissions && (
                <div className="flex gap-2 shrink-0">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setPermissions(new Set(ALL_PERMISSION_KEYS))}
                  >
                    Select all
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setPermissions(new Set())}
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>
            {!canEditPermissions && (
              <p className="text-xs mb-3" style={{ color: "var(--warning)" }}>
                <Icon name="lock" className="mr-1.5" />
                You need <code className="mono">users.field.permissions</code> to change these
                checkboxes.
              </p>
            )}
            <div className="flex flex-col gap-3">
              {PERMISSION_GROUPS.map((group) => {
                const keys = group.items.map((item) => item.key);
                const allChecked = keys.every((key) => permissions.has(key));
                const someChecked = keys.some((key) => permissions.has(key));
                return (
                  <div
                    key={group.id}
                    className="rounded-[3px] border p-4"
                    style={{ background: "var(--code-bg)", borderColor: "var(--border-color)" }}
                  >
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div className="flex items-start gap-2 min-w-0">
                        <Icon name={group.icon} className="mt-0.5 shrink-0" style={{ color: "var(--accent-cyan)" }} />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold">{group.label}</p>
                          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                            {group.description}
                          </p>
                        </div>
                      </div>
                      {canEditPermissions && (
                        <button
                          type="button"
                          onClick={() => setGroup(keys, !allChecked)}
                          className="text-[11px] font-semibold px-2.5 py-1 rounded-[3px] border shrink-0 cursor-pointer"
                          style={{
                            borderColor: "var(--border-color)",
                            color: "var(--text-secondary)",
                            background: "transparent",
                          }}
                        >
                          {allChecked ? "Clear group" : someChecked ? "Select all" : "Select all"}
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3">
                      {group.items.map((item) => (
                        <label
                          key={item.key}
                          className="flex items-start gap-2.5 text-xs cursor-pointer"
                          style={{
                            opacity: canEditPermissions ? 1 : 0.65,
                            cursor: canEditPermissions ? "pointer" : "not-allowed",
                          }}
                          title={item.key}
                        >
                          <input
                            type="checkbox"
                            checked={permissions.has(item.key)}
                            disabled={!canEditPermissions}
                            onChange={() => toggle(item.key)}
                            className="mt-0.5"
                          />
                          <span className="min-w-0">
                            <span className="font-semibold">{item.label}</span>
                            <span className="block" style={{ color: "var(--text-muted)" }}>
                              {item.description}
                            </span>
                            <code className="mono text-[10px]" style={{ color: "var(--text-muted)" }}>
                              {item.key}
                            </code>
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div
          className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 p-5 border-t"
          style={{ borderColor: "var(--border-color)" }}
        >
          <p className="text-[11px] mono sm:mr-auto" style={{ color: "var(--text-muted)" }}>
            {permissions.size} of {PERMISSIONS.length} permissions selected
          </p>
          <button type="button" onClick={onClose} disabled={saving} className="btn btn-ghost">
            Cancel
          </button>
          <button type="button" onClick={save} disabled={saving} className="btn btn-primary">
            <Icon name={saving ? "spinner" : "save"} className={saving ? "animate-spin" : undefined} />
            {saving ? "Saving..." : "Save changes"}
          </button>
        </div>
      </div>
    </div>
  );
}

const ALL_PERMISSION_KEYS: Permission[] = [...PERMISSIONS];
