import Link from "next/link";
import Icon from "@/components/Icon";
import { PERMISSION_LABELS } from "@/lib/permissions";

/**
 * Shared "access denied" screen in the site's restrained panel style.
 * Used as a full-page gate for /admin and as an in-panel gate for tabs.
 */
export default function AccessDenied({
  title = "Access denied",
  description,
  requiredPermissions = [],
  signedIn = true,
  icon = "lock",
  compact = false,
}: {
  title?: string;
  description: string;
  requiredPermissions?: string[];
  signedIn?: boolean;
  icon?: string;
  compact?: boolean;
}) {
  const wrapperClass = compact
    ? "w-full"
    : "min-h-screen flex items-center justify-center px-6 py-16";
  return (
    <div
      className={wrapperClass}
      style={compact ? undefined : { background: "var(--bg-primary)" }}
    >
      <div
        className="w-full rounded-[4px] border p-8 sm:p-10 mx-auto"
        style={{
          maxWidth: "560px",
          background: "var(--bg-card)",
          borderColor: "var(--border-color)",
          borderTop: "3px solid var(--danger)",
        }}
      >
        <div className="flex items-start gap-4 mb-6">
          <div
            className="w-12 h-12 rounded-[4px] flex items-center justify-center shrink-0 text-lg"
            style={{ background: "var(--danger-soft)", color: "var(--danger)" }}
          >
            <Icon name={icon} />
          </div>
          <div className="min-w-0">
            <p className="eyebrow mb-1">Admin panel</p>
            <h1 className="text-2xl font-bold" style={{ color: "var(--text)" }}>
              {title}
            </h1>
            <p className="text-sm mt-2" style={{ color: "var(--text-secondary)" }}>
              {description}
            </p>
          </div>
        </div>

        {requiredPermissions.length > 0 && (
          <div
            className="rounded-[3px] border p-4 mb-6"
            style={{ background: "var(--danger-soft)", borderColor: "var(--danger)" }}
          >
            <p className="eyebrow mb-2" style={{ color: "var(--danger)" }}>
              Required permission{requiredPermissions.length === 1 ? "" : "s"}
            </p>
            <ul className="flex flex-col gap-1.5">
              {requiredPermissions.map((permission) => (
                <li key={permission} className="flex items-start gap-2 text-sm">
                  <Icon name="ban" className="mt-0.5 shrink-0" style={{ color: "var(--danger)" }} />
                  <span>
                    <code className="mono text-xs" style={{ color: "var(--danger)" }}>
                      {permission}
                    </code>
                    <span className="block text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
                      {PERMISSION_LABELS[permission] || permission}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          {signedIn ? (
            <Link href="/" className="btn btn-secondary">
              <Icon name="arrow-left" />
              Back to home
            </Link>
          ) : (
            <>
              <Link href="/auth/signin" className="btn btn-primary">
                <Icon name="login" />
                Sign in
              </Link>
              <Link href="/" className="btn btn-ghost">
                <Icon name="arrow-left" />
                Back to home
              </Link>
            </>
          )}
        </div>

        {signedIn && (
          <p className="mt-5 text-xs" style={{ color: "var(--text-muted)" }}>
            Ask a user with the required permission to grant it in{" "}
            <span style={{ color: "var(--text-secondary)" }}>Admin panel → Users → Edit permissions</span>.
          </p>
        )}
      </div>
    </div>
  );
}
