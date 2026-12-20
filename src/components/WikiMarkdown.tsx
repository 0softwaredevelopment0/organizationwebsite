import React from "react";
import { marked, type Tokens } from "marked";

// Renders admin-authored Markdown as React elements (no raw HTML output), so
// the content is XSS-safe by construction. Raw HTML in Markdown is shown as
// plain text and links/images are limited to safe URL schemes. Shared by the
// public wiki article page and the admin editor's live preview.

type Token = Tokens.Generic & Record<string, unknown>;

function isSafeHref(href: unknown): href is string {
  if (typeof href !== "string") return false;
  const value = href.trim();
  if (!value) return false;
  if (value.startsWith("#") || value.startsWith("/")) return true;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" || url.protocol === "mailto:";
  } catch {
    return false;
  }
}

function isSafeImageSrc(src: unknown): src is string {
  if (typeof src !== "string") return false;
  const value = src.trim();
  if (!value) return false;
  if (value.startsWith("/")) return true;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function renderInline(tokens: Token[] | undefined, keyPrefix: string): React.ReactNode {
  if (!tokens || tokens.length === 0) return null;
  return tokens.map((token, i) => {
    const key = `${keyPrefix}-${i}`;
    switch (token.type) {
      case "text": {
        if (Array.isArray(token.tokens) && token.tokens.length > 0) {
          return <React.Fragment key={key}>{renderInline(token.tokens as Token[], key)}</React.Fragment>;
        }
        return <React.Fragment key={key}>{String(token.text ?? "")}</React.Fragment>;
      }
      case "escape":
        return <React.Fragment key={key}>{String(token.text ?? "")}</React.Fragment>;
      case "strong":
        return (
          <strong key={key} style={{ color: "var(--text-primary)" }}>
            {renderInline(token.tokens as Token[] | undefined, key)}
          </strong>
        );
      case "em":
        return <em key={key}>{renderInline(token.tokens as Token[] | undefined, key)}</em>;
      case "del":
        return <del key={key}>{renderInline(token.tokens as Token[] | undefined, key)}</del>;
      case "codespan":
        return (
          <code
            key={key}
            className="px-1.5 py-0.5 rounded-md text-[0.9em] font-mono"
            style={{ background: "var(--code-bg)", color: "var(--accent-cyan)" }}
          >
            {String(token.text ?? "")}
          </code>
        );
      case "br":
        return <br key={key} />;
      case "link": {
        const href = token.href;
        const children = renderInline(token.tokens as Token[] | undefined, key) ?? String(token.text ?? "");
        if (!isSafeHref(href)) return <React.Fragment key={key}>{children}</React.Fragment>;
        const external = /^https?:\/\//i.test(href);
        return (
          <a
            key={key}
            href={href}
            title={typeof token.title === "string" ? token.title : undefined}
            target={external ? "_blank" : undefined}
            rel={external ? "noopener noreferrer" : undefined}
            className="underline underline-offset-2"
            style={{ color: "var(--accent-cyan)" }}
          >
            {children}
          </a>
        );
      }
      case "image": {
        const src = token.href;
        if (!isSafeImageSrc(src)) return null;
        return (
          <img
            key={key}
            src={src}
            alt={typeof token.text === "string" ? token.text : ""}
            title={typeof token.title === "string" ? token.title : undefined}
            className="max-w-full rounded-xl my-4"
          />
        );
      }
      case "checkbox":
        return (
          <input
            key={key}
            type="checkbox"
            checked={Boolean(token.checked)}
            readOnly
            className="mr-2 align-middle"
          />
        );
      case "html":
        return <React.Fragment key={key}>{String(token.text ?? "")}</React.Fragment>;
      default: {
        if (Array.isArray(token.tokens) && token.tokens.length > 0) {
          return <React.Fragment key={key}>{renderInline(token.tokens as Token[], key)}</React.Fragment>;
        }
        if (typeof token.text === "string") {
          return <React.Fragment key={key}>{token.text}</React.Fragment>;
        }
        return null;
      }
    }
  });
}

function renderTable(token: Token, key: string): React.ReactNode {
  const header = Array.isArray(token.header) ? (token.header as Token[]) : [];
  const rows = Array.isArray(token.rows) ? (token.rows as Token[][]) : [];
  return (
    <div key={key} className="mb-6 overflow-x-auto">
      <table className="w-full text-sm border-collapse">
        <thead>
          <tr>
            {header.map((cell, i) => (
              <th
                key={i}
                className="text-left font-semibold px-3 py-2 border-b"
                style={{ borderColor: "var(--border-color)", color: "var(--text-primary)" }}
              >
                {renderInline((cell.tokens as Token[] | undefined) ?? [cell], `${key}-h${i}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r}>
              {row.map((cell, c) => (
                <td
                  key={c}
                  className="px-3 py-2 border-b align-top"
                  style={{ borderColor: "var(--border-color)", color: "var(--text-secondary)" }}
                >
                  {renderInline((cell.tokens as Token[] | undefined) ?? [cell], `${key}-r${r}c${c}`)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function renderBlock(token: Token, key: string): React.ReactNode {
  switch (token.type) {
    case "space":
      return null;
    case "heading": {
      const depth = Math.min(6, Math.max(1, Number(token.depth) || 1));
      const children = renderInline(token.tokens as Token[] | undefined, key);
      if (depth === 1) {
        return (
          <h1 key={key} className="text-3xl font-extrabold mt-8 mb-4" style={{ color: "var(--text-primary)" }}>
            {children}
          </h1>
        );
      }
      if (depth === 2) {
        return (
          <h2 key={key} className="text-2xl font-bold mt-10 mb-4" style={{ color: "var(--text-primary)" }}>
            {children}
          </h2>
        );
      }
      if (depth === 3) {
        return (
          <h3 key={key} className="text-xl font-semibold mt-8 mb-3" style={{ color: "var(--text-primary)" }}>
            {children}
          </h3>
        );
      }
      return (
        <h4 key={key} className="text-lg font-semibold mt-6 mb-2" style={{ color: "var(--text-primary)" }}>
          {children}
        </h4>
      );
    }
    case "paragraph":
      return (
        <p key={key} className="mb-4 leading-relaxed" style={{ color: "var(--text-secondary)" }}>
          {renderInline(token.tokens as Token[] | undefined, key)}
        </p>
      );
    case "text":
      return (
        <p key={key} className="mb-4 leading-relaxed" style={{ color: "var(--text-secondary)" }}>
          {renderInline((token.tokens as Token[] | undefined) ?? [token], key)}
        </p>
      );
    case "blockquote":
      return (
        <blockquote
          key={key}
          className="mb-6 p-4 rounded-xl text-sm flex gap-3"
          style={{
            background: "rgba(0, 212, 255, 0.07)",
            border: "1px solid rgba(0, 212, 255, 0.25)",
            color: "var(--text-secondary)",
          }}
        >
          <i className="fa-solid fa-circle-info mt-0.5" style={{ color: "var(--accent-cyan)" }}></i>
          <div className="min-w-0 flex-1 space-y-2 [&>p]:mb-2 [&>p:last-child]:mb-0">
            {Array.isArray(token.tokens)
              ? (token.tokens as Token[]).map((child, i) => renderBlock(child, `${key}-q${i}`))
              : null}
          </div>
        </blockquote>
      );
    case "code": {
      const text = String(token.text ?? "");
      const lang = typeof token.lang === "string" ? token.lang.trim() : "";
      return (
        <pre
          key={key}
          className="mb-6 p-4 rounded-xl overflow-x-auto text-sm font-mono"
          style={{ background: "var(--code-bg)", border: "1px solid var(--border-color)" }}
        >
          <code style={{ color: "var(--accent-cyan)" }} data-lang={lang || undefined}>
            {text}
          </code>
        </pre>
      );
    }
    case "list": {
      const ordered = Boolean(token.ordered);
      const items = Array.isArray(token.items) ? (token.items as Token[]) : [];
      const listClass = ordered ? "list-decimal ml-6 mb-6 space-y-2" : "list-disc ml-6 mb-6 space-y-2";
      return (
        <div key={key} style={{ color: "var(--text-secondary)" }}>
          {ordered ? (
            <ol
              className={listClass}
              start={typeof token.start === "number" && token.start !== 1 ? token.start : undefined}
            >
              {items.map((item, i) => renderListItem(item, `${key}-${i}`, true))}
            </ol>
          ) : (
            <ul className={listClass}>
              {items.map((item, i) => renderListItem(item, `${key}-${i}`, false))}
            </ul>
          )}
        </div>
      );
    }
    case "hr":
      return <hr key={key} className="my-8" style={{ borderColor: "var(--border-color)" }} />;
    case "table":
      return renderTable(token, key);
    case "html":
      return (
        <p key={key} className="mb-4 leading-relaxed whitespace-pre-wrap" style={{ color: "var(--text-secondary)" }}>
          {String(token.text ?? "")}
        </p>
      );
    default:
      if (Array.isArray(token.tokens) && token.tokens.length > 0) {
        return (
          <p key={key} className="mb-4 leading-relaxed" style={{ color: "var(--text-secondary)" }}>
            {renderInline(token.tokens as Token[], key)}
          </p>
        );
      }
      if (typeof token.text === "string" && token.text.trim()) {
        return (
          <p key={key} className="mb-4 leading-relaxed" style={{ color: "var(--text-secondary)" }}>
            {token.text}
          </p>
        );
      }
      return null;
  }
}

function renderListItem(item: Token, key: string, ordered = true): React.ReactNode {
  const childTokens = Array.isArray(item.tokens) ? (item.tokens as Token[]) : [];
  const parts: React.ReactNode[] = [];
  const nested: React.ReactNode[] = [];
  childTokens.forEach((child, i) => {
    if (child.type === "list") {
      nested.push(renderBlock(child, `${key}-l${i}`));
    } else if (child.type === "paragraph" || child.type === "text") {
      parts.push(
        <React.Fragment key={`${key}-p${i}`}>
          {renderInline((child.tokens as Token[] | undefined) ?? [child], `${key}-p${i}`)}
        </React.Fragment>
      );
    } else {
      parts.push(renderBlock(child, `${key}-b${i}`));
    }
  });
  return (
    <li key={key} className="leading-relaxed pl-1" style={{ listStyleType: ordered ? undefined : "disc" }}>
      {parts}
      {nested}
    </li>
  );
}

export default function WikiMarkdown({ content }: { content: string }) {
  if (!content || content.trim().length === 0) {
    return (
      <p className="text-sm italic" style={{ color: "var(--text-muted)" }}>
        This article has no content yet.
      </p>
    );
  }

  let tokens: Token[] = [];
  try {
    tokens = marked.lexer(content) as unknown as Token[];
  } catch {
    return (
      <p className="mb-4 leading-relaxed whitespace-pre-wrap" style={{ color: "var(--text-secondary)" }}>
        {content}
      </p>
    );
  }

  return <>{tokens.map((token, i) => renderBlock(token, `b${i}`))}</>;
}
