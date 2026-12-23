"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import WikiLink from "@/components/WikiLink";
import WikiIcon from "@/components/WikiIcon";
import type { WikiDirectoryNode } from "@/lib/wiki-tree";

function countTree(node: WikiDirectoryNode): { articles: number; directories: number } {
  let articles = node.articles.length;
  let directories = node.children.length;
  for (const child of node.children) {
    const nested = countTree(child);
    articles += nested.articles;
    directories += nested.directories;
  }
  return { articles, directories };
}

export default function WikiTreeView({ roots }: { roots: WikiDirectoryNode[] }) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const toggle = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const renderNode = (node: WikiDirectoryNode, depth: number) => {
    const isCollapsed = collapsed.has(node.id);
    const isRoot = node.isRoot;
    const totals = countTree(node);
    const hasContent = node.children.length > 0 || node.articles.length > 0;

    return (
      <div key={node.id} className={depth > 0 ? "mt-5" : ""}>
        <div
          className="flex items-start gap-3 pb-4 border-b"
          style={{ borderColor: depth === 0 ? "var(--line-strong)" : "var(--line)" }}
        >
          <button
            type="button"
            onClick={() => toggle(node.id)}
            aria-label={isCollapsed ? `Expand ${node.name}` : `Collapse ${node.name}`}
            aria-expanded={!isCollapsed}
            disabled={!hasContent}
            className="mt-1.5 w-6 h-6 rounded-[3px] inline-flex items-center justify-center shrink-0 text-xs transition-colors disabled:opacity-30"
            style={{ color: "var(--text-muted)", border: "1px solid var(--border-color)", background: "var(--bg-card)" }}
          >
            <Icon name={isCollapsed ? "chevron-right" : "chevron-down"} />
          </button>
          <span
            className="inline-flex items-center justify-center w-10 h-10 rounded-[3px] border shrink-0 text-[20px]"
            style={{
              borderColor: "var(--border-color)",
              background: "var(--bg-card)",
              color: isRoot ? "var(--accent)" : "var(--text-secondary)",
            }}
          >
            <WikiIcon name={node.icon} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2
                className={
                  isRoot
                    ? "font-display text-2xl font-semibold tracking-[-0.02em]"
                    : "font-display text-xl font-semibold tracking-[-0.02em]"
                }
              >
                {node.isRoot ? "/" : node.name}
              </h2>
              {isRoot && (
                <span
                  className="mono text-[10px] uppercase tracking-[0.12em] px-2 py-0.5 rounded-[2px] border"
                  style={{ color: "var(--text-muted)", borderColor: "var(--line)" }}
                >
                  Root
                </span>
              )}
            </div>
            {node.description && (
              <p className="mt-1 text-sm" style={{ color: "var(--text-muted)" }}>
                {node.description}
              </p>
            )}
            <p className="mt-1 mono text-[10px] uppercase tracking-[0.1em]" style={{ color: "var(--text-muted)" }}>
              {totals.directories} director{totals.directories === 1 ? "y" : "ies"} · {totals.articles} article
              {totals.articles === 1 ? "" : "s"}
            </p>
          </div>
        </div>

        {!isCollapsed && (
          <div className={depth > 0 ? "pt-2" : "pt-2"}>
            {node.articles.length > 0 && (
              <div>
                {node.articles.map((article) => (
                  <WikiLink
                    key={article.slug}
                    href={`/wiki/${article.slug}`}
                    className="row-link group flex items-center justify-between gap-4 px-2 sm:px-3 py-4 border-b"
                    style={{ borderColor: "var(--line)" }}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <WikiIcon
                        name={article.icon}
                        className="text-[16px]"
                        style={{ color: "var(--text-muted)" }}
                      />
                      <span className="row-title font-medium truncate transition-colors">{article.title}</span>
                    </span>
                    <span
                      className="flex items-center gap-4 shrink-0 mono text-[11px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <span className="hidden sm:inline">Updated {article.updated}</span>
                      <Icon
                        name="arrow-right"
                        className="text-[15px] transition-transform group-hover:translate-x-1"
                      />
                    </span>
                  </WikiLink>
                ))}
              </div>
            )}

            {node.children.length > 0 && (
              <div
                className="mt-4 ml-3 sm:ml-6 pl-3 sm:pl-6 border-l"
                style={{ borderColor: "var(--line)" }}
              >
                {node.children.map((child) => renderNode(child, depth + 1))}
              </div>
            )}

            {!hasContent && (
              <p className="py-4 text-sm" style={{ color: "var(--text-muted)" }}>
                Empty directory.
              </p>
            )}
          </div>
        )}
      </div>
    );
  };

  if (roots.length === 0) {
    return (
      <p className="text-sm" style={{ color: "var(--text-muted)" }}>
        No wiki directories yet.
      </p>
    );
  }

  return <div>{roots.map((root) => renderNode(root, 0))}</div>;
}
