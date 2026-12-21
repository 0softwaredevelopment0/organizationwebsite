import Link from "next/link";
import GitHubProjects from "@/components/GitHubProjects";
import Icon from "@/components/Icon";

const GITHUB_ORG = "https://github.com/0softwaredevelopment0";
const DISCORD_INVITE = "https://discord.com/invite/ASfVV3gCcM";

async function getRepoCount() {
  try {
    const headers: HeadersInit = {};
    if (process.env.GITHUB_TOKEN) {
      headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    }
    const res = await fetch("https://api.github.com/orgs/0softwaredevelopment0/repos?per_page=100", {
      headers,
      next: { revalidate: 300 },
    });
    if (!res.ok) return 0;
    const repos = await res.json();
    return Array.isArray(repos) ? repos.length : 0;
  } catch {
    return 0;
  }
}

const PILLARS = [
  {
    tag: "Build",
    title: "Tools people run every day",
    desc: "Applications, plugins, mods and utilities across desktop, web and game platforms — from Minecraft server plugins to Rust launchers.",
  },
  {
    tag: "Share",
    title: "Open by default",
    desc: "Every repository is public on GitHub under AGPL-3.0. Issues, discussions and pull requests are open to anyone.",
  },
  {
    tag: "Maintain",
    title: "Built to keep working",
    desc: "Shared conventions, code style and build tooling keep releases consistent and predictable across the organization.",
  },
];

const STACK = ["Java", "Rust", "TypeScript", "Git", "Paper API", "NeoForge", "SQL", "Gradle", "Cargo", "Bash"];

const ELSEWHERE = [
  { href: GITHUB_ORG, label: "GitHub", meta: "/0softwaredevelopment0", icon: "github" },
  { href: DISCORD_INVITE, label: "Discord", meta: "discord.com/invite/ASfVV3gCcM", icon: "discord" },
  { href: `${GITHUB_ORG}?tab=repositories`, label: "Repositories", meta: "All public repos", icon: "git-branch" },
  {
    href: "https://github.com/0softwaredevelopment0/.github/discussions",
    label: "Discussions",
    meta: "Questions & ideas",
    icon: "comment",
  },
];

