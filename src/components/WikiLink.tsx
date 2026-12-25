"use client";

import { useEffect, useId, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Icon from "@/components/Icon";

const AUTO_CLOSE_SECONDS = 30;

/**
 * Link rendered inside Markdown wiki articles.
 * - Always opens in the current tab (never a new tab).
 * - Asks for confirmation in a modal window (like the wiki delete dialog)
 *   before navigating; the dialog closes itself after 30 seconds.
 * - In-page anchors (same article + hash) scroll without a confirmation.
 */
export default function WikiLink({
  href,
  title,
  className,
  style,
  children,
}: {
  href: string;
  title?: string;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [autoCloseIn, setAutoCloseIn] = useState(AUTO_CLOSE_SECONDS);
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    setAutoCloseIn(AUTO_CLOSE_SECONDS);
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil(AUTO_CLOSE_SECONDS - (Date.now() - startedAt) / 1000));
      setAutoCloseIn(remaining);
      if (remaining <= 0) {
        window.clearInterval(timer);
        setOpen(false);
      }
    }, 200);
    return () => window.clearInterval(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  // In-page anchors ("#section", or the same wiki path with a hash) are part of
  // the current article: scroll to the heading instead of asking to navigate.
  const isSamePageAnchor = () => {
    const trimmed = href.trim();
    if (trimmed.startsWith("#")) return true;
    try {
      const url = new URL(trimmed, window.location.href);
      const current = new URL(window.location.href);
      return (
        Boolean(url.hash) &&
        url.origin === current.origin &&
        url.pathname === current.pathname &&
        url.search === current.search
      );
    } catch {
      return false;
    }
  };

  const scrollToAnchor = () => {
    const trimmed = href.trim();
    const hashIndex = trimmed.indexOf("#");
    if (hashIndex < 0) return;
    const rawId = trimmed.slice(hashIndex + 1);
    let id = rawId;
    try {
      id = decodeURIComponent(rawId);
    } catch {
      // Keep the raw id if it is not valid percent-encoding.
    }
    if (!id) return;
    const target =
      document.getElementById(id) ?? document.getElementsByName(id)[0] ?? null;
    if (!target) return;
    if (window.location.hash !== `#${rawId}`) {
      window.history.pushState(null, "", `#${rawId}`);
    }
    target.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (isSamePageAnchor()) {
      event.preventDefault();
      scrollToAnchor();
      return;
    }
    event.preventDefault();
    setOpen(true);
  };

  const confirm = () => {
    setOpen(false);
    window.location.assign(href);
  };

  return (
    <>
      <a
        href={href}
        title={title}
        className={className}
        style={style}
        onClick={handleClick}
        onAuxClick={(event) => {
          if (isSamePageAnchor()) return;
          event.preventDefault();
          if (event.button === 1) setOpen(true);
        }}
      >
        {children}
      </a>

      {open && createPortal(
        <div
          className="fixed inset-0 z-[150] flex items-center justify-center p-4"
          style={{ background: "rgba(8, 10, 18, 0.66)", backdropFilter: "blur(6px)" }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={titleId}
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
                style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
              >
                <Icon name="link" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 id={titleId} className="text-lg font-bold">
                  Open link in this tab?
                </h2>
                <p className="text-sm mt-1.5" style={{ color: "var(--text-secondary)" }}>
                  You are about to navigate away from the current page in this tab.
                </p>
              </div>
            </div>

            <div
              className="mb-5 rounded-[3px] border p-3.5 text-sm break-all"
              style={{ background: "var(--accent-soft)", borderColor: "var(--accent)", color: "var(--text)" }}
            >
              {href}
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
              <button type="button" onClick={() => setOpen(false)} className="btn btn-ghost">
                Cancel
              </button>
              <button type="button" onClick={confirm} className="btn btn-primary">
                <Icon name="external-link" />
                Open link
              </button>
            </div>

            <p className="mt-4 text-[11px] mono text-right" style={{ color: "var(--text-muted)" }}>
              Closes automatically in {autoCloseIn}s
            </p>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
