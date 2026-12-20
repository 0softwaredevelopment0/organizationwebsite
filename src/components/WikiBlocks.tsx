import type { WikiBlock } from "@/lib/wiki-types";

// Renders wiki content blocks as plain React elements (no raw HTML), so
// admin-authored content is XSS-safe by construction. Shared by the public
// wiki article page and the admin editor's live preview.
export default function WikiBlocks({ blocks }: { blocks: WikiBlock[] }) {
  if (blocks.length === 0) {
    return (
      <p className="text-sm italic" style={{ color: "var(--text-muted)" }}>
        This article has no content yet.
      </p>
    );
  }

  return (
    <>
      {blocks.map((block, i) => {
        switch (block.type) {
          case "h2":
            return (
              <h2 key={i} className="text-2xl font-bold mt-10 mb-4" style={{ color: "var(--text-primary)" }}>
                {block.text}
              </h2>
            );
          case "h3":
            return (
              <h3 key={i} className="text-xl font-semibold mt-8 mb-3" style={{ color: "var(--text-primary)" }}>
                {block.text}
              </h3>
            );
          case "list":
            return (
              <ul key={i} className="mb-6 space-y-2">
                {block.items.map((item, j) => (
                  <li key={j} className="flex gap-2 leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                    <span style={{ color: "var(--accent-cyan)" }}>•</span>
                    <span className="whitespace-pre-wrap">{item}</span>
                  </li>
                ))}
              </ul>
            );
          case "code":
            return (
              <pre
                key={i}
                className="mb-6 p-4 rounded-xl overflow-x-auto text-sm font-mono"
                style={{ background: "var(--code-bg)", border: "1px solid var(--border-color)" }}
              >
                <code style={{ color: "var(--accent-cyan)" }}>{block.text}</code>
              </pre>
            );
          case "note":
            return (
              <div
                key={i}
                className="mb-6 p-4 rounded-xl text-sm flex gap-3"
                style={{
                  background: "rgba(0, 212, 255, 0.07)",
                  border: "1px solid rgba(0, 212, 255, 0.25)",
                  color: "var(--text-secondary)",
                }}
              >
                <i className="fa-solid fa-circle-info mt-0.5" style={{ color: "var(--accent-cyan)" }}></i>
                <span className="whitespace-pre-wrap">{block.text}</span>
              </div>
            );
          case "p":
          default:
            return (
              <p key={i} className="mb-4 leading-relaxed whitespace-pre-wrap" style={{ color: "var(--text-secondary)" }}>
                {"text" in block ? block.text : ""}
              </p>
            );
        }
      })}
    </>
  );
}
