"use client";

import { signIn, getProviders } from "next-auth/react";
import { startAuthentication } from "@simplewebauthn/browser";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

type ProviderInfo = {
  id: string;
  name: string;
};

const PROVIDER_ORDER = ["passkey", "github", "discord", "google"];

const ERROR_MESSAGES: Record<string, string> = {
  OAuthAccountNotLinked:
    "This email is already linked to another sign-in method. Please use the same provider you used before.",
  OAuthSignin: "Could not start sign-in with that provider. Please try again.",
  OAuthCallback: "The provider returned an invalid response. Please try again.",
  OAuthCreateAccount: "Could not create your account. Please try again.",
  AccessDenied: "Access was denied. You can cancel sharing and try another provider.",
  Configuration: "This sign-in provider is not configured correctly yet.",
  Verification: "The sign-in link has expired. Please start again.",
};

function GoogleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

function ProviderIcon({ id }: { id: string }) {
  if (id === "github") return <i className="fa-brands fa-github text-xl"></i>;
  if (id === "discord") return <i className="fa-brands fa-discord text-xl"></i>;
  if (id === "google") return <GoogleIcon />;
  if (id === "passkey") return <i className="fa-solid fa-fingerprint text-xl"></i>;
  return <i className="fa-solid fa-right-to-bracket text-xl"></i>;
}

const BUTTON_STYLES: Record<string, React.CSSProperties> = {
  passkey: {
    background: "linear-gradient(135deg, var(--accent-cyan), var(--accent-purple))",
    color: "#fff",
    border: "1px solid rgba(255,255,255,0.08)",
    boxShadow: "0 4px 20px rgba(0,212,255,0.3)",
  },
  github: {
    background: "#24292f",
    color: "#fff",
    border: "1px solid rgba(255,255,255,0.08)",
    boxShadow: "0 4px 20px rgba(36,41,47,0.35)",
  },
  discord: {
    background: "#5865f2",
    color: "#fff",
    border: "1px solid rgba(255,255,255,0.08)",
    boxShadow: "0 4px 20px rgba(88,101,242,0.35)",
  },
  google: {
    background: "var(--bg-card)",
    color: "var(--text-primary)",
    border: "1px solid var(--border-color)",
    boxShadow: "0 4px 20px rgba(0,0,0,0.12)",
  },
};

