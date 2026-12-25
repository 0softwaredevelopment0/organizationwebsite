"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { signIn } from "next-auth/react";
import AuthLayout from "@/components/AuthLayout";
import Icon from "@/components/Icon";

export default function PasswordFactorContent() {
  const searchParams = useSearchParams();
  const challenge = searchParams.get("challenge");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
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
        const message = data?.error || "Incorrect password. Try again.";
        setError(message);
        setPassword("");
        if (/too many|timed out|expired|start (signing in )?again|not enabled/i.test(message)) {
          setLocked(true);
        } else {
          inputRef.current?.focus();
        }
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
    <AuthLayout
      eyebrow="Sign-in password"
      title="Enter your password"
      description="Your account requires an extra password after OAuth sign-in."
      footer={
        <div className="flex flex-col gap-2">
          <Link href="/auth/signin" className="font-medium underline underline-offset-2" style={{ color: "var(--accent)" }}>
            Use a passkey or another sign-in method
          </Link>
          <span>
            <Icon name="lock" className="mr-1.5 text-[13px]" style={{ color: "var(--success)" }} />
            If an authenticator app is also enabled, its code is requested next.
          </span>
        </div>
      }
    >
      {!challenge ? (
        <div
          className="text-[13px] leading-relaxed p-4 border-l-2"
          style={{ background: "var(--danger-soft)", borderColor: "var(--danger)", color: "var(--danger)" }}
        >
          <p className="font-semibold mb-1 inline-flex items-center gap-2">
            <Icon name="alert-circle" className="text-[15px]" />
            This verification link is invalid or has expired
          </p>
          <p style={{ color: "var(--text-secondary)" }}>Start signing in again to get a new one.</p>
        </div>
      ) : (
        <>
          {error && (
            <div
              className="text-[13px] leading-relaxed px-3.5 py-3 mb-5 border-l-2"
              style={{ background: "var(--danger-soft)", borderColor: "var(--danger)", color: "var(--danger)" }}
            >
              <Icon name="alert-triangle" className="mr-2 text-[14px]" />
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div>
              <label htmlFor="signin-password" className="label">
                Password
              </label>
              <input
                id="signin-password"
                ref={inputRef}
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Sign-in password"
                disabled={pending || locked}
                className="field h-11"
              />
            </div>
            <button type="submit" disabled={pending || locked} className="btn btn-primary w-full h-11">
              {pending ? (
                <>
                  <Icon name="loader" className="animate-spin text-[17px]" />
                  Checking…
                </>
              ) : (
                <>
                  <Icon name="login" className="text-[17px]" />
                  Continue
                </>
              )}
            </button>
          </form>
        </>
      )}
    </AuthLayout>
  );
}