export default async function HomePage() {
  const repoCount = await getRepoCount();
  return (
    <div>
      {/* HERO */}
      <section className="blueprint border-b" style={{ borderColor: "var(--line)" }}>
        <div className="wrap grid gap-14 py-16 md:py-24 lg:grid-cols-[minmax(0,1.2fr)_minmax(360px,0.9fr)] lg:items-end">
          <div>
            <p className="eyebrow">Open-source software organization</p>
            <h1 className="font-display font-bold tracking-[-0.04em] leading-[0.9] mt-6 text-[clamp(3rem,8vw,5.75rem)]">
              <span className="block">Software</span>
              <span className="block">Development</span>
            </h1>
            <p className="lede mt-7 text-[17px] max-w-[54ch]">
              We build open-source tools, plugins and utilities — launchers, messengers,
              Minecraft mods and more, designed, shipped and maintained in public.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link href="/projects" className="btn btn-primary">
                Browse projects
                <Icon name="arrow-right" className="text-[15px]" />
              </Link>
              <a href={DISCORD_INVITE} target="_blank" rel="noopener" className="btn btn-secondary">
                <Icon name="discord" className="text-[16px]" />
                Join the Discord
              </a>
              <a
                href={GITHUB_ORG}
                target="_blank"
                rel="noopener"
                className="link-arrow ml-1"
              >
                <Icon name="github" className="text-[15px]" />
                GitHub
                <Icon name="external-link" className="text-[12px]" />
              </a>
            </div>
          </div>

          {/* Title block — the hero's signature */}
          <aside className="title-block" aria-label="Organization at a glance">
            <div className="title-block-head">
              <span>Spec / 0softwaredevelopment0</span>
              <span className="inline-flex items-center gap-1.5" style={{ color: "var(--success)" }}>
                <span className="inline-block h-1.5 w-1.5" style={{ background: "currentColor" }} />
                Active
              </span>
            </div>
            <dl className="m-0">
              <div className="title-block-row">
                <dt>Organization</dt>
                <dd className="mono text-[13px]">0softwaredevelopment0</dd>
              </div>
              <div className="title-block-row">
                <dt>Public repos</dt>
                <dd>
                  <Link href="/projects" className="underline underline-offset-2 decoration-[var(--line)] hover:decoration-[var(--accent)]">
                    {repoCount > 0 ? repoCount : "—"} repositories
                  </Link>
                </dd>
              </div>
              <div className="title-block-row">
                <dt>Primary stack</dt>
                <dd>Java · Rust · TypeScript</dd>
              </div>
              <div className="title-block-row">
                <dt>License</dt>
                <dd>
                  <a
                    href={`${GITHUB_ORG}/OrganizationWebsite/blob/main/LICENSE.md`}
                    target="_blank"
                    rel="noopener"
                    className="underline underline-offset-2 decoration-[var(--line)] hover:decoration-[var(--accent)]"
                  >
                    AGPL-3.0
                  </a>
                </dd>
              </div>
              <div className="title-block-row">
                <dt>Source</dt>
                <dd className="mono text-[12.5px]">
                  <a
                    href={GITHUB_ORG}
                    target="_blank"
                    rel="noopener"
                    className="underline underline-offset-2 decoration-[var(--line)] hover:decoration-[var(--accent)]"
                  >
                    github.com/0softwaredevelopment0
                  </a>
                </dd>
              </div>
            </dl>
          </aside>
        </div>
      </section>

      {/* ABOUT */}
      <section className="section" id="about" style={{ borderTop: 0 }}>
        <div className="wrap">
          <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="eyebrow">About</p>
              <h2 className="section-title">A small org, run like a workshop.</h2>
            </div>
            <p className="lede text-[15px] md:max-w-[40ch]">
              A community of developers turning ideas into open-source software — and keeping it
              maintained after the first release.
            </p>
          </div>

          <div className="mt-12 grid md:grid-cols-3 border-t" style={{ borderColor: "var(--line)" }}>
            {PILLARS.map((pillar, i) => (
              <div
                key={pillar.tag}
                className={[
                  "pt-6 pb-6 md:pb-0",
                  i > 0 ? "border-t md:border-t-0 md:border-l" : "",
                  i > 0 ? "md:pl-8 md:pr-4" : "md:pr-8",
                  i < PILLARS.length - 1 ? "md:pr-8" : "",
                ].join(" ")}
                style={{ borderColor: "var(--line)" }}
              >
                <p className="mono text-[11px] font-medium uppercase tracking-[0.14em]" style={{ color: "var(--text-muted)" }}>
                  {pillar.tag}
                </p>
                <h3 className="mt-2.5 font-display text-[19px] font-semibold tracking-[-0.015em]">
                  {pillar.title}
                </h3>
                <p className="mt-2 text-[15px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                  {pillar.desc}
                </p>
              </div>
            ))}
          </div>

          {/* Stack */}
          <div className="mt-14">
            <p className="eyebrow mb-4">Stack we work in</p>
            <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 border-l border-t" style={{ borderColor: "var(--line)" }}>
              {STACK.map((item) => (
                <li
                  key={item}
                  className="flex items-center gap-2.5 px-4 py-3 border-r border-b mono text-[12.5px]"
                  style={{ borderColor: "var(--line)", color: "var(--text-secondary)" }}
                >
                  <span className="inline-block h-1 w-1 shrink-0" style={{ background: "var(--accent)" }} />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* PROJECTS */}
      <section className="section" id="projects">
        <div className="wrap">
          <div className="flex items-end justify-between gap-6">
            <div>
              <p className="eyebrow">Projects</p>
              <h2 className="section-title">What we&apos;re shipping.</h2>
            </div>
            <Link href="/projects" className="link-arrow hidden sm:inline-flex shrink-0">
              All repositories
              <Icon name="arrow-right" className="text-[15px]" />
            </Link>
          </div>
          <p className="lede mt-4">
            The most-starred repositories, pulled live from the organization&apos;s GitHub.
          </p>
          <div className="mt-10">
            <GitHubProjects />
          </div>
        </div>
      </section>

      {/* COMMUNITY */}
      <section className="section" id="discord">
        <div className="wrap">
          <div className="panel p-7 sm:p-10 grid gap-8 lg:grid-cols-[1fr_auto] lg:items-center">
            <div>
              <p className="eyebrow">Community</p>
              <h2 className="section-title">Talk to the people who build it.</h2>
              <p className="lede mt-4">
                Questions, bug reports, feature ideas or just a chat — the Discord server is where
                updates land first. Messages from the server also show up in the site chat.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row lg:flex-col gap-3">
              <Link href="/chat" className="btn btn-primary">
                Open site chat
                <Icon name="arrow-right" className="text-[15px]" />
              </Link>
              <a href={DISCORD_INVITE} target="_blank" rel="noopener" className="btn btn-secondary">
                <Icon name="discord" className="text-[16px]" />
                Join Discord
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* ELSEWHERE */}
      <section className="section" id="contact">
        <div className="wrap">
          <p className="eyebrow">Elsewhere</p>
          <h2 className="section-title">Find us.</h2>
          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-l border-t" style={{ borderColor: "var(--line)" }}>
            {ELSEWHERE.map((link) => (
              <a
                key={link.label}
                href={link.href}
                target="_blank"
                rel="noopener"
                className="group flex items-center justify-between gap-3 px-5 py-5 border-r border-b transition-colors hover:bg-[var(--hover-bg)]"
                style={{ borderColor: "var(--line)" }}
              >
                <span className="min-w-0">
                  <span className="flex items-center gap-2 font-display font-semibold text-[16px]">
                    <Icon name={link.icon} className="text-[15px]" style={{ color: "var(--text-muted)" }} />
                    {link.label}
                  </span>
                  <span className="block mt-1 pl-[23px] mono text-[11px] truncate" style={{ color: "var(--text-muted)" }}>
                    {link.meta}
                  </span>
                </span>
                <Icon
                  name="external-link"
                  className="text-[14px] transition-colors group-hover:text-[var(--accent)]"
                  style={{ color: "var(--text-muted)" }}
                />
              </a>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