function SignInContent() {
  const searchParams = useSearchParams();
  const error = searchParams.get("error");
  const callbackUrl = searchParams.get("callbackUrl") || "/";
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<string | null>(null);
  const [flowError, setFlowError] = useState<string | null>(null);
  const [passkeySupported, setPasskeySupported] = useState(true);

  useEffect(() => {
    setPasskeySupported(typeof window !== "undefined" && !!window.PublicKeyCredential);
    getProviders()
      .then((available) => {
        if (available) {
          const list: ProviderInfo[] = [];
          for (const id of PROVIDER_ORDER) {
            if (available[id]) {
              list.push({ id, name: available[id].name });
            }
          }
          setProviders(list);
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const handlePasskeySignIn = async () => {
    setPending("passkey");
    setFlowError(null);
    try {
      if (!window.PublicKeyCredential) {
        setFlowError("This browser does not support passkeys. Use one of the other sign-in options.");
        return;
      }

      const optionsResponse = await fetch("/api/passkey/login/options", { method: "POST" });
      if (!optionsResponse.ok) {
        setFlowError("Could not start passkey sign-in. Please try again.");
        return;
      }
      const options = await optionsResponse.json();
      const assertion = await startAuthentication({ optionsJSON: options });

      const result = await signIn("passkey", {
        payload: JSON.stringify({ type: "authentication", response: assertion }),
        callbackUrl,
        redirect: false,
      });
      if (!result || result.error) {
        setFlowError(
          "This passkey could not be verified. It may belong to another site, or you signed in with a provider before registering it.",
        );
        return;
      }
      window.location.href = result.url || callbackUrl;
    } catch (error) {
      const name = error instanceof Error ? error.name : "";
      setFlowError(
        name === "NotAllowedError" || name === "AbortError"
          ? "Passkey sign-in was cancelled."
          : "Passkey sign-in failed. Please try again or use another provider.",
      );
    } finally {
      setPending(null);
    }
  };

  const handleSignIn = (providerId: string) => {
    if (providerId === "passkey") {
      void handlePasskeySignIn();
      return;
    }
    setPending(providerId);
    signIn(providerId, { callbackUrl }).catch(() => setPending(null));
  };

  const errorMessage = error
    ? ERROR_MESSAGES[error] || "Sign-in failed. Please try again."
    : flowError;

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
            <i className="fa-solid fa-right-to-bracket"></i>
          </div>

          <h1 className="text-2xl font-extrabold mb-2 gradient-text">Sign in</h1>
          <p className="text-sm mb-8" style={{ color: "var(--text-muted)" }}>
            Continue to Software Development. Use a passkey, or one of the providers — no separate
            password to remember.
          </p>
        </div>

        {errorMessage && (
          <div
            className="text-xs p-3 rounded-xl mb-5 text-left"
            style={{
              background: "rgba(236,72,153,0.1)",
              color: "var(--accent-pink)",
              border: "1px solid rgba(236,72,153,0.2)",
            }}
          >
            <i className="fa-solid fa-triangle-exclamation mr-2"></i>
            {errorMessage}
          </div>
        )}

        <div className="flex flex-col gap-3">
          {loading ? (
            <div
              className="flex items-center justify-center gap-2 py-6 text-sm"
              style={{ color: "var(--text-muted)" }}
            >
              <i className="fa-solid fa-spinner fa-spin"></i>
              Checking available providers...
            </div>
          ) : providers.length === 0 ? (
            <div
              className="text-xs p-4 rounded-xl text-left"
              style={{
                background: "rgba(236,72,153,0.1)",
                color: "var(--accent-pink)",
                border: "1px solid rgba(236,72,153,0.2)",
              }}
            >
              <p className="font-semibold mb-2">
                <i className="fa-solid fa-circle-exclamation mr-2"></i>
                No sign-in providers configured
              </p>
              <p className="mb-2" style={{ color: "var(--text-secondary)" }}>
                Add OAuth credentials to <code>.env</code>:
              </p>
              {["GITHUB_CLIENT_ID", "DISCORD_CLIENT_ID", "GOOGLE_CLIENT_ID"].map((key) => (
                <code
                  key={key}
                  className="block text-xs px-1.5 py-1 mb-1 rounded"
                  style={{ background: "var(--code-bg)" }}
                >
                  {key}=...
                </code>
              ))}
            </div>
          ) : (
            providers
              .filter((provider) => provider.id !== "passkey" || passkeySupported)
              .map((provider) => (
                <button
                  key={provider.id}
                  onClick={() => handleSignIn(provider.id)}
                  disabled={pending !== null}
                  className="flex items-center justify-center gap-3 w-full py-3.5 px-6 rounded-2xl font-semibold text-base transition-all hover:scale-[1.02] active:scale-95 disabled:opacity-60 disabled:cursor-wait"
                  style={BUTTON_STYLES[provider.id] || BUTTON_STYLES.github}
                >
                  {pending === provider.id ? (
                    <i className="fa-solid fa-spinner fa-spin text-xl"></i>
                  ) : (
                    <ProviderIcon id={provider.id} />
                  )}
                  {pending === provider.id
                    ? provider.id === "passkey"
                      ? "Waiting for your device..."
                      : "Redirecting..."
                    : `Continue with ${provider.name}`}
                </button>
              ))
          )}
        </div>

        <p className="mt-5 text-xs leading-relaxed text-center" style={{ color: "var(--text-muted)" }}>
          No passkey yet? Sign in with a provider once, then add one on your{" "}
          <Link href="/account" className="underline" style={{ color: "var(--accent-cyan)" }}>
            account page
          </Link>
          .
        </p>

        <div className="mt-8 pt-6 border-t" style={{ borderColor: "var(--border-color)" }}>
          <p className="text-xs leading-relaxed text-center" style={{ color: "var(--text-muted)" }}>
            <i className="fa-solid fa-lock mr-1.5" style={{ color: "var(--accent-green)" }}></i>
            With a provider, authentication happens on their site. With a passkey, it happens on your
            device — we only store the public key, never a password.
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

export default function SignInPage() {
  return (
    <Suspense>
      <SignInContent />
    </Suspense>
  );
}
