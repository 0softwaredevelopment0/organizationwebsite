"use client";

import { useEffect, useRef, useState } from "react";
import Icon from "@/components/Icon";

const CONFIRM_DELAY_SECONDS = 2;
const AUTO_CLOSE_SECONDS = 30;

/**
 * Custom confirmation window used for wiki deletions/resets.
 * - Cancel is available immediately.
 * - Confirm becomes available 2 seconds after the dialog opens.
 * - The dialog closes itself after 30 seconds if nothing is pressed.
 */
export default function ConfirmModal({
  title,
  message,
  details = [],
  confirmLabel = "Delete",
  confirmIcon = "trash",
  busy = false,
  onConfirm,
  onCancel,
}: {
  title: string;
  message: string;
  details?: string[];
  confirmLabel?: string;
  confirmIcon?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const [confirmIn, setConfirmIn] = useState(CONFIRM_DELAY_SECONDS);
  const [autoCloseIn, setAutoCloseIn] = useState(AUTO_CLOSE_SECONDS);
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;

  useEffect(() => {
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      const elapsed = (Date.now() - startedAt) / 1000;
      setConfirmIn(Math.max(0, Math.ceil(CONFIRM_DELAY_SECONDS - elapsed)));
      const remaining = Math.max(0, Math.ceil(AUTO_CLOSE_SECONDS - elapsed));
      setAutoCloseIn(remaining);
      if (remaining <= 0) {
        window.clearInterval(timer);
        if (!busyRef.current) onCancelRef.current();
      }
    }, 200);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busyRef.current) onCancelRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const disabled = confirmIn > 0 || busy;

  return (
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center p-4"
      style={{ background: "rgba(8, 10, 18, 0.66)", backdropFilter: "blur(6px)" }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="wiki-confirm-title"
        className="w-full rounded-[4px] border p-6 sm:p-7"
        style={{
          maxWidth: "500px",
          background: "var(--bg-card)",
          borderColor: "var(--border-color)",
        }}
      >
        <div className="flex items-start gap-4 mb-5">
          <div
            className="w-12 h-12 rounded-[4px] flex items-center justify-center shrink-0 text-lg"
            style={{ background: "var(--danger-soft)", color: "var(--danger)" }}
          >
            <Icon name="alert-triangle" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="wiki-confirm-title" className="text-lg font-bold">
              {title}
            </h2>
            <p className="text-sm mt-1.5" style={{ color: "var(--text-secondary)" }}>
              {message}
            </p>
          </div>
        </div>

        {details.length > 0 && (
          <ul
            className="mb-5 rounded-[3px] border p-3.5 text-sm space-y-1.5"
            style={{ background: "var(--danger-soft)", borderColor: "var(--danger)", color: "var(--text)" }}
          >
            {details.map((line) => (
              <li key={line} className="flex items-start gap-2">
                <Icon name="alert-circle" className="mt-0.5" style={{ color: "var(--danger)" }} />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="btn btn-ghost"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={disabled}
            className="btn btn-danger"
            title={confirmIn > 0 ? `Available in ${confirmIn}s` : undefined}
          >
            <Icon name={busy ? "spinner" : confirmIcon} className={busy ? "animate-spin" : undefined} />
            {busy ? "Working..." : confirmIn > 0 ? `${confirmLabel} (${confirmIn}s)` : confirmLabel}
          </button>
        </div>

        <p className="mt-4 text-[11px] mono text-right" style={{ color: "var(--text-muted)" }}>
          Closes automatically in {autoCloseIn}s
        </p>
      </div>
    </div>
  );
}
