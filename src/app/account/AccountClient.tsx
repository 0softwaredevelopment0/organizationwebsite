"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { startRegistration } from "@simplewebauthn/browser";

type SerializedPasskey = {
  id: string;
  name: string | null;
  deviceType: string | null;
  backedUp: boolean;
  createdAt: string;
  lastUsedAt: string | null;
};

type AccountUser = {
  id: string;
  name: string | null;
  username: string | null;
  email: string | null;
  image: string | null;
  role: string;
  createdAt: string;
};

function formatDate(value: string | null) {
  if (!value) return "—";
  try {
    return new Date(value).toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return value;
  }
}

function passkeyLabel(passkey: SerializedPasskey) {
  if (passkey.name) return passkey.name;
  return passkey.deviceType === "multiDevice" ? "Synced passkey" : "Passkey";
}

export default function AccountClient({
  user,
  passkeys,
}: {
  user: AccountUser;
  passkeys: SerializedPasskey[];
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleAddPasskey = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (typeof window === "undefined" || !window.PublicKeyCredential) {
        setError("This browser or device does not support passkeys.");
        return;
      }

      const optionsResponse = await fetch("/api/passkey/register/options", { method: "POST" });
      if (!optionsResponse.ok) {
        setError("Could not start passkey registration. Please try again.");
        return;
      }
      const options = await optionsResponse.json();
      const attestation = await startRegistration({ optionsJSON: options });

      const verifyResponse = await fetch("/api/passkey/register/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ response: attestation, name: name.trim() || null }),
      });
      const data = await verifyResponse.json().catch(() => ({}));
      if (!verifyResponse.ok) {
        setError(data?.error || "Could not register the passkey.");
        return;
      }

      setName("");
      setNotice("Passkey added. You can now sign in with it.");
      router.refresh();
    } catch (err) {
      const errorName = err instanceof Error ? err.name : "";
      setError(
        errorName === "NotAllowedError" || errorName === "AbortError"
          ? "Passkey creation was cancelled."
          : "Passkey registration failed. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async (passkey: SerializedPasskey) => {
    const label = passkeyLabel(passkey);
    if (!window.confirm(`Remove "${label}"? You will no longer be able to sign in with it.`)) {
      return;
    }
    setRemoving(passkey.id);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/passkey/${passkey.id}`, { method: "DELETE" });
      if (!response.ok) {
        setError("Could not remove the passkey. Please try again.");
        return;
      }
      setNotice(`"${label}" removed.`);
      router.refresh();
    } catch {
      setError("Could not remove the passkey. Please try again.");
    } finally {
      setRemoving(null);
    }
  };

  return (
    <div className="min-h-screen px-6 py-16" style={{ background: "var(--bg-primary)" }}>
      <div className="mx-auto w-full" style={{ maxWidth: "820px" }}>
        <div
          className="p-8 sm:p-10 rounded-3xl border mb-6"
          style={{ background: "var(--bg-card)", borderColor: "var(--border-color)" }}
        >
          <div className="flex items-center gap-4">
            {user.image ? (
              <img
                src={user.image}
                alt=""
                className="w-16 h-16 rounded-full border"
                style={{ borderColor: "var(--border-color)" }}
              />
            ) : (
              <div
                className="w-16 h-16 rounded-full flex items-center justify-center text-2xl"
                style={{ background: "var(--code-bg)", color: "var(--accent-cyan)" }}
              >
                <i className="fa-solid fa-user"></i>
              </div>
            )}
            <div className="min-w-0">
              <h1 className="text-2xl font-extrabold gradient-text truncate">
                {user.name || user.username || "Account"}
              </h1>
              <p className="text-sm truncate" style={{ color: "var(--text-muted)" }}>
                {user.email || user.username || user.id}
              </p>
            </div>
            <span
              className="ml-auto text-xs font-semibold px-3 py-1 rounded-full"
              style={{
                background: "rgba(0,212,255,0.1)",
                color: "var(--accent-cyan)",
                border: "1px solid rgba(0,212,255,0.2)",
              }}
            >
              {user.role}
            </span>
          </div>
        </div>

        <div
          className="p-8 sm:p-10 rounded-3xl border"
          style={{ background: "var(--bg-card)", borderColor: "var(--border-color)" }}
        >
          <div className="flex items-start justify-between gap-4 flex-wrap mb-6">
            <div>
              <h2 className="text-lg font-bold flex items-center gap-2">
                <i className="fa-solid fa-fingerprint" style={{ color: "var(--accent-cyan)" }}></i>
                Passkeys
              </h2>
              <p className="text-sm mt-1" style={{ color: "var(--text-muted)" }}>
                Sign in with your fingerprint, face, screen lock or a security key — no password and
                no OAuth round-trip.
              </p>
            </div>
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

          {notice && (
            <div
              className="text-xs p-3 rounded-xl mb-4"
              style={{
                background: "rgba(34,197,94,0.1)",
                color: "var(--accent-green)",
                border: "1px solid rgba(34,197,94,0.2)",
              }}
            >
              <i className="fa-solid fa-circle-check mr-2"></i>
              {notice}
            </div>
          )}

          {passkeys.length === 0 ? (
            <div
              className="text-sm p-4 rounded-xl mb-6"
              style={{ background: "var(--code-bg)", color: "var(--text-secondary)" }}
            >
              <i className="fa-solid fa-key mr-2" style={{ color: "var(--text-muted)" }}></i>
              No passkeys yet. Add one below to sign in without a provider.
            </div>
          ) : (
            <ul className="flex flex-col gap-3 mb-6">
              {passkeys.map((passkey) => (
                <li
                  key={passkey.id}
                  className="flex items-center gap-4 p-4 rounded-2xl border"
                  style={{ borderColor: "var(--border-color)", background: "var(--code-bg)" }}
                >
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                    style={{ background: "rgba(0,212,255,0.1)", color: "var(--accent-cyan)" }}
                  >
                    <i className="fa-solid fa-key"></i>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-sm truncate">{passkeyLabel(passkey)}</p>
                    <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                      Added {formatDate(passkey.createdAt)} · Last used {formatDate(passkey.lastUsedAt)}
                      {passkey.deviceType === "multiDevice" ? " · synced" : ""}
                    </p>
                  </div>
                  <button
                    onClick={() => handleRemove(passkey)}
                    disabled={removing !== null}
                    className="text-xs font-semibold px-3 py-2 rounded-full transition-colors disabled:opacity-60"
                    style={{
                      color: "var(--accent-pink)",
                      border: "1px solid rgba(236,72,153,0.3)",
                    }}
                  >
                    {removing === passkey.id ? (
                      <i className="fa-solid fa-spinner fa-spin"></i>
                    ) : (
                      "Remove"
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={60}
              placeholder="Passkey name (optional), e.g. Laptop"
              className="flex-1 px-4 py-3 rounded-2xl border text-sm outline-none"
              style={{
                background: "var(--code-bg)",
                borderColor: "var(--border-color)",
                color: "var(--text-primary)",
              }}
            />
            <button
              onClick={handleAddPasskey}
              disabled={busy}
              className="px-6 py-3 rounded-2xl font-semibold text-sm transition-all hover:scale-[1.02] active:scale-95 disabled:opacity-60 disabled:cursor-wait"
              style={{
                background: "linear-gradient(135deg, var(--accent-cyan), var(--accent-purple))",
                color: "#fff",
              }}
            >
              {busy ? (
                <>
                  <i className="fa-solid fa-spinner fa-spin mr-2"></i>
                  Waiting for your device...
                </>
              ) : (
                <>
                  <i className="fa-solid fa-plus mr-2"></i>
                  Add passkey
                </>
              )}
            </button>
          </div>

          <p className="mt-4 text-xs" style={{ color: "var(--text-muted)" }}>
            The private key never leaves your device or password manager. This site stores only the
            public key and the sign-in counter.
          </p>

          <div className="mt-8 pt-6 border-t flex justify-between items-center flex-wrap gap-3" style={{ borderColor: "var(--border-color)" }}>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              Member since {formatDate(user.createdAt)}
            </p>
            <button
              onClick={() => signOut({ callbackUrl: "/" })}
              className="text-xs font-semibold px-4 py-2 rounded-full"
              style={{ color: "var(--text-muted)", border: "1px solid var(--border-color)" }}
            >
              <i className="fa-solid fa-right-from-bracket mr-2"></i>
              Sign out
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
