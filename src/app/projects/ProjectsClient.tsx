"use client";

import Icon from "@/components/Icon";

interface Repo {
  name: string;
  description: string;
  url: string;
  language: string;
  stars: number;
  forks: number;
  watchers: number;
  langColor: string;
  updatedAt: string;
  pushedAt: string;
  topics: string[];
  visibility: string;
}

function timeAgo(dateStr: string): string {
  const now = new Date();
  const date = new Date(dateStr);
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  const years = Math.floor(months / 12);
  return `${years}y ago`;
}

function getRepoStatus(pushedAt: string): { label: string; color: string } {
  const now = new Date();
  const pushed = new Date(pushedAt);
  const daysSince = Math.floor(
    (now.getTime() - pushed.getTime()) / (1000 * 60 * 60 * 24)
  );

  if (daysSince <= 7) return { label: "Active", color: "var(--success)" };
  if (daysSince <= 30) return { label: "Maintained", color: "var(--warning)" };
  if (daysSince <= 90) return { label: "Stable", color: "var(--text-muted)" };
  return { label: "Archived", color: "var(--danger)" };
}

const COLS =
  "md:grid-cols-[minmax(0,1.15fr)_minmax(0,1.7fr)_52px_52px_104px_96px_72px]";

function Status({ pushedAt }: { pushedAt: string }) {
  const status = getRepoStatus(pushedAt);
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="inline-block h-1.5 w-1.5 shrink-0" style={{ background: status.color }} />
      {status.label}
    </span>
  );
}

export default function ProjectsClient({ repos }: { repos: Repo[] | null }) {
  if (!repos) {
    return (
      <div className="panel px-6 py-10 flex flex-col items-start gap-3">
        <p className="inline-flex items-center gap-2 text-sm" style={{ color: "var(--text-secondary)" }}>
          <Icon name="alert-triangle" className="text-[16px]" style={{ color: "var(--warning)" }} />
          Could not load repositories from GitHub right now.
        </p>
        <a
          href="https://github.com/0softwaredevelopment0?tab=repositories"
          target="_blank"
          rel="noopener"
          className="link-arrow"
        >
          View repositories on GitHub
          <Icon name="external-link" className="text-[13px]" />
        </a>
      </div>
    );
  }

  if (!repos.length) {
    return (
      <div className="panel px-6 py-10 text-sm" style={{ color: "var(--text-muted)" }}>
        No repositories found.
      </div>
    );
  }

  return (
    <div className="panel overflow-hidden">
      {/* Column headers */}
      <div
        className={`hidden md:grid ${COLS} gap-4 px-6 py-3 mono text-[10.5px] uppercase tracking-[0.12em]`}
        style={{ background: "var(--bg-inset)", color: "var(--text-muted)", borderBottom: "1px solid var(--line)" }}
      >
        <div>Name</div>
        <div>Description</div>
        <div>Stars</div>
        <div>Forks</div>
        <div>Language</div>
        <div>Status</div>
        <div>Updated</div>
      </div>

      {/* Rows */}
      {repos.map((repo, idx) => (
        <a
          key={repo.name}
          href={repo.url}
          target="_blank"
          rel="noopener"
          className={`row-link grid grid-cols-1 ${COLS} gap-x-4 gap-y-2 px-5 md:px-6 py-4`}
          style={{ borderTop: idx > 0 ? "1px solid var(--line)" : undefined }}
        >
          {/* Name */}
          <div className="flex items-center gap-2 min-w-0">
            <Icon name="git-branch" className="text-[14px]" style={{ color: "var(--text-muted)" }} />
            <span className="row-title font-medium truncate transition-colors">{repo.name}</span>
            {repo.visibility !== "public" && <span className="badge">{repo.visibility}</span>}
          </div>

          {/* Description */}
          <div className="text-sm leading-relaxed line-clamp-2 md:line-clamp-2" style={{ color: "var(--text-secondary)" }}>
            {repo.description}
          </div>

          {/* Stats (desktop) */}
          <div className="hidden md:flex items-center gap-1.5 mono text-xs" style={{ color: "var(--text-muted)" }}>
            <Icon name="star" className="text-[13px]" />
            {repo.stars}
          </div>
          <div className="hidden md:flex items-center gap-1.5 mono text-xs" style={{ color: "var(--text-muted)" }}>
            <Icon name="git-fork" className="text-[13px]" />
            {repo.forks}
          </div>
          <div className="hidden md:flex items-center gap-1.5 text-xs min-w-0" style={{ color: "var(--text-muted)" }}>
            <span className="inline-block w-2 h-2 rounded-full shrink-0" style={{ background: repo.langColor }} />
            <span className="truncate">{repo.language}</span>
          </div>
          <div className="hidden md:flex items-center text-xs" style={{ color: "var(--text-secondary)" }}>
            <Status pushedAt={repo.pushedAt} />
          </div>
          <div className="hidden md:flex items-center mono text-[11px]" style={{ color: "var(--text-muted)" }}>
            {timeAgo(repo.updatedAt)}
          </div>

          {/* Meta (mobile) */}
          <div
            className="md:hidden flex flex-wrap items-center gap-x-4 gap-y-1.5 pl-[22px] mono text-[11px]"
            style={{ color: "var(--text-muted)" }}
          >
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-2 h-2 rounded-full" style={{ background: repo.langColor }} />
              {repo.language}
            </span>
            <span className="inline-flex items-center gap-1">
              <Icon name="star" className="text-[12px]" />
              {repo.stars}
            </span>
            <span className="inline-flex items-center gap-1">
              <Icon name="git-fork" className="text-[12px]" />
              {repo.forks}
            </span>
            <Status pushedAt={repo.pushedAt} />
            <span>{timeAgo(repo.updatedAt)}</span>
          </div>
        </a>
      ))}
    </div>
  );
}
