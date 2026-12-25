import React from "react";
import { marked, type Tokens } from "marked";
import Icon from "@/components/Icon";
import WikiLink from "@/components/WikiLink";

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
        return <strong key={key}>{renderInline(token.tokens as Token[] | undefined, key)}</strong>;
      case "em":
        return <em key={key}>{renderInline(token.tokens as Token[] | undefined, key)}</em>;
      case "del":
        return <del key={key}>{renderInline(token.tokens as Token[] | undefined, key)}</del>;
      case "codespan":
        return <code key={key}>{String(token.text ?? "")}</code>;
      case "br":
        return <br key={key} />;
      case "link": {
        const href = token.href;
        const children = renderInline(token.tokens as Token[] | undefined, key) ?? String(token.text ?? "");
        if (!isSafeHref(href)) return <React.Fragment key={key}>{children}</React.Fragment>;
        return (
          <WikiLink
            key={key}
            href={href}
            title={typeof token.title === "string" ? token.title : undefined}
          >
            {children}
          </WikiLink>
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

type RenderContext = {
  slug: (text: string) => string;
};

// Plain-text content of inline tokens, used to derive heading anchors.
function plainText(tokens: Token[] | undefined): string {
  if (!tokens || tokens.length === 0) return "";
  return tokens
    .map((token) => {
      if (Array.isArray(token.tokens) && token.tokens.length > 0) {
        return plainText(token.tokens as Token[]);
      }
      if (token.type === "br") return " ";
      if (token.type === "image") return typeof token.text === "string" ? token.text : "";
      return typeof token.text === "string" ? token.text : "";
    })
    .join("");
}

// GitHub-style heading slugs: lowercase, punctuation stripped, spaces -> hyphens,
// duplicates suffixed with -1, -2, ...
function createSlugger(): (text: string) => string {
  const seen = new Map<string, number>();
  return (text: string) => {
    const base =
      text
        .toLowerCase()
        .trim()
        .replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, "")
        .replace(/\s+/g, "-") || "section";
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}-${count}`;
  };
}

function renderTable(token: Token, key: string): React.ReactNode {
  const header = Array.isArray(token.header) ? (token.header as Token[]) : [];
  const rows = Array.isArray(token.rows) ? (token.rows as Token[][]) : [];
  return (
    <div key={key} className="overflow-x-auto">
      <table>
        <thead>
          <tr>
            {header.map((cell, i) => (
              <th key={i}>
                {renderInline((cell.tokens as Token[] | undefined) ?? [cell], `${key}-h${i}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r}>
              {row.map((cell, c) => (
                <td key={c}>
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

function renderBlock(token: Token, key: string, ctx: RenderContext): React.ReactNode {
  switch (token.type) {
    case "space":
      return null;
    case "heading": {
      const depth = Math.min(6, Math.max(1, Number(token.depth) || 1));
      const headingTokens = token.tokens as Token[] | undefined;
      const children = renderInline(headingTokens, key);
      const id = ctx.slug(plainText(headingTokens) || String(token.text ?? ""));
      const Tag = (`h${Math.min(depth, 4)}`) as "h1" | "h2" | "h3" | "h4";
      return (
        <Tag key={key} id={id}>
          {children}
        </Tag>
      );
    }
    case "paragraph":
      return <p key={key}>{renderInline(token.tokens as Token[] | undefined, key)}</p>;
    case "text":
      return <p key={key}>{renderInline((token.tokens as Token[] | undefined) ?? [token], key)}</p>;
    case "blockquote":
      return (
        <blockquote key={key}>
          <Icon name="info" className="mt-1 shrink-0 text-[16px]" style={{ color: "var(--accent)" }} />
          <div className="min-w-0 flex-1 [&>p]:mb-2 [&>p:last-child]:mb-0 [&>h1]:mt-0 [&>h2]:mt-0 [&>h3]:mt-0">
            {Array.isArray(token.tokens)
              ? (token.tokens as Token[]).map((child, i) => renderBlock(child, `${key}-q${i}`, ctx))
              : null}
          </div>
        </blockquote>
      );
    case "code": {
      const text = String(token.text ?? "");
      const lang = typeof token.lang === "string" ? token.lang.trim() : "";
      return (
        <pre key={key}>
          <code data-lang={lang || undefined}>{text}</code>
        </pre>
      );
    }
    case "list": {
      const ordered = Boolean(token.ordered);
      const items = Array.isArray(token.items) ? (token.items as Token[]) : [];
      const start =
        ordered && typeof token.start === "number" && token.start !== 1 ? token.start : undefined;
      return ordered ? (
        <ol key={key} start={start}>
          {items.map((item, i) => renderListItem(item, `${key}-${i}`, ctx, true))}
        </ol>
      ) : (
        <ul key={key}>
          {items.map((item, i) => renderListItem(item, `${key}-${i}`, ctx, false))}
        </ul>
      );
    }
    case "hr":
      return <hr key={key} />;
    case "table":
      return renderTable(token, key);
    case "html":
      return (
        <p key={key} className="whitespace-pre-wrap">
          {String(token.text ?? "")}
        </p>
      );
    default:
      if (Array.isArray(token.tokens) && token.tokens.length > 0) {
        return <p key={key}>{renderInline(token.tokens as Token[], key)}</p>;
      }
      if (typeof token.text === "string" && token.text.trim()) {
        return <p key={key}>{token.text}</p>;
      }
      return null;
  }
}

function renderListItem(item: Token, key: string, ctx: RenderContext, ordered = true): React.ReactNode {
  const childTokens = Array.isArray(item.tokens) ? (item.tokens as Token[]) : [];
  const parts: React.ReactNode[] = [];
  childTokens.forEach((child, i) => {
    if (child.type === "list") {
      parts.push(renderBlock(child, `${key}-l${i}`, ctx));
    } else if (child.type === "paragraph" || child.type === "text") {
      parts.push(
        <React.Fragment key={`${key}-p${i}`}>
          {renderInline((child.tokens as Token[] | undefined) ?? [child], `${key}-p${i}`)}
        </React.Fragment>
      );
    } else {
      parts.push(renderBlock(child, `${key}-b${i}`, ctx));
    }
  });
  return (
    <li key={key} style={{ listStyleType: ordered ? undefined : "square" }}>
      {parts}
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
      <div className="doc">
        <p className="whitespace-pre-wrap">{content}</p>
      </div>
    );
  }

  const ctx: RenderContext = { slug: createSlugger() };
  return <div className="doc">{tokens.map((token, i) => renderBlock(token, `b${i}`, ctx))}</div>;
}
