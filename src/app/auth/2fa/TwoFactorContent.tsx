"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { signIn } from "next-auth/react";
import AuthLayout from "@/components/AuthLayout";
import Icon from "@/components/Icon";

export default function TwoFactorContent() {
  const searchParams = useSearchParams();
  const challenge = searchParams.get("challenge");
  const [code, setCode] = useState("");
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
    const normalized = code.replace(/[\s-]/g, "");
    if (!/^\d{6}$/.test(normalized)) {
      setError("Enter the 6-digit code from your authenticator app.");
      return;
    }

    setPending(true);
    setError(null);
    try {
      const result = await signIn("totp", {
        challenge,
        code: normalized,
        callbackUrl: "/",
        redirect: false,
      });
      if (!result || result.error) {
        const message =
          result?.error && result.error !== "CredentialsSignin"
            ? result.error
            : "Incorrect code, try again.";
        setError(message);
        setCode("");
        if (/too many|timed out|expired|start (signing in )?again|not enabled/i.test(message)) {
          setLocked(true);
        } else {
          inputRef.current?.focus();
        }
        return;
      }
      window.location.href = result.url || "/";
    } catch {
      setError("Could not verify the code. Please try again.");
    } finally {
      setPending(false);
    }
  };

  return (
    <AuthLayout
      eyebrow="Two-step verification"
      title="Enter your code"
      description="Enter the 6-digit code from your authenticator app to finish signing in."
      footer={
        <div className="flex flex-col gap-2">
          <Link href="/auth/signin" className="font-medium underline underline-offset-2" style={{ color: "var(--accent)" }}>
            Use a passkey or another sign-in method
          </Link>
          <span>
            <Icon name="lock" className="mr-1.5 text-[13px]" style={{ color: "var(--success)" }} />
            The code is checked on the server and expires after 5 minutes.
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
            <input
              ref={inputRef}
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9 ]*"
              maxLength={7}
              value={code}
              onChange={(event) => setCode(event.target.value)}
              placeholder="000000"
              aria-label="Six-digit authentication code"
              disabled={pending || locked}
              className="field w-full text-center mono text-2xl font-semibold tracking-[0.4em] py-3"
            />
            <button type="submit" disabled={pending || locked} className="btn btn-primary w-full h-11">
              {pending ? (
                <>
                  <Icon name="loader" className="animate-spin text-[17px]" />
                  Verifying…
                </>
              ) : (
                <>
                  <Icon name="check" className="text-[17px]" />
                  Verify and continue
                </>
              )}
            </button>
          </form>
        </>
      )}
    </AuthLayout>
  );
}
