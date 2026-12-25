"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { startRegistration } from "@simplewebauthn/browser";
import StepUpDialog, { type SensitiveResult } from "./StepUpDialog";
import SessionMonitor, { type LoginEventData } from "./SessionMonitor";
import ConfirmModal from "@/components/ConfirmModal";
import Icon from "@/components/Icon";

type SerializedPasskey = {
  id: string;
  name: string | null;
  deviceType: string | null;
  backedUp: boolean;
  createdAt: string;
  lastUsedAt: string | null;
};

type SerializedPassword = {
  id: string;
  label: string | null;
  useCount: number;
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
  suffix: string;
  suffixColor: string;
  priority: number;
  permissions: string[];
  createdAt: string;
};

type DialogConfig = {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  onRun: () => Promise<SensitiveResult>;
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
  totp,
  passwords,
  loginEvents,
  currentSessionId,
  activeOthersCount,
}: {
  user: AccountUser;
  passkeys: SerializedPasskey[];
  totp: { enabled: boolean; enabledAt: string | null };
  passwords: SerializedPassword[];
  loginEvents: LoginEventData[];
  currentSessionId: string | null;
  activeOthersCount: number;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogConfig | null>(null);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [signOutBusy, setSignOutBusy] = useState(false);

  const [totpEnabled, setTotpEnabled] = useState(totp.enabled);
  const [totpEnabledAt, setTotpEnabledAt] = useState(totp.enabledAt);
  const [totpSetup, setTotpSetup] = useState<{
    secret: string;
    otpauthUrl: string;
    qrDataUrl: string;
  } | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [totpError, setTotpError] = useState<string | null>(null);
  const [totpNotice, setTotpNotice] = useState<string | null>(null);

  const [pwdLabel, setPwdLabel] = useState("");
  const [pwdValue, setPwdValue] = useState("");
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [pwdNotice, setPwdNotice] = useState<string | null>(null);

  /** Parse a route response into a dialog-friendly result. */
  async function jsonResult(response: Response): Promise<SensitiveResult & { data: any }> {
    const data = await response.json().catch(() => ({}));
    if (response.ok) return { error: null, data };
    return {
      error:
        typeof data?.error === "string" ? data.error : "Something went wrong. Please try again.",
      stepUpRequired: response.status === 403 && data?.code === "step_up_required",
      data,
    };
  }

  /** Sensitive actions. The dialog elevates the caller before these run. */
  const runAddPasskey = async (): Promise<SensitiveResult> => {
    if (typeof window === "undefined" || !window.PublicKeyCredential) {
      return { error: "This browser or device does not support passkeys." };
    }
    try {
      const optionsResponse = await fetch("/api/passkey/register/options", { method: "POST" });
      const options = await jsonResult(optionsResponse);
      if (options.error) return options;

      const attestation = await startRegistration({ optionsJSON: options.data });
      const verifyResponse = await fetch("/api/passkey/register/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ response: attestation, name: name.trim() || null }),
      });
      const verified = await jsonResult(verifyResponse);
      if (verified.error) return verified;

      setName("");
      setNotice("Passkey added. You can now sign in with it.");
      router.refresh();
      return { error: null };
    } catch (err) {
      const errorName = err instanceof Error ? err.name : "";
      return {
        error:
          errorName === "NotAllowedError" || errorName === "AbortError"
            ? "Passkey creation was cancelled."
            : "Passkey registration failed. Please try again.",
      };
    }
  };

  const runRemovePasskey = async (passkey: SerializedPasskey): Promise<SensitiveResult> => {
    const response = await fetch(`/api/passkey/${passkey.id}`, { method: "DELETE" });
    const result = await jsonResult(response);
    if (result.error) return result;
    setNotice(`"${passkeyLabel(passkey)}" removed.`);
    router.refresh();
    return { error: null };
  };

  const runAddPassword = async (): Promise<SensitiveResult> => {
    const response = await fetch("/api/account/passwords", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label: pwdLabel.trim() || null, password: pwdValue }),
    });
    const result = await jsonResult(response);
    if (result.error) return result;
    setPwdValue("");
    setPwdLabel("");
    setPwdNotice("Sign-in password added. OAuth sign-ins will ask for it from now on.");
    router.refresh();
    return { error: null };
  };

  const runRemovePassword = async (item: SerializedPassword): Promise<SensitiveResult> => {
    const response = await fetch(`/api/account/passwords/${item.id}`, { method: "DELETE" });
    const result = await jsonResult(response);
    if (result.error) return result;
    setPwdNotice("Sign-in password removed.");
    router.refresh();
    return { error: null };
  };

  const runEnableTotp = async (): Promise<SensitiveResult> => {
    const response = await fetch("/api/totp/setup/start", { method: "POST" });
    const result = await jsonResult(response);
    if (result.error) return result;
    setTotpSetup(result.data);
    setTotpCode("");
    setTotpError(null);
    return { error: null };
  };

  const runConfirmTotp = async (code: string): Promise<SensitiveResult> => {
    const response = await fetch("/api/totp/setup/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
    const result = await jsonResult(response);
    if (result.error) return result;
    setTotpEnabled(true);
    setTotpEnabledAt(result.data?.enabledAt || new Date().toISOString());
    setTotpSetup(null);
    setTotpCode("");
    setTotpNotice("Two-factor authentication enabled. OAuth sign-ins now ask for a code.");
    router.refresh();
    return { error: null };
  };

  const runDisableTotp = async (): Promise<SensitiveResult> => {
    const response = await fetch("/api/totp/disable", { method: "POST" });
    const result = await jsonResult(response);
    if (result.error) return result;
    setTotpEnabled(false);
    setTotpEnabledAt(null);
    setTotpCode("");
    setTotpNotice("Two-factor authentication disabled.");
    router.refresh();
    return { error: null };
  };

  const openDialog = (config: DialogConfig) => setDialog(config);

  const requestRemovePasskey = (passkey: SerializedPasskey) => {
    setError(null);
    setNotice(null);
    openDialog({
      title: "Remove passkey",
      message: `Remove "${passkeyLabel(passkey)}"? You will no longer be able to sign in with it.`,
      confirmLabel: "Remove passkey",
      danger: true,
      onRun: () => runRemovePasskey(passkey),
    });
  };

  const requestAddPasskey = () => {
    setError(null);
    setNotice(null);
    openDialog({
      title: "Add a passkey",
      message: "For your security, verify it's you before registering a new passkey.",
      confirmLabel: "Add passkey",
      onRun: runAddPasskey,
    });
  };

  const submitAddPassword = (event: React.FormEvent) => {
    event.preventDefault();
    setPwdError(null);
    setPwdNotice(null);
    if (!pwdValue) {
      setPwdError("Enter a password.");
      return;
    }
    openDialog({
      title: "Add sign-in password",
      message: "Verify it's you before the password step is enabled at sign-in.",
      confirmLabel: "Add password",
      onRun: runAddPassword,
    });
  };

  const requestRemovePassword = (item: SerializedPassword) => {
    setPwdError(null);
    setPwdNotice(null);
    openDialog({
      title: "Remove sign-in password",
      message: `Remove ${item.label || "this sign-in password"}? You will no longer be able to use it at sign-in.`,
      confirmLabel: "Remove password",
      danger: true,
      onRun: () => runRemovePassword(item),
    });
  };

  const requestTotpSetup = () => {
    setTotpError(null);
    setTotpNotice(null);
    openDialog({
      title: "Set up two-factor authentication",
      message:
        "Verify it's you before an authenticator app is linked. Enabling the code then requires a code from the app.",
      confirmLabel: "Start setup",
      onRun: runEnableTotp,
    });
  };

  const submitConfirmTotp = (event: React.FormEvent) => {
    event.preventDefault();
    setTotpError(null);
    setTotpNotice(null);
    const normalized = totpCode.trim();
    if (!normalized) {
      setTotpError("Enter the code from your authenticator app.");
      return;
    }
    openDialog({
      title: "Enable two-factor authentication",
      message: "Verify it's you to finish enabling the authenticator code.",
      confirmLabel: "Enable 2FA",
      onRun: () => runConfirmTotp(normalized),
    });
  };

  const requestDisableTotp = () => {
    setTotpError(null);
    setTotpNotice(null);
    openDialog({
      title: "Disable two-factor authentication",
      message:
        "OAuth sign-ins will no longer ask for a code. Verify it's you with an authenticator code, a passkey, your sign-in password, or a fresh sign-in.",
      confirmLabel: "Disable 2FA",
      danger: true,
      onRun: runDisableTotp,
    });
  };

  const message = (kind: "error" | "notice", text: string) => (
    <div
      className="text-xs p-3 rounded-[3px] mb-4"
      style={{
        background: kind === "error" ? "var(--danger-soft)" : "var(--success-soft)",
        color: kind === "error" ? "var(--accent-pink)" : "var(--accent-green)",
        border:
          kind === "error" ? "1px solid var(--danger)" : "1px solid var(--success)",
      }}
    >
      <Icon name={kind === "error" ? "fa-triangle-exclamation" : "fa-circle-check"} className="mr-2" />
      {text}
    </div>
  );

  const methods = {
    passkey: passkeys.length > 0,
    password: passwords.length > 0,
    totp: totpEnabled,
  };

  const runSignOut = async () => {
    if (signOutBusy) return;
    setSignOutBusy(true);
    try {
      await signOut({ callbackUrl: "/" });
    } catch {
      setSignOutBusy(false);
      setConfirmSignOut(false);
    }
  };

  return (
    <div className="min-h-screen px-6 py-10" style={{ background: "var(--bg-primary)" }}>
      <div className="mx-auto w-full" style={{ maxWidth: "820px" }}>
        {/* Account settings top bar: page title + sign out */}
        <div className="flex items-center justify-between gap-4 flex-wrap mb-6">
          <div>
            <p className="eyebrow mb-1">Account</p>
            <h1 className="text-2xl font-extrabold">Account settings</h1>
          </div>
          <button
            type="button"
            onClick={() => setConfirmSignOut(true)}
            className="btn btn-danger"
          >
            <Icon name="right-from-bracket" />
            Sign out
          </button>
        </div>

        <div
          className="p-8 sm:p-10 rounded-[4px] border mb-6"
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
                <Icon name="user" />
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
                background: "var(--bg-card)",
                color: user.suffixColor,
                border: `1px solid ${user.suffixColor}`,
              }}
              title={`Priority ${user.priority}`}
            >
              {user.suffix || "No suffix"}
            </span>
          </div>
          <p className="text-xs mt-4" style={{ color: "var(--text-muted)" }}>
            <Icon name="shield-halved" className="mr-2" style={{ color: "var(--accent-green)" }} />
            Adding or removing a passkey, password or authenticator asks you to verify it&apos;s you.
            A successful verification lasts 15 minutes and stops if the account or network changes.
          </p>
        </div>

        <div
          className="p-8 sm:p-10 rounded-[4px] border"
          style={{ background: "var(--bg-card)", borderColor: "var(--border-color)" }}
        >
          <div className="flex items-start justify-between gap-4 flex-wrap mb-6">
            <div>
              <h2 className="text-lg font-bold flex items-center gap-2">
                <Icon name="fingerprint" style={{ color: "var(--accent-cyan)" }} />
                Passkeys
              </h2>
              <p className="text-sm mt-1" style={{ color: "var(--text-muted)" }}>
                Sign in with your fingerprint, face, screen lock or a security key — no password and
                no OAuth round-trip. You can keep up to 10.
              </p>
            </div>
            <span
              className="text-xs font-semibold px-3 py-1 rounded-full"
              style={{
                background: "var(--code-bg)",
                color: "var(--text-muted)",
                border: "1px solid var(--border-color)",
              }}
            >
              {passkeys.length} of 10 used
            </span>
          </div>

          {error && (
            <div
              className="text-xs p-3 rounded-[3px] mb-4"
              style={{
                background: "var(--danger-soft)",
                color: "var(--accent-pink)",
                border: "1px solid var(--danger)",
              }}
            >
              <Icon name="triangle-exclamation" className="mr-2" />
              {error}
            </div>
          )}

          {notice && (
            <div
              className="text-xs p-3 rounded-[3px] mb-4"
              style={{
                background: "var(--success-soft)",
                color: "var(--accent-green)",
                border: "1px solid var(--success)",
              }}
            >
              <Icon name="circle-check" className="mr-2" />
              {notice}
            </div>
          )}

          {passkeys.length === 0 ? (
            <div
              className="text-sm p-4 rounded-[3px] mb-6"
              style={{ background: "var(--code-bg)", color: "var(--text-secondary)" }}
            >
              <Icon name="key" className="mr-2" style={{ color: "var(--text-muted)" }} />
              No passkeys yet. Add one below to sign in without a provider.
            </div>
          ) : (
            <ul className="flex flex-col gap-3 mb-6">
              {passkeys.map((passkey) => (
                <li
                  key={passkey.id}
                  className="flex items-center gap-4 p-4 rounded-[4px] border"
                  style={{ borderColor: "var(--border-color)", background: "var(--code-bg)" }}
                >
                  <div
                    className="w-10 h-10 rounded-[3px] flex items-center justify-center shrink-0"
                    style={{ background: "var(--accent-soft)", color: "var(--accent-cyan)" }}
                  >
                    <Icon name="key" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-sm truncate">{passkeyLabel(passkey)}</p>
                    <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                      Added {formatDate(passkey.createdAt)} · Last used {formatDate(passkey.lastUsedAt)}
                      {passkey.deviceType === "multiDevice" ? " · synced" : ""}
                    </p>
                  </div>
                  <button
                    onClick={() => requestRemovePasskey(passkey)}
                    className="text-xs font-semibold px-3 py-2 rounded-full transition-colors"
                    style={{
                      color: "var(--accent-pink)",
                      border: "1px solid var(--danger)",
                    }}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div
            className="flex flex-col sm:flex-row gap-3"
            style={{ display: passkeys.length >= 10 ? "none" : undefined }}
          >
            <input
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={60}
              placeholder="Passkey name (optional), e.g. Laptop"
              className="flex-1 px-4 py-3 rounded-[4px] border text-sm outline-none"
              style={{
                background: "var(--code-bg)",
                borderColor: "var(--border-color)",
                color: "var(--text-primary)",
              }}
            />
            <button
              onClick={requestAddPasskey}
              className="px-6 py-3 rounded-[4px] font-semibold text-sm transition-all"
              style={{
                background: "var(--accent)",
                color: "var(--accent-contrast)",
              }}
            >
              <Icon name="plus" className="mr-2" />
              Add passkey
            </button>
          </div>

          {passkeys.length >= 10 && (
            <div
              className="text-sm p-4 rounded-[3px] mb-4"
              style={{ background: "var(--code-bg)", color: "var(--text-secondary)" }}
            >
              <Icon name="circle-info" className="mr-2" style={{ color: "var(--accent-cyan)" }} />
              You have reached the limit of 10 passkeys. Remove one to add another.
            </div>
          )}

          <p className="mt-4 text-xs" style={{ color: "var(--text-muted)" }}>
            The private key never leaves your device or password manager. This site stores only the
            public key and the sign-in counter.
          </p>

          <div className="mt-8 pt-6 border-t flex justify-between items-center flex-wrap gap-3" style={{ borderColor: "var(--border-color)" }}>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              Member since {formatDate(user.createdAt)}
            </p>
          </div>
        </div>

        <div
          className="p-8 sm:p-10 rounded-[4px] border mt-6"
          style={{ background: "var(--bg-card)", borderColor: "var(--border-color)" }}
        >
          <div className="flex items-start justify-between gap-4 flex-wrap mb-4">
            <div>
              <h2 className="text-lg font-bold flex items-center gap-2">
                <Icon name="key" style={{ color: "var(--accent-cyan)" }} />
                Sign-in password
              </h2>
              <p className="text-sm mt-1" style={{ color: "var(--text-muted)" }}>
                One extra password asked after GitHub, Discord or Google sign-in — it comes before
                the authenticator code. Passkey sign-ins skip it.
              </p>
            </div>
            <span
              className="text-xs font-semibold px-3 py-1 rounded-full"
              style={{
                background: "var(--code-bg)",
                color: "var(--text-muted)",
                border: "1px solid var(--border-color)",
              }}
            >
              {passwords.length === 0 ? "Not set" : "Set"}
            </span>
          </div>

          {pwdError && message("error", pwdError)}
          {pwdNotice && message("notice", pwdNotice)}

          {passwords.length === 0 ? (
            <div
              className="text-sm p-4 rounded-[3px] mb-5"
              style={{ background: "var(--code-bg)", color: "var(--text-secondary)" }}
            >
              <Icon name="lock" className="mr-2" style={{ color: "var(--text-muted)" }} />
              No sign-in password yet. Add one below to require it after OAuth sign-in.
            </div>
          ) : (
            <ul className="flex flex-col gap-3 mb-5">
              {passwords.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center gap-4 p-4 rounded-[4px] border"
                  style={{ borderColor: "var(--border-color)", background: "var(--code-bg)" }}
                >
                  <div
                    className="w-10 h-10 rounded-[3px] flex items-center justify-center shrink-0"
                    style={{ background: "var(--accent-soft)", color: "var(--accent-cyan)" }}
                  >
                    <Icon name="key" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-sm truncate">
                      {item.label || "Sign-in password"}
                    </p>
                    <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                      Used {item.useCount} {item.useCount === 1 ? "time" : "times"} · Last used{" "}
                      {item.lastUsedAt ? formatDate(item.lastUsedAt) : "never"} · Added{" "}
                      {formatDate(item.createdAt)}
                    </p>
                  </div>
                  <button
                    onClick={() => requestRemovePassword(item)}
                    className="text-xs font-semibold px-3 py-2 rounded-full transition-colors"
                    style={{
                      color: "var(--accent-pink)",
                      border: "1px solid var(--danger)",
                    }}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}

          {passwords.length < 1 && (
            <form onSubmit={submitAddPassword} className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={pwdLabel}
                onChange={(event) => setPwdLabel(event.target.value)}
                maxLength={60}
                placeholder="Label (optional), e.g. Personal"
                className="sm:w-48 px-4 py-3 rounded-[4px] border text-sm outline-none"
                style={{
                  background: "var(--code-bg)",
                  borderColor: "var(--border-color)",
                  color: "var(--text-primary)",
                }}
              />
              <input
                type="password"
                value={pwdValue}
                onChange={(event) => setPwdValue(event.target.value)}
                autoComplete="new-password"
                maxLength={200}
                placeholder="New sign-in password (8+ characters)"
                className="flex-1 px-4 py-3 rounded-[4px] border text-sm outline-none"
                style={{
                  background: "var(--code-bg)",
                  borderColor: "var(--border-color)",
                  color: "var(--text-primary)",
                }}
              />
              <button
                type="submit"
                className="px-6 py-3 rounded-[4px] font-semibold text-sm transition-all"
                style={{
                  background: "var(--accent)",
                  color: "var(--accent-contrast)",
                }}
              >
                <Icon name="plus" className="mr-2" />
                Add
              </button>
            </form>
          )}

          <p className="mt-4 text-xs" style={{ color: "var(--text-muted)" }}>
            The password is stored only as an Argon2id hash. Remove it to turn the password step
            off; passkey sign-ins never ask for it.
          </p>
        </div>

        <div
          className="p-8 sm:p-10 rounded-[4px] border mt-6"
          style={{ background: "var(--bg-card)", borderColor: "var(--border-color)" }}
        >
          <div className="flex items-start justify-between gap-4 flex-wrap mb-4">
            <div>
              <h2 className="text-lg font-bold flex items-center gap-2">
                <Icon name="shield-halved" style={{ color: "var(--accent-cyan)" }} />
                Two-factor authentication
              </h2>
              <p className="text-sm mt-1" style={{ color: "var(--text-muted)" }}>
                A 6-digit code from an authenticator app is required after GitHub, Discord or Google
                sign-in. If sign-in passwords are set, they are asked first. Passkey sign-ins skip
                both — they are already strong enough.
              </p>
            </div>
            <span
              className="text-xs font-semibold px-3 py-1 rounded-full"
              style={{
                background: totpEnabled ? "var(--success-soft)" : "var(--code-bg)",
                color: totpEnabled ? "var(--accent-green)" : "var(--text-muted)",
                border: totpEnabled
                  ? "1px solid var(--success)"
                  : "1px solid var(--border-color)",
              }}
            >
              {totpEnabled ? "Enabled" : "Off"}
            </span>
          </div>

          {totpError && message("error", totpError)}
          {totpNotice && message("notice", totpNotice)}

          {totpEnabled ? (
            <div className="flex flex-col gap-3">
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                Enabled{totpEnabledAt ? ` ${formatDate(totpEnabledAt)}` : ""}. Turning it off asks you
                to verify it&apos;s you with an authenticator code, a passkey, your sign-in password
                or a fresh sign-in. If you lose the authenticator, sign in with a passkey instead.
              </p>
              <div>
                <button
                  type="button"
                  onClick={requestDisableTotp}
                  className="px-6 py-3 rounded-[4px] font-semibold text-sm"
                  style={{ color: "var(--accent-pink)", border: "1px solid var(--danger)" }}
                >
                  Disable 2FA
                </button>
              </div>
            </div>
          ) : totpSetup ? (
            <div className="flex flex-col gap-4">
              <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
                Scan this QR code with your authenticator app, then enter the code it shows.
              </p>
              <div className="flex flex-col sm:flex-row items-start gap-5">
                <img
                  src={totpSetup.qrDataUrl}
                  alt="QR code for the authenticator app"
                  width={200}
                  height={200}
                  className="rounded-[3px] border shrink-0"
                  style={{ borderColor: "var(--border-color)", background: "#fff" }}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs mb-2" style={{ color: "var(--text-muted)" }}>
                    Can&apos;t scan? Enter this secret manually:
                  </p>
                  <code
                    className="block text-xs px-3 py-2 rounded-[3px] break-all select-all mb-4"
                    style={{ background: "var(--code-bg)", color: "var(--text-primary)" }}
                  >
                    {totpSetup.secret}
                  </code>
                  <form onSubmit={submitConfirmTotp} className="flex flex-col gap-3">
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={7}
                      value={totpCode}
                      onChange={(event) => setTotpCode(event.target.value)}
                      placeholder="6-digit code"
                      className="w-full px-4 py-3 rounded-[4px] border text-sm outline-none"
                      style={{
                        background: "var(--code-bg)",
                        borderColor: "var(--border-color)",
                        color: "var(--text-primary)",
                      }}
                    />
                    <div className="flex gap-3">
                      <button
                        type="submit"
                        className="px-6 py-3 rounded-[4px] font-semibold text-sm"
                        style={{
                          background:
                            "var(--accent)",
                          color: "var(--accent-contrast)",
                        }}
                      >
                        Confirm and enable
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTotpSetup(null);
                          setTotpCode("");
                        }}
                        className="px-4 py-3 rounded-[4px] text-sm font-medium"
                        style={{ color: "var(--text-muted)", border: "1px solid var(--border-color)" }}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            </div>
          ) : (
            <button
              onClick={requestTotpSetup}
              className="px-6 py-3 rounded-[4px] font-semibold text-sm transition-all"
              style={{
                background: "var(--accent)",
                color: "var(--accent-contrast)",
              }}
            >
              <Icon name="mobile-screen" className="mr-2" />
              Set up 2FA
            </button>
          )}
        </div>

        <SessionMonitor
          events={loginEvents}
          currentSessionId={currentSessionId || undefined}
          activeOthersCount={activeOthersCount}
          onSignOut={() => setConfirmSignOut(true)}
        />
      </div>

      {confirmSignOut && (
        <ConfirmModal
          title="Sign out of your account?"
          message="You will be returned to the home page and will need to sign in again to open your account."
          details={[
            "Your current session will be closed and the logout time recorded",
            "Passkeys, sign-in password and 2FA settings are not changed",
          ]}
          confirmLabel="Sign out"
          confirmIcon="right-from-bracket"
          busy={signOutBusy}
          onConfirm={runSignOut}
          onCancel={() => {
            if (!signOutBusy) setConfirmSignOut(false);
          }}
        />
      )}

      {dialog && (
        <StepUpDialog
          title={dialog.title}
          message={dialog.message}
          confirmLabel={dialog.confirmLabel}
          danger={dialog.danger}
          methods={methods}
          onRun={dialog.onRun}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
