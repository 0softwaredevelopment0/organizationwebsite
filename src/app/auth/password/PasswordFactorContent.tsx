"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { signIn } from "next-auth/react";

export default function PasswordFactorContent() {
  const searchParams = useSearchParams();
  const challenge = searchParams.get("challenge");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!challenge) return;
    if (!password) {
      setError("Enter your sign-in password.");
      return;
    }

    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/mfa/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challenge, password }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data?.error || "Incorrect password. Try again.");
        setPassword("");
        inputRef.current?.focus();
        return;
      }

      if (data?.next === "totp") {
        window.location.href = `/auth/2fa?challenge=${encodeURIComponent(challenge)}`;
        return;
      }

      const result = await signIn("mfa", {
        challenge,
        callbackUrl: "/",
        redirect: false,
      });
      if (!result || result.error) {
        setError("Could not finish signing in. Start again from the sign-in page.");
        return;
      }
      window.location.href = result.url || "/";
    } catch {
      setError("Could not verify the password. Please try again.");
    } finally {
      setPending(false);
    }
  };

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center px-6 py-16"
      style={{
        background: "var(--bg-primary)",
        paddingTop: "calc(var(--navbar-height) + 2rem)",
      }}
    >
      <div
        className="w-full max-w-md p-8 sm:p-10 rounded-3xl border"
        style={{
          background: "var(--bg-card)",
          borderColor: "var(--border-color)",
          boxShadow: "0 24px 60px rgba(0,0,0,0.18)",
        }}
      >
        <div className="text-center">
          <div
            className="w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6 text-3xl"
            style={{
              background: "linear-gradient(135deg, rgba(0,212,255,0.15), rgba(124,58,237,0.15))",
              color: "var(--accent-cyan)",
              border: "2px solid rgba(0,212,255,0.15)",
            }}
          >
            <i className="fa-solid fa-key"></i>
          </div>
          <h1 className="text-2xl font-extrabold mb-2 gradient-text">Enter your sign-in password</h1>
          <p className="text-sm mb-8" style={{ color: "var(--text-muted)" }}>
            Your account requires an extra password after OAuth sign-in. Any of your saved sign-in
            passwords works.
          </p>
        </div>

        {!challenge ? (
          <div
            className="text-xs p-4 rounded-xl text-left"
            style={{
              background: "rgba(236,72,153,0.1)",
              color: "var(--accent-pink)",
              border: "1px solid rgba(236,72,153,0.2)",
            }}
          >
            <p className="font-semibold mb-1">
              <i className="fa-solid fa-circle-exclamation mr-2"></i>
              This verification link is invalid or has expired
            </p>
            <p style={{ color: "var(--text-secondary)" }}>Start signing in again to get a new one.</p>
          </div>
        ) : (
          <>
            {error && (
              <div
                className="text-xs p-3 rounded-xl mb-5 text-left"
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

            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <input
                ref={inputRef}
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Sign-in password"
                aria-label="Sign-in password"
                className="w-full px-4 py-3.5 rounded-2xl border text-base outline-none"
                style={{
                  background: "var(--code-bg)",
                  borderColor: "var(--border-color)",
                  color: "var(--text-primary)",
                }}
              />
              <button
                type="submit"
                disabled={pending}
                className="flex items-center justify-center gap-2 w-full py-3.5 px-6 rounded-2xl font-semibold text-base transition-all hover:scale-[1.02] active:scale-95 disabled:opacity-60 disabled:cursor-wait"
                style={{
                  background: "linear-gradient(135deg, var(--accent-cyan), var(--accent-purple))",
                  color: "#fff",
                }}
              >
                {pending ? (
                  <>
                    <i className="fa-solid fa-spinner fa-spin"></i>
                    Checking...
                  </>
                ) : (
                  <>
                    <i className="fa-solid fa-arrow-right-to-bracket"></i>
                    Continue
                  </>
                )}
              </button>
            </form>
          </>
        )}

        <div className="mt-8 pt-6 border-t flex flex-col gap-2" style={{ borderColor: "var(--border-color)" }}>
          <Link
            href="/auth/signin"
            className="text-xs text-center font-medium underline"
            style={{ color: "var(--accent-cyan)" }}
          >
            Use a passkey or another sign-in method
          </Link>
          <p className="text-xs text-center" style={{ color: "var(--text-muted)" }}>
            <i className="fa-solid fa-lock mr-1.5" style={{ color: "var(--accent-green)" }}></i>
            If an authenticator app is also enabled, its code is requested next.
          </p>
        </div>
      </div>

      <Link
        href="/"
        className="mt-6 inline-flex items-center gap-2 text-sm font-medium transition-colors hover:opacity-80"
        style={{ color: "var(--text-muted)" }}
      >
        <i className="fa-solid fa-arrow-left text-xs"></i>
        Back to home
      </Link>
    </div>
  );
}
