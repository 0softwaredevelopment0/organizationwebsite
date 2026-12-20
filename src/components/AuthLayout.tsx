import Link from "next/link";
import Icon from "@/components/Icon";

export default function AuthLayout({
  eyebrow,
  title,
  description,
  children,
  footer,
}: {
  eyebrow: string;
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="blueprint border-b" style={{ borderColor: "var(--line)" }}>
      <div className="wrap min-h-[calc(100vh-var(--navbar-height))] flex flex-col items-center justify-center py-14">
        <div className="w-full max-w-[440px] panel" style={{ borderTop: "3px solid var(--accent)" }}>
          <div className="px-7 sm:px-8 pt-7 pb-8">
            <p className="eyebrow">{eyebrow}</p>
            <h1 className="font-display font-bold tracking-[-0.03em] leading-[1.1] mt-4 text-[1.75rem]">
              {title}
            </h1>
            {description && (
              <p className="mt-2.5 text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                {description}
              </p>
            )}
            <div className="mt-7">{children}</div>
          </div>
          {footer && (
            <div
              className="px-7 sm:px-8 py-4 border-t text-xs leading-relaxed"
              style={{ borderColor: "var(--line)", color: "var(--text-muted)", background: "var(--bg-inset)" }}
            >
              {footer}
            </div>
          )}
        </div>

        <Link
          href="/"
          className="link-arrow mt-7"
          style={{ color: "var(--text-muted)" }}
        >
          <Icon name="arrow-left" className="text-[13px]" />
          Back to home
        </Link>
      </div>
    </div>
  );
}
