import Link from "next/link";
import { getLicenseConfig } from "@/lib/settings";
import Icon from "@/components/Icon";

export default async function Footer() {
  const license = await getLicenseConfig();
  return (
    <footer className="border-t" style={{ background: "var(--bg-secondary)", borderColor: "var(--line)" }}>
      <div className="wrap py-14">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-[1.5fr_1fr_1fr]">
          {/* Brand */}
          <div>
            <div className="flex items-center gap-2.5">
              <img
                src="/rizer001-avatar.png"
                alt=""
                className="w-7 h-7 rounded-[3px] object-cover border"
                style={{ borderColor: "var(--line)" }}
              />
              <span className="font-display font-semibold text-[16px] tracking-[-0.015em]">
                Software Development
              </span>
            </div>
            <p className="mt-4 text-sm leading-relaxed max-w-[34ch]" style={{ color: "var(--text-secondary)" }}>
              Open-source tools, plugins and utilities — designed, shipped and maintained in public.
            </p>
            <p className="mt-4 mono text-[11px] uppercase tracking-[0.12em]" style={{ color: "var(--text-muted)" }}>
              0softwaredevelopment0
            </p>
          </div>

          {/* Site */}
          <div>
            <h2 className="mono text-[11px] font-medium uppercase tracking-[0.14em] mb-4" style={{ color: "var(--text-muted)" }}>
              Site
            </h2>
            <div className="flex flex-col items-start gap-2.5">
              {[
                { href: "/", label: "Home" },
                { href: "/news", label: "News" },
                { href: "/projects", label: "Projects" },
                { href: "/wiki", label: "Wiki" },
                { href: "/chat", label: "Chat" },
              ].map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="text-sm transition-colors hover:text-[var(--text)]"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {link.label}
                </Link>
              ))}
            </div>
          </div>

          {/* Elsewhere */}
          <div>
            <h2 className="mono text-[11px] font-medium uppercase tracking-[0.14em] mb-4" style={{ color: "var(--text-muted)" }}>
              Elsewhere
            </h2>
            <div className="flex flex-col items-start gap-2.5">
              <a
                href="https://github.com/0softwaredevelopment0"
                target="_blank"
                rel="noopener"
                className="inline-flex items-center gap-2 text-sm transition-colors hover:text-[var(--text)]"
                style={{ color: "var(--text-secondary)" }}
              >
                <Icon name="github" className="text-[15px]" />
                GitHub
              </a>
              <a
                href="https://discord.com/invite/ASfVV3gCcM"
                target="_blank"
                rel="noopener"
                className="inline-flex items-center gap-2 text-sm transition-colors hover:text-[var(--text)]"
                style={{ color: "var(--text-secondary)" }}
              >
                <Icon name="discord" className="text-[15px]" />
                Discord
              </a>
              <a
                href="https://github.com/0softwaredevelopment0?tab=repositories"
                target="_blank"
                rel="noopener"
                className="inline-flex items-center gap-2 text-sm transition-colors hover:text-[var(--text)]"
                style={{ color: "var(--text-secondary)" }}
              >
                <Icon name="git-branch" className="text-[15px]" />
                Repositories
              </a>
            </div>
          </div>
        </div>

        <div
          className="mt-12 pt-6 border-t flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-[11.5px] mono"
          style={{ borderColor: "var(--line)", color: "var(--text-muted)" }}
        >
          <p>
            Software Development. Licensed under{" "}
            <a
              href={license.url}
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2 hover:text-[var(--text)]"
              style={{ color: "var(--text-secondary)" }}
            >
              {license.label}
            </a>
            .
          </p>
          <p>Built in the open.</p>
        </div>
      </div>
    </footer>
  );
}
