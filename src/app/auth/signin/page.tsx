"use client";

import { signIn, getProviders } from "next-auth/react";
import { startAuthentication } from "@simplewebauthn/browser";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import AuthLayout from "@/components/AuthLayout";
import Icon from "@/components/Icon";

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
    <svg width="17" height="17" viewBox="0 0 48 48" aria-hidden="true" className="shrink-0">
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
  if (id === "github") return <Icon name="github" className="text-[17px]" />;
  if (id === "discord") return <Icon name="discord" className="text-[17px]" />;
  if (id === "google") return <GoogleIcon />;
  if (id === "passkey") return <Icon name="fingerprint" className="text-[17px]" />;
  return <Icon name="login" className="text-[17px]" />;
}

function ErrorBox({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="text-[13px] leading-relaxed px-3.5 py-3 mb-5 border-l-2"
      style={{ background: "var(--danger-soft)", borderColor: "var(--danger)", color: "var(--danger)" }}
    >
      {children}
    </div>
  );
}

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
          result?.error && result.error !== "CredentialsSignin"
            ? result.error
            : "This passkey could not be verified. It may belong to another site, or you signed in with a provider before registering it.",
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

  const visibleProviders = providers.filter(
    (provider) => provider.id !== "passkey" || passkeySupported,
  );

  return (
    <AuthLayout
      eyebrow="Account access"
      title="Sign in"
      description="Continue to Software Development with a passkey, or with one of the providers below."
      footer={
        <span>
          <Icon name="lock" className="mr-1.5 text-[13px]" style={{ color: "var(--success)" }} />
          With a provider, authentication happens on their site. With a passkey, it happens on your
          device — we only store the public key, never a password.
        </span>
      }
    >
      {errorMessage && (
        <ErrorBox>
          <Icon name="alert-triangle" className="mr-2 text-[14px]" />
          {errorMessage}
        </ErrorBox>
      )}

      <div className="flex flex-col gap-2.5">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-6 text-sm" style={{ color: "var(--text-muted)" }}>
            <Icon name="loader" className="animate-spin text-[15px]" />
            Checking available providers…
          </div>
        ) : visibleProviders.length === 0 ? (
          <div
            className="text-[13px] leading-relaxed p-4 border-l-2"
            style={{ background: "var(--danger-soft)", borderColor: "var(--danger)", color: "var(--danger)" }}
          >
            <p className="font-semibold mb-2 inline-flex items-center gap-2">
              <Icon name="alert-circle" className="text-[15px]" />
              No sign-in providers configured
            </p>
            <p className="mb-2" style={{ color: "var(--text-secondary)" }}>
              Add OAuth credentials to <code>.env</code>:
            </p>
            {["GITHUB_CLIENT_ID", "DISCORD_CLIENT_ID", "GOOGLE_CLIENT_ID"].map((key) => (
              <code
                key={key}
                className="block mono text-[12px] px-2 py-1 mb-1 rounded-[2px] border"
                style={{ background: "var(--code-bg)", borderColor: "var(--line)", color: "var(--text-primary)" }}
              >
                {key}=...
              </code>
            ))}
          </div>
        ) : (
          visibleProviders.map((provider) => {
            const isPasskey = provider.id === "passkey";
            return (
              <button
                key={provider.id}
                type="button"
                onClick={() => handleSignIn(provider.id)}
                disabled={pending !== null}
                className={`btn w-full h-11 ${isPasskey ? "btn-primary" : "btn-secondary"}`}
              >
                {pending === provider.id ? (
                  <Icon name="loader" className="animate-spin text-[17px]" />
                ) : (
                  <ProviderIcon id={provider.id} />
                )}
                {pending === provider.id
                  ? isPasskey
                    ? "Waiting for your device…"
                    : "Redirecting…"
                  : `Continue with ${provider.name}`}
              </button>
            );
          })
        )}
      </div>

      <p className="mt-5 text-xs leading-relaxed" style={{ color: "var(--text-muted)" }}>
        No passkey yet? Sign in with a provider once, then add one on your{" "}
        <Link href="/account" className="underline underline-offset-2" style={{ color: "var(--accent)" }}>
          account page
        </Link>
        .
      </p>
    </AuthLayout>
  );
}

export default function SignInPage() {
  return (
    <Suspense>
      <SignInContent />
    </Suspense>
  );
}
