"use client";

import { useEffect, useRef, useState } from "react";
import { startAuthentication } from "@simplewebauthn/browser";

export type SensitiveResult = {
  error: string | null;
  /** the server refused because the 15-minute elevation is missing/expired */
  stepUpRequired?: boolean;
};

type Methods = {
  passkey: boolean;
  password: boolean;
  totp: boolean;
};

type Stage = "confirm" | "verify" | "working";

/**
 * Dialog for every sensitive account change.
 *
 * Stage 1 asks for confirmation (replacing `window.confirm`). When the user
 * continues, the dialog first tries to promote a fresh sign-in to a 15-minute
 * elevation; if that is not possible it offers the remaining proofs: a
 * passkey, the sign-in password, an authenticator code, or signing in again.
 * Only an elevated caller can run the action.
 */
export default function StepUpDialog({
  title,
  message,
  confirmLabel,
  danger = false,
  methods,
  onRun,
  onClose,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  methods: Methods;
  onRun: () => Promise<SensitiveResult>;
  onClose: () => void;
}) {
  const [stage, setStage] = useState<Stage>("confirm");
  const [method, setMethod] = useState<"password" | "totp" | null>(null);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);

  const hasAnyMethod = methods.passkey || methods.password || methods.totp;

  useEffect(() => {
    confirmRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && stage !== "working") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, stage]);

  useEffect(() => {
    if (stage === "verify" && method === "password") passwordRef.current?.focus();
    if (stage === "verify" && method === "totp") codeRef.current?.focus();
  }, [stage, method]);

  async function runAction() {
    const result = await onRun();
    if (!result.error) {
      onClose();
      return;
    }
    if (result.stepUpRequired) {
      setError(null);
      setStage("verify");
      return;
    }
    setError(result.error);
    setStage(method ? "verify" : "confirm");
  }

  async function begin() {
    setError(null);
    setStage("working");
    try {
      const claim = await fetch("/api/stepup/claim", { method: "POST" });
      if (claim.ok) {
        await runAction();
        return;
      }
      if (claim.status === 401) {
        setError("Your session has expired. Sign in again to continue.");
        setStage("verify");
        return;
      }
      // 403 — the last sign-in is older than 15 minutes, ask for a proof.
      setStage("verify");
    } catch {
      setError("Could not verify your session. Please try again.");
      setStage("verify");
    }
  }

  async function verifyPasskey() {
    setError(null);
    setMethod(null);
    setStage("working");
    try {
      const optionsResponse = await fetch("/api/stepup/passkey/options", { method: "POST" });
      const options = await optionsResponse.json().catch(() => ({}));
      if (!optionsResponse.ok) {
        setError(options?.error || "Could not start passkey verification.");
        setStage("verify");
        return;
      }
      const assertion = await startAuthentication({ optionsJSON: options });
      const verifyResponse = await fetch("/api/stepup/passkey/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ response: assertion }),
      });
      if (!verifyResponse.ok) {
        const data = await verifyResponse.json().catch(() => ({}));
        setError(data?.error || "Passkey verification failed. Please try again.");
        setStage("verify");
        return;
      }
      await runAction();
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      setError(
        name === "NotAllowedError" || name === "AbortError"
          ? "Passkey verification was cancelled."
          : "Passkey verification failed. Please try again.",
      );
      setStage("verify");
    }
  }

  async function verifyPassword(event: React.FormEvent) {
    event.preventDefault();
    if (!password) {
      setError("Enter your sign-in password.");
      return;
    }
    setError(null);
    setStage("working");
    try {
      const response = await fetch("/api/stepup/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        setError(data?.error || "Incorrect password. Try again.");
        setStage("verify");
        passwordRef.current?.focus();
        return;
      }
      setPassword("");
      await runAction();
    } catch {
      setError("Could not verify the password. Please try again.");
      setStage("verify");
    }
  }

  async function verifyTotp(event: React.FormEvent) {
    event.preventDefault();
    if (!code.trim()) {
      setError("Enter the 6-digit code from your authenticator app.");
      return;
    }
    setError(null);
    setStage("working");
    try {
      const response = await fetch("/api/stepup/totp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code.trim() }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        setError(data?.error || "That code is not valid. Please try again.");
        setStage("verify");
        codeRef.current?.focus();
        return;
      }
      setCode("");
      await runAction();
    } catch {
      setError("Could not verify the code. Please try again.");
      setStage("verify");
    }
  }

  const inputStyle = {
    background: "var(--code-bg)",
    borderColor: "var(--border-color)",
    color: "var(--text-primary)",
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4"
      style={{ background: "rgba(8, 10, 18, 0.66)", backdropFilter: "blur(6px)" }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && stage !== "working") onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="stepup-dialog-title"
        className="w-full rounded-3xl border p-7 sm:p-8"
        style={{
          maxWidth: "460px",
          background: "var(--bg-card)",
          borderColor: "var(--border-color)",
          boxShadow: "0 30px 90px rgba(0,0,0,0.45)",
        }}
      >
        <div className="flex items-start gap-4 mb-5">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 text-lg"
            style={{
              background: danger ? "rgba(236,72,153,0.12)" : "rgba(0,212,255,0.12)",
              color: danger ? "var(--accent-pink)" : "var(--accent-cyan)",
            }}
          >
            <i className={`fa-solid ${danger ? "fa-triangle-exclamation" : "fa-shield-halved"}`}></i>
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="stepup-dialog-title" className="text-lg font-bold">
              {title}
            </h2>
            <p className="text-sm mt-1" style={{ color: "var(--text-muted)" }}>
              {message}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={stage === "working"}
            aria-label="Close dialog"
            className="shrink-0 w-8 h-8 rounded-full flex items-center justify-center disabled:opacity-40"
            style={{ color: "var(--text-muted)", background: "var(--code-bg)" }}
          >
            <i className="fa-solid fa-xmark"></i>
          </button>
        </div>

        {error && (
          <div
            className="text-xs p-3 rounded-xl mb-4"
            style={{
              background: "rgba(236,72,153,0.1)",
              color: "var(--accent-pink)",
              border: "1px solid rgba(236,72,153,0.2)",
            }}
          >
            <i className="fa-solid fa-triangle-exclamation mr-2"></i>
            {error}
          </div>
        )}

        {stage === "confirm" && (
          <div className="flex flex-col sm:flex-row gap-3 sm:justify-end mt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-2xl text-sm font-medium"
              style={{ color: "var(--text-muted)", border: "1px solid var(--border-color)" }}
            >
              Cancel
            </button>
            <button
              ref={confirmRef}
              type="button"
              onClick={begin}
              className="px-5 py-2.5 rounded-2xl text-sm font-semibold transition-all hover:scale-[1.02] active:scale-95"
              style={
                danger
                  ? { color: "var(--accent-pink)", border: "1px solid rgba(236,72,153,0.35)" }
                  : {
                      background: "linear-gradient(135deg, var(--accent-cyan), var(--accent-purple))",
                      color: "#fff",
                    }
              }
            >
              {confirmLabel}
            </button>
          </div>
        )}

        {stage === "working" && (
          <div
            className="flex items-center gap-3 text-sm px-4 py-3.5 rounded-2xl"
            style={{ background: "var(--code-bg)", color: "var(--text-secondary)" }}
          >
            <i className="fa-solid fa-spinner fa-spin" style={{ color: "var(--accent-cyan)" }}></i>
            Waiting for verification...
          </div>
        )}

        {stage === "verify" && (
          <div className="flex flex-col gap-3">
            <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
              Verify it&apos;s you
            </p>

            {methods.passkey && (
              <button
                type="button"
                onClick={verifyPasskey}
                className="flex items-center gap-3 w-full px-4 py-3 rounded-2xl border text-sm font-semibold transition-colors hover:opacity-90"
                style={{ borderColor: "rgba(0,212,255,0.3)", color: "var(--accent-cyan)" }}
              >
                <i className="fa-solid fa-fingerprint"></i>
                Use a passkey
                <i className="fa-solid fa-chevron-right ml-auto text-xs"></i>
              </button>
            )}

            {methods.password && (
              method === "password" ? (
                <form onSubmit={verifyPassword} className="flex flex-col gap-2 p-3 rounded-2xl" style={{ background: "var(--code-bg)" }}>
                  <input
                    ref={passwordRef}
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Sign-in password"
                    aria-label="Sign-in password"
                    className="w-full px-4 py-2.5 rounded-xl border text-sm outline-none"
                    style={inputStyle}
                  />
                  <div className="flex gap-2 justify-end">
                    <button type="button" onClick={() => { setMethod(null); setError(null); setPassword(""); }} className="px-3 py-2 rounded-xl text-xs font-medium" style={{ color: "var(--text-muted)" }}>
                      Back
                    </button>
                    <button type="submit" className="px-4 py-2 rounded-xl text-xs font-semibold" style={{ background: "linear-gradient(135deg, var(--accent-cyan), var(--accent-purple))", color: "#fff" }}>
                      Verify password
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => { setMethod("password"); setError(null); }}
                  className="flex items-center gap-3 w-full px-4 py-3 rounded-2xl border text-sm font-semibold transition-colors hover:opacity-90"
                  style={{ borderColor: "var(--border-color)", color: "var(--text-secondary)" }}
                >
                  <i className="fa-solid fa-key"></i>
                  Enter your sign-in password
                  <i className="fa-solid fa-chevron-right ml-auto text-xs"></i>
                </button>
              )
            )}

            {methods.totp && (
              method === "totp" ? (
                <form onSubmit={verifyTotp} className="flex flex-col gap-2 p-3 rounded-2xl" style={{ background: "var(--code-bg)" }}>
                  <input
                    ref={codeRef}
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={7}
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                    placeholder="6-digit authenticator code"
                    aria-label="Authenticator code"
                    className="w-full px-4 py-2.5 rounded-xl border text-sm outline-none"
                    style={inputStyle}
                  />
                  <div className="flex gap-2 justify-end">
                    <button type="button" onClick={() => { setMethod(null); setError(null); setCode(""); }} className="px-3 py-2 rounded-xl text-xs font-medium" style={{ color: "var(--text-muted)" }}>
                      Back
                    </button>
                    <button type="submit" className="px-4 py-2 rounded-xl text-xs font-semibold" style={{ background: "linear-gradient(135deg, var(--accent-cyan), var(--accent-purple))", color: "#fff" }}>
                      Verify code
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => { setMethod("totp"); setError(null); }}
                  className="flex items-center gap-3 w-full px-4 py-3 rounded-2xl border text-sm font-semibold transition-colors hover:opacity-90"
                  style={{ borderColor: "var(--border-color)", color: "var(--text-secondary)" }}
                >
                  <i className="fa-solid fa-shield-halved"></i>
                  Enter an authenticator code
                  <i className="fa-solid fa-chevron-right ml-auto text-xs"></i>
                </button>
              )
            )}

            <div
              className="text-xs p-3 rounded-xl mt-1"
              style={{ background: "var(--code-bg)", color: "var(--text-muted)" }}
            >
              <i className="fa-solid fa-right-to-bracket mr-2"></i>
              Or sign in again — a completed sign-in acts as a 15-minute verification.{" "}
              <a
                href="/auth/signin?callbackUrl=/account"
                className="font-semibold underline"
                style={{ color: "var(--accent-cyan)" }}
              >
                Sign in
              </a>
            </div>

            {!hasAnyMethod && (
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                This account has no passkey, sign-in password or authenticator set up, so a new
                sign-in is the only way to continue.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
