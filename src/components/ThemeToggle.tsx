"use client";

import { useEffect, useState } from "react";

export type ThemeMode = "dark" | "system" | "light";

const STORAGE_KEY = "theme-mode";
const CHANGE_EVENT = "theme-mode-change";
const ORDER: ThemeMode[] = ["dark", "system", "light"];

const LABELS: Record<ThemeMode, string> = {
  dark: "Dark",
  system: "Match system",
  light: "Light",
};

/* Material Design icon paths (filled Material Icons). */
const ICON_PATHS: Record<ThemeMode, string> = {
  dark: "M12 3c-4.97 0-9 4.03-9 9s4.03 9 9 9 9-4.03 9-9c0-.46-.04-.92-.1-1.36-.98 1.37-2.58 2.26-4.4 2.26-2.98 0-5.4-2.42-5.4-5.4 0-1.81.89-3.42 2.26-4.4-.44-.06-.9-.1-1.36-.1z",
  system:
    "M12 22c5.52 0 10-4.48 10-10S17.52 2 12 2 2 6.48 2 12s4.48 10 10 10zm1-17.93c3.94.49 7 3.85 7 7.93s-3.05 7.44-7 7.93V4.07z",
  light:
    "M12 7c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5zM2 13h2c.55 0 1-.45 1-1s-.45-1-1-1H2c-.55 0-1 .45-1 1s.45 1 1 1zm18 0h2c.55 0 1-.45 1-1s-.45-1-1-1h-2c-.55 0-1 .45-1 1s.45 1 1 1zM11 2v2c0 .55.45 1 1 1s1-.45 1-1V2c0-.55-.45-1-1-1s-1 .45-1 1zm0 18v2c0 .55.45 1 1 1s1-.45 1-1v-2c0-.55-.45-1-1-1s-1 .45-1 1zM5.99 4.58c-.39-.39-1.03-.39-1.41 0-.39.39-.39 1.03 0 1.41l1.06 1.06c.39.39 1.03.39 1.41 0s.39-1.03 0-1.41L5.99 4.58zm12.37 12.37c-.39-.39-1.03-.39-1.41 0-.39.39-.39 1.03 0 1.41l1.06 1.06c.39.39 1.03.39 1.41 0 .39-.39.39-1.03 0-1.41l-1.06-1.06zm1.06-10.96c.39-.39.39-1.03 0-1.41-.39-.39-1.03-.39-1.41 0l-1.06 1.06c-.39.39-.39 1.03 0 1.41s1.03.39 1.41 0l1.06-1.06zM7.05 18.36c.39-.39.39-1.03 0-1.41-.39-.39-1.03-.39-1.41 0l-1.06 1.06c-.39.39-.39 1.03 0 1.41s1.03.39 1.41 0l1.06-1.06z",
};

function isMode(value: string | null): value is ThemeMode {
  return value === "dark" || value === "system" || value === "light";
}

export function getStoredMode(): ThemeMode {
  if (typeof window === "undefined") return "dark";
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return isMode(saved) ? saved : "dark";
  } catch {
    return "dark";
  }
}

function resolveMode(mode: ThemeMode): "dark" | "light" {
  if (mode !== "system") return mode;
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function applyMode(mode: ThemeMode) {
  const resolved = resolveMode(mode);
  const root = document.documentElement;
  root.setAttribute("data-theme", resolved);
  root.setAttribute("data-theme-mode", mode);
  root.style.colorScheme = resolved;
  window.dispatchEvent(new CustomEvent<ThemeMode>(CHANGE_EVENT, { detail: mode }));
}

export function setMode(mode: ThemeMode) {
  try {
    window.localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    /* Storage can be unavailable (private mode); theme still applies for this page. */
  }
  applyMode(mode);
}

export default function ThemeToggle({ className = "" }: { className?: string }) {
  const [mode, setLocalMode] = useState<ThemeMode>("dark");

  useEffect(() => {
    setLocalMode(getStoredMode());

    const onThemeChange = (event: Event) => {
      setLocalMode((event as CustomEvent<ThemeMode>).detail);
    };
    window.addEventListener(CHANGE_EVENT, onThemeChange);
    return () => window.removeEventListener(CHANGE_EVENT, onThemeChange);
  }, []);

  useEffect(() => {
    if (mode !== "system") return;
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = () => applyMode("system");
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [mode]);

  const next = ORDER[(ORDER.indexOf(mode) + 1) % ORDER.length];
  const label = `Theme: ${LABELS[mode]}. Switch to ${LABELS[next].toLowerCase()}.`;

  return (
    <button
      type="button"
      onClick={() => setMode(next)}
      aria-label={label}
      title={label}
      className={`inline-flex items-center justify-center rounded-full border transition-all hover:scale-105 ${className}`}
      style={{
        width: 38,
        height: 38,
        borderColor: "var(--border-color)",
        background: "var(--bg-card)",
        color: "var(--text-secondary)",
      }}
    >
      <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
        <path d={ICON_PATHS[mode]} />
      </svg>
    </button>
  );
}
