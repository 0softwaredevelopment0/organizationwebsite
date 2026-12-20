"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useSession, signOut } from "next-auth/react";
import ThemeToggle from "@/components/ThemeToggle";
import Icon from "@/components/Icon";

const LINKS = [
  { href: "/", label: "Home" },
  { href: "/news", label: "News" },
  { href: "/projects", label: "Projects" },
  { href: "/wiki", label: "Wiki" },
  { href: "/chat", label: "Chat" },
];

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function Navbar() {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const { data: session } = useSession();

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  return (
    <header
      className="fixed top-0 left-0 right-0 z-50 border-b"
      style={{
        background: "var(--nav-bg)",
        backdropFilter: "blur(14px)",
        WebkitBackdropFilter: "blur(14px)",
        borderColor: "var(--line)",
        height: "var(--navbar-height)",
      }}
    >
      <nav className="wrap h-full flex items-center justify-between gap-6" aria-label="Main">
        {/* Brand */}
        <Link href="/" className="flex items-center gap-2.5 shrink-0 min-w-0">
          <img
            src="/rizer001-avatar.png"
            alt=""
            className="w-[26px] h-[26px] rounded-[3px] object-cover border"
            style={{ borderColor: "var(--line)" }}
          />
          <span className="font-display font-semibold text-[15px] tracking-[-0.015em] whitespace-nowrap">
            Software Development
          </span>
        </Link>

        {/* Desktop navigation */}
        <div className="hidden lg:flex items-center h-full gap-7">
          {LINKS.map((link) => {
            const active = isActive(pathname, link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className="relative h-full inline-flex items-center text-[13.5px] font-medium transition-colors"
                style={{ color: active ? "var(--text)" : "var(--text-secondary)" }}
              >
                {link.label}
                <span
                  aria-hidden="true"
                  className="absolute left-0 right-0 bottom-0 h-[2px] transition-opacity"
                  style={{ background: "var(--accent)", opacity: active ? 1 : 0 }}
                />
              </Link>
            );
          })}
        </div>

        {/* Desktop actions */}
        <div className="hidden lg:flex items-center gap-2.5">
          <ThemeToggle />
          {session ? (
            <>
              <Link
                href="/account"
                className="text-[13.5px] font-medium px-2 transition-colors hover:text-[var(--text)]"
                style={{ color: "var(--text-secondary)" }}
              >
                Account
              </Link>
              {(session.user?.role === "admin" || session.user?.role === "owner") && (
                <Link href="/admin" className="btn btn-ghost btn-sm">
                  Admin
                </Link>
              )}
              <button
                type="button"
                onClick={() => signOut()}
                className="text-[13.5px] font-medium px-2 transition-colors hover:text-[var(--text)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                Sign out
              </button>
              {session.user?.image && (
                <img
                  src={session.user.image}
                  alt=""
                  className="w-7 h-7 rounded-[3px] border object-cover"
                  style={{ borderColor: "var(--line)" }}
                />
              )}
            </>
          ) : (
            <Link href="/auth/signin" className="btn btn-primary btn-sm">
              <Icon name="login" className="text-[15px]" />
              Sign in
            </Link>
          )}
        </div>

        {/* Mobile actions */}
        <div className="lg:hidden flex items-center gap-2">
          <ThemeToggle />
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
          >
            <Icon name={menuOpen ? "x" : "list"} className="text-[18px]" />
          </button>
        </div>
      </nav>

      {/* Mobile menu */}
      {menuOpen && (
        <div className="lg:hidden">
          <div
            className="fixed inset-0 top-[var(--navbar-height)] z-40"
            style={{ background: "rgba(0,0,0,0.45)" }}
            onClick={() => setMenuOpen(false)}
            aria-hidden="true"
          />
          <div
            id="mobile-menu"
            className="fixed top-[var(--navbar-height)] right-0 bottom-0 w-[min(300px,86vw)] z-50 flex flex-col px-6 py-6 border-l overflow-y-auto"
            style={{
              background: "var(--bg)",
              borderColor: "var(--line)",
            }}
          >
            <p className="eyebrow mb-3">Menu</p>
            <div className="flex flex-col">
              {LINKS.map((link) => {
                const active = isActive(pathname, link.href);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setMenuOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className="flex items-center justify-between py-3.5 border-b text-[15px] font-medium"
                    style={{
                      borderColor: "var(--line)",
                      color: active ? "var(--accent)" : "var(--text)",
                    }}
                  >
                    {link.label}
                    <Icon name="arrow-right" className="text-[14px] opacity-50" />
                  </Link>
                );
              })}
            </div>

            <div className="mt-8 flex flex-col gap-2.5">
              {session ? (
                <>
                  {(session.user?.role === "admin" || session.user?.role === "owner") && (
                    <Link href="/admin" onClick={() => setMenuOpen(false)} className="btn btn-primary w-full">
                      Admin panel
                    </Link>
                  )}
                  <Link href="/account" onClick={() => setMenuOpen(false)} className="btn btn-secondary w-full">
                    <Icon name="user" className="text-[15px]" />
                    Account
                  </Link>
                  <button type="button" onClick={() => signOut()} className="btn btn-ghost w-full">
                    Sign out
                  </button>
                </>
              ) : (
                <Link href="/auth/signin" onClick={() => setMenuOpen(false)} className="btn btn-primary w-full">
                  <Icon name="login" className="text-[15px]" />
                  Sign in
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
