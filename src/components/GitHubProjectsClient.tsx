"use client";

import Icon from "@/components/Icon";

interface Repo {
  name: string;
  description: string;
  url: string;
  language: string;
  stars: number;
  langColor: string;
}

export default function GitHubProjectsClient({ repos }: { repos: Repo[] | null }) {
  if (!repos) {
    return (
      <div className="panel px-6 py-10 flex flex-col items-start gap-3">
        <p className="inline-flex items-center gap-2 text-sm" style={{ color: "var(--text-secondary)" }}>
          <Icon name="alert-triangle" className="text-[16px]" style={{ color: "var(--warning)" }} />
          Could not load repositories from GitHub right now.
        </p>
        <a
          href="https://github.com/0softwaredevelopment0"
          target="_blank"
          rel="noopener"
          className="link-arrow"
        >
          View the organization on GitHub
          <Icon name="external-link" className="text-[13px]" />
        </a>
      </div>
    );
  }

  if (!repos.length) {
    return (
      <div className="panel px-6 py-10 text-sm" style={{ color: "var(--text-muted)" }}>
        No repositories found yet.
      </div>
    );
  }

  return (
    <div className="panel overflow-hidden">
      {repos.map((repo, idx) => (
        <a
          key={repo.name}
          href={repo.url}
          target="_blank"
          rel="noopener"
          className="row-link grid gap-x-6 gap-y-3 px-5 sm:px-6 py-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
          style={idx > 0 ? { borderTop: "1px solid var(--line)" } : undefined}
        >
          <div className="min-w-0">
            <div className="flex items-baseline gap-2.5">
              <span className="mono text-[11px] tabular-nums" style={{ color: "var(--text-muted)" }}>
                {String(idx + 1).padStart(2, "0")}
              </span>
              <h3 className="row-title font-display text-[17px] font-semibold tracking-[-0.015em] truncate transition-colors">
                {repo.name}
              </h3>
            </div>
            <p
              className="mt-1.5 pl-[26px] text-sm leading-relaxed line-clamp-2 max-w-[72ch]"
              style={{ color: "var(--text-secondary)" }}
            >
              {repo.description}
            </p>
          </div>

          <div
            className="flex items-center gap-5 pl-[26px] sm:pl-0 mono text-[11.5px] whitespace-nowrap"
            style={{ color: "var(--text-muted)" }}
          >
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block w-2 h-2 rounded-full"
                style={{ background: repo.langColor }}
              />
              {repo.language}
            </span>
            <span className="inline-flex items-center gap-1.5" aria-label={`${repo.stars} stars`}>
              <Icon name="star" className="text-[13px]" />
              {repo.stars}
            </span>
            <Icon name="arrow-right" className="text-[15px]" style={{ color: "var(--accent)" }} />
          </div>
        </a>
      ))}
    </div>
  );
}
