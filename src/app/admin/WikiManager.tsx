"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import WikiBlocks from "@/components/WikiBlocks";
import {
  WIKI_BLOCK_TYPES,
  slugify,
  todayIso,
  type WikiArticle,
  type WikiBlock,
  type WikiBlockType,
  type WikiSection,
} from "@/lib/wiki-types";

interface AdminArticle extends WikiArticle {
  id: string;
  published: boolean;
  order: number;
}

interface AdminSection extends WikiSection {
  id: string;
  order: number;
}

interface ArticleDraft {
  id: string | null;
  title: string;
  slug: string;
  slugTouched: boolean;
  section: string;
  icon: string;
  updated: string;
  published: boolean;
  order: number;
  blocks: WikiBlock[];
}

interface SectionDraft {
  id: string | null;
  name: string;
  icon: string;
  description: string;
  order: string;
}

const inputStyle: React.CSSProperties = {
  background: "var(--bg-primary)",
  borderColor: "var(--border-color)",
  color: "var(--text-primary)",
};

const iconButtonStyle: React.CSSProperties = {
  borderColor: "var(--border-color)",
  color: "var(--text-secondary)",
  background: "var(--bg-card)",
};

const blockMeta = Object.fromEntries(
  WIKI_BLOCK_TYPES.map((t) => [t.type, t])
) as Record<WikiBlockType, (typeof WIKI_BLOCK_TYPES)[number]>;

function newBlock(type: WikiBlockType): WikiBlock {
  if (type === "list") return { type: "list", items: [""] };
  return { type, text: "" };
}

function cloneBlocks(blocks: WikiBlock[]): WikiBlock[] {
  return blocks.map((b) => (b.type === "list" ? { type: "list", items: [...b.items] } : { ...b }));
}

/** Drop empty blocks/items for preview and saving (keeps code formatting intact). */
function cleanBlocks(blocks: WikiBlock[]): WikiBlock[] {
  const result: WikiBlock[] = [];
  for (const block of blocks) {
    if (block.type === "list") {
      const items = block.items.filter((item) => item.trim().length > 0);
      if (items.length > 0) result.push({ type: "list", items });
    } else if (block.text.trim().length > 0) {
      result.push(
        block.type === "code" ? { type: "code", text: block.text } : { ...block, text: block.text }
      );
    }
  }
  return result;
}

function emptyDraft(section: string): ArticleDraft {
  return {
    id: null,
    title: "",
    slug: "",
    slugTouched: false,
    section,
    icon: "fa-solid fa-file-lines",
    updated: todayIso(),
    published: true,
    order: 0,
    blocks: [newBlock("p")],
  };
}

function draftFromArticle(article: AdminArticle): ArticleDraft {
  return {
    id: article.id,
    title: article.title,
    slug: article.slug,
    slugTouched: true,
    section: article.section,
    icon: article.icon,
    updated: article.updated,
    published: article.published,
    order: article.order,
    blocks: article.blocks.length > 0 ? cloneBlocks(article.blocks) : [newBlock("p")],
  };
}

async function readJson(res: Response) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || "Request failed");
  }
  return data;
}

export default function WikiManager() {
  const [sections, setSections] = useState<AdminSection[]>([]);
  const [articles, setArticles] = useState<AdminArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");

  const [draft, setDraft] = useState<ArticleDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const [showSections, setShowSections] = useState(false);
  const [sectionDraft, setSectionDraft] = useState<SectionDraft>({
    id: null,
    name: "",
    icon: "fa-solid fa-folder",
    description: "",
    order: "0",
  });
  const [sectionSaving, setSectionSaving] = useState(false);
  const [sectionError, setSectionError] = useState("");

  const flashNotice = useCallback((message: string) => {
    setNotice(message);
    window.setTimeout(() => {
      setNotice((current) => (current === message ? "" : current));
    }, 4000);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const res = await fetch("/api/admin/wiki");
      const data = await readJson(res);
      setSections(data.sections || []);
      setArticles(data.articles || []);
    } catch (err) {
      setLoadError((err as Error).message || "Failed to load wiki");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openNewArticle = () => {
    if (sections.length === 0) {
      setShowSections(true);
      setSectionError("Create a section before adding articles.");
      return;
    }
    setFormError("");
    setActionError("");
    setDraft(emptyDraft(sections[0].name));
  };

  const openArticle = (article: AdminArticle) => {
    setFormError("");
    setActionError("");
    setDraft(draftFromArticle(article));
  };

  const updateDraft = (patch: Partial<ArticleDraft>) => {
    setDraft((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const updateBlock = (index: number, block: WikiBlock) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const blocks = [...prev.blocks];
      blocks[index] = block;
      return { ...prev, blocks };
    });
  };

  const moveBlock = (index: number, direction: -1 | 1) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const target = index + direction;
      if (target < 0 || target >= prev.blocks.length) return prev;
      const blocks = [...prev.blocks];
      [blocks[index], blocks[target]] = [blocks[target], blocks[index]];
      return { ...prev, blocks };
    });
  };

  const duplicateBlock = (index: number) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const blocks = [...prev.blocks];
      blocks.splice(index + 1, 0, cloneBlocks([blocks[index]])[0]);
      return { ...prev, blocks };
    });
  };

  const removeBlock = (index: number) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const blocks = prev.blocks.filter((_, i) => i !== index);
      return { ...prev, blocks };
    });
  };

  const addBlock = (type: WikiBlockType) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return { ...prev, blocks: [...prev.blocks, newBlock(type)] };
    });
  };

  const changeBlockType = (index: number, type: WikiBlockType) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const current = prev.blocks[index];
      let next: WikiBlock;
      if (type === "list") {
        const items =
          current.type === "list"
            ? [...current.items]
            : current.text.split("\n").map((line) => line.trim()).filter(Boolean);
        next = { type: "list", items: items.length > 0 ? items : [""] };
      } else if (current.type === "list") {
        next = { type, text: current.items.join("\n") };
      } else {
        next = { type, text: current.text };
      }
      const blocks = [...prev.blocks];
      blocks[index] = next;
      return { ...prev, blocks };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft || saving) return;
    setSaving(true);
    setFormError("");
    try {
      const payload = {
        title: draft.title.trim(),
        slug: draft.slug.trim().toLowerCase() || slugify(draft.title),
        section: draft.section,
        icon: draft.icon.trim() || "fa-solid fa-file-lines",
        updated: draft.updated || todayIso(),
        published: draft.published,
        order: Number.isFinite(Number(draft.order)) ? Math.trunc(Number(draft.order)) : 0,
        blocks: cleanBlocks(draft.blocks),
      };
      const res = await fetch(draft.id ? `/api/admin/wiki/${draft.id}` : "/api/admin/wiki", {
        method: draft.id ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const saved: AdminArticle = await readJson(res);
      setArticles((prev) => {
        const exists = prev.some((a) => a.id === saved.id);
        const next = exists ? prev.map((a) => (a.id === saved.id ? saved : a)) : [saved, ...prev];
        return next.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
      });
      setDraft(null);
      flashNotice(draft.id ? "Article updated" : "Article created");
    } catch (err) {
      setFormError((err as Error).message || "Failed to save article");
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (article: AdminArticle) => {
    setActionError("");
    try {
      const res = await fetch(`/api/admin/wiki/${article.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ published: !article.published }),
      });
      const updated: AdminArticle = await readJson(res);
      setArticles((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
    } catch (err) {
      setActionError((err as Error).message || "Failed to update article");
    }
  };

  const handleDeleteArticle = async (article: AdminArticle) => {
    if (!confirm(`Delete article "${article.title}"? This cannot be undone.`)) return;
    setActionError("");
    try {
      const res = await fetch(`/api/admin/wiki/${article.id}`, { method: "DELETE" });
      await readJson(res);
      setArticles((prev) => prev.filter((a) => a.id !== article.id));
      flashNotice("Article deleted");
    } catch (err) {
      setActionError((err as Error).message || "Failed to delete article");
    }
  };

  const resetSectionDraft = () => {
    setSectionDraft({
      id: null,
      name: "",
      icon: "fa-solid fa-folder",
      description: "",
      order: String(sections.length),
    });
    setSectionError("");
  };

  const handleSaveSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sectionSaving) return;
    setSectionSaving(true);
    setSectionError("");
    try {
      const payload = {
        name: sectionDraft.name.trim(),
        icon: sectionDraft.icon.trim() || "fa-solid fa-folder",
        description: sectionDraft.description.trim(),
        order: Number.isFinite(Number(sectionDraft.order)) ? Math.trunc(Number(sectionDraft.order)) : 0,
      };
      const res = await fetch(
        sectionDraft.id ? `/api/admin/wiki/sections/${sectionDraft.id}` : "/api/admin/wiki/sections",
        {
          method: sectionDraft.id ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const saved: AdminSection = await readJson(res);
      if (sectionDraft.id) {
        const oldName = sections.find((s) => s.id === sectionDraft.id)?.name;
        setSections((prev) =>
          prev
            .map((s) => (s.id === saved.id ? saved : s))
            .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name))
        );
        if (oldName && oldName !== saved.name) {
          setArticles((prev) =>
            prev.map((a) => (a.section === oldName ? { ...a, section: saved.name } : a))
          );
          setDraft((prev) => (prev && prev.section === oldName ? { ...prev, section: saved.name } : prev));
        }
        flashNotice("Section updated");
      } else {
        setSections((prev) =>
          [...prev, saved].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name))
        );
        flashNotice("Section created");
      }
      resetSectionDraft();
    } catch (err) {
      setSectionError((err as Error).message || "Failed to save section");
    } finally {
      setSectionSaving(false);
    }
  };

  const handleDeleteSection = async (section: AdminSection) => {
    if (!confirm(`Delete section "${section.name}"?`)) return;
    setSectionError("");
    try {
      const res = await fetch(`/api/admin/wiki/sections/${section.id}`, { method: "DELETE" });
      await readJson(res);
      setSections((prev) => prev.filter((s) => s.id !== section.id));
      if (sectionDraft.id === section.id) resetSectionDraft();
      flashNotice("Section deleted");
    } catch (err) {
      setSectionError((err as Error).message || "Failed to delete section");
    }
  };

  const previewBlocks = useMemo(
    () => (draft ? cleanBlocks(draft.blocks) : []),
    [draft]
  );

  const grouped = useMemo(() => {
    const known = new Set(sections.map((s) => s.name));
    const groups = sections.map((section) => ({
      section,
      items: articles.filter((a) => a.section === section.name),
    }));
    const orphans = articles.filter((a) => !known.has(a.section));
    if (orphans.length > 0) {
      groups.push({
        section: {
          id: "__other",
          name: "Other",
          icon: "fa-solid fa-folder-open",
          description: "Articles whose section no longer exists",
          order: 9999,
        },
        items: orphans,
      });
    }
    return groups;
  }, [sections, articles]);

  if (loading && articles.length === 0 && sections.length === 0 && !loadError) {
    return (
      <div className="flex items-center justify-center py-16 text-sm" style={{ color: "var(--text-muted)" }}>
        <i className="fa-solid fa-spinner fa-spin mr-2"></i>
        Loading wiki...
      </div>
    );
  }

  if (loadError) {
    return (
      <div
        className="p-6 rounded-2xl border text-center"
        style={{ background: "var(--bg-card)", borderColor: "var(--border-color)" }}
      >
        <p className="text-sm mb-4" style={{ color: "var(--text-muted)" }}>{loadError}</p>
        <button
          onClick={load}
          className="px-5 py-2.5 rounded-full text-sm font-semibold transition-all hover:scale-105"
          style={{ background: "linear-gradient(135deg, var(--accent-cyan), var(--accent-purple))", color: "#fff" }}
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div>
      {notice && (
        <div
          className="mb-4 px-4 py-3 rounded-xl text-sm flex items-center gap-2"
          style={{ background: "rgba(16,185,129,0.1)", border: "1px solid rgba(16,185,129,0.25)", color: "var(--accent-green)" }}
        >
          <i className="fa-solid fa-circle-check"></i>
          {notice}
        </div>
      )}
      {actionError && (
        <div
          className="mb-4 px-4 py-3 rounded-xl text-sm flex items-center gap-2"
          style={{ background: "rgba(236,72,153,0.08)", border: "1px solid rgba(236,72,153,0.25)", color: "var(--accent-pink)" }}
        >
          <i className="fa-solid fa-circle-exclamation"></i>
          {actionError}
        </div>
      )}

      {draft ? (
        <form onSubmit={handleSave}>
          <div className="flex items-center justify-between gap-4 mb-6 flex-wrap">
            <h2 className="text-xl font-bold flex items-center gap-2">
              <i className="fa-solid fa-book" style={{ color: "var(--accent-cyan)" }}></i>
              {draft.id ? "Edit Article" : "New Article"}
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => { setDraft(null); setFormError(""); }}
                disabled={saving}
                className="px-4 py-2 rounded-xl text-sm font-semibold border transition-all hover:scale-105 disabled:opacity-50"
                style={{ borderColor: "var(--border-color)", color: "var(--text-secondary)" }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold transition-all hover:scale-105 disabled:opacity-50"
                style={{ background: "linear-gradient(135deg, var(--accent-cyan), var(--accent-purple))", color: "#fff" }}
              >
                {saving ? <i className="fa-solid fa-spinner fa-spin"></i> : <i className="fa-solid fa-floppy-disk"></i>}
                {saving ? "Saving..." : "Save Article"}
              </button>
            </div>
          </div>

          {formError && (
            <div
              className="mb-4 px-4 py-3 rounded-xl text-sm flex items-center gap-2"
              style={{ background: "rgba(236,72,153,0.08)", border: "1px solid rgba(236,72,153,0.25)", color: "var(--accent-pink)" }}
            >
              <i className="fa-solid fa-circle-exclamation"></i>
              {formError}
            </div>
          )}

          {/* Metadata */}
          <div
            className="p-5 rounded-2xl border mb-6 grid gap-4 md:grid-cols-2"
            style={{ background: "var(--bg-card)", borderColor: "var(--border-color)" }}
          >
            <div className="md:col-span-2">
              <label className="block text-sm font-semibold mb-2">Title</label>
              <input
                value={draft.title}
                onChange={(e) => {
                  const title = e.target.value;
                  setDraft((prev) =>
                    prev
                      ? { ...prev, title, slug: prev.slugTouched ? prev.slug : slugify(title) }
                      : prev
                  );
                }}
                className="w-full px-4 py-2.5 rounded-xl border text-sm"
                style={inputStyle}
                placeholder="Article title"
                required
                maxLength={200}
              />
            </div>

            <div>
              <label className="block text-sm font-semibold mb-2">Slug</label>
              <input
                value={draft.slug}
                onChange={(e) => updateDraft({ slug: e.target.value, slugTouched: true })}
                className="w-full px-4 py-2.5 rounded-xl border text-sm font-mono"
                style={inputStyle}
                placeholder="article-slug"
                maxLength={80}
              />
              <p className="text-[11px] mt-1.5" style={{ color: "var(--text-muted)" }}>
                URL: /wiki/{draft.slug || slugify(draft.title || "article")} · lowercase letters, numbers, hyphens
              </p>
            </div>

            <div>
              <label className="block text-sm font-semibold mb-2">Section</label>
              <select
                value={draft.section}
                onChange={(e) => updateDraft({ section: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border text-sm"
                style={inputStyle}
              >
                {sections.map((s) => (
                  <option key={s.id} value={s.name}>
                    {s.name}
                  </option>
                ))}
                {sections.length === 0 && <option value="">No sections</option>}
              </select>
            </div>

            <div>
              <label className="block text-sm font-semibold mb-2">Icon (Font Awesome class)</label>
              <div className="flex items-center gap-2">
                <span
                  className="inline-flex items-center justify-center w-10 h-10 rounded-xl border flex-shrink-0"
                  style={{ borderColor: "var(--border-color)", color: "var(--accent-cyan)", background: "var(--bg-primary)" }}
                >
                  <i className={draft.icon || "fa-solid fa-file-lines"}></i>
                </span>
                <input
                  value={draft.icon}
                  onChange={(e) => updateDraft({ icon: e.target.value })}
                  className="flex-1 px-4 py-2.5 rounded-xl border text-sm font-mono"
                  style={inputStyle}
                  placeholder="fa-solid fa-file-lines"
                  maxLength={100}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-semibold mb-2">Updated</label>
                <input
                  type="date"
                  value={draft.updated}
                  onChange={(e) => updateDraft({ updated: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl border text-sm"
                  style={inputStyle}
                />
              </div>
              <div>
                <label className="block text-sm font-semibold mb-2">Order</label>
                <input
                  type="number"
                  value={draft.order}
                  onChange={(e) => updateDraft({ order: Number(e.target.value) })}
                  className="w-full px-4 py-2.5 rounded-xl border text-sm"
                  style={inputStyle}
                />
              </div>
            </div>

            <div className="md:col-span-2 flex items-center gap-3">
              <input
                type="checkbox"
                id="wiki-published"
                checked={draft.published}
                onChange={(e) => updateDraft({ published: e.target.checked })}
              />
              <label htmlFor="wiki-published" className="text-sm">
                Published (visible on the public wiki)
              </label>
            </div>
          </div>

          {/* Blocks editor + live preview */}
          <div className="grid gap-6 lg:grid-cols-2 items-start">
            <div>
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-semibold text-sm uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
                  Content Blocks ({draft.blocks.length})
                </h3>
              </div>

              <div className="space-y-3">
                {draft.blocks.map((block, index) => {
                  const meta = blockMeta[block.type];
                  return (
                    <div
                      key={index}
                      className="p-4 rounded-xl border"
                      style={{ background: "var(--bg-card)", borderColor: "var(--border-color)" }}
                    >
                      <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
                        <div className="flex items-center gap-2">
                          <span
                            className="text-xs px-2 py-1 rounded-lg"
                            style={{ background: "var(--bg-primary)", color: "var(--accent-cyan)" }}
                          >
                            #{index + 1}
                          </span>
                          <select
                            value={block.type}
                            onChange={(e) => changeBlockType(index, e.target.value as WikiBlockType)}
                            className="px-2.5 py-1 rounded-lg border text-xs font-semibold"
                            style={inputStyle}
                            aria-label="Block type"
                          >
                            {WIKI_BLOCK_TYPES.map((t) => (
                              <option key={t.type} value={t.type}>
                                {t.label}
                              </option>
                            ))}
                          </select>
                          <i className={meta?.icon} style={{ color: "var(--text-muted)" }}></i>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => moveBlock(index, -1)}
                            disabled={index === 0}
                            title="Move up"
                            className="w-8 h-8 rounded-lg border text-xs transition-all hover:scale-105 disabled:opacity-30"
                            style={iconButtonStyle}
                          >
                            <i className="fa-solid fa-arrow-up"></i>
                          </button>
                          <button
                            type="button"
                            onClick={() => moveBlock(index, 1)}
                            disabled={index === draft.blocks.length - 1}
                            title="Move down"
                            className="w-8 h-8 rounded-lg border text-xs transition-all hover:scale-105 disabled:opacity-30"
                            style={iconButtonStyle}
                          >
                            <i className="fa-solid fa-arrow-down"></i>
                          </button>
                          <button
                            type="button"
                            onClick={() => duplicateBlock(index)}
                            title="Duplicate block"
                            className="w-8 h-8 rounded-lg border text-xs transition-all hover:scale-105"
                            style={iconButtonStyle}
                          >
                            <i className="fa-solid fa-copy"></i>
                          </button>
                          <button
                            type="button"
                            onClick={() => removeBlock(index)}
                            title="Delete block"
                            className="w-8 h-8 rounded-lg border text-xs transition-all hover:scale-105"
                            style={{ ...iconButtonStyle, color: "var(--accent-pink)", borderColor: "rgba(236,72,153,0.3)" }}
                          >
                            <i className="fa-solid fa-trash"></i>
                          </button>
                        </div>
                      </div>

                      {block.type === "list" ? (
                        <div>
                          <textarea
                            value={block.items.join("\n")}
                            onChange={(e) => updateBlock(index, { type: "list", items: e.target.value.split("\n") })}
                            className="w-full px-3 py-2.5 rounded-xl border text-sm min-h-[110px]"
                            style={inputStyle}
                            placeholder={"First item\nSecond item"}
                          />
                          <p className="text-[11px] mt-1.5" style={{ color: "var(--text-muted)" }}>
                            One list item per line
                          </p>
                        </div>
                      ) : block.type === "code" ? (
                        <textarea
                          value={block.text}
                          onChange={(e) => updateBlock(index, { type: "code", text: e.target.value })}
                          className="w-full px-3 py-2.5 rounded-xl border text-sm font-mono min-h-[110px]"
                          style={inputStyle}
                          placeholder="Code or command..."
                        />
                      ) : block.type === "p" || block.type === "note" ? (
                        <textarea
                          value={block.text}
                          onChange={(e) => updateBlock(index, { type: block.type, text: e.target.value } as WikiBlock)}
                          className="w-full px-3 py-2.5 rounded-xl border text-sm min-h-[90px]"
                          style={inputStyle}
                          placeholder={block.type === "note" ? "Note text..." : "Paragraph text..."}
                        />
                      ) : (
                        <input
                          value={block.text}
                          onChange={(e) => updateBlock(index, { type: block.type, text: e.target.value } as WikiBlock)}
                          className="w-full px-3 py-2.5 rounded-xl border text-sm font-semibold"
                          style={inputStyle}
                          placeholder={block.type === "h2" ? "Heading 2" : "Heading 3"}
                        />
                      )}
                    </div>
                  );
                })}

                {draft.blocks.length === 0 && (
                  <div
                    className="p-6 rounded-xl border text-center text-sm"
                    style={{ borderColor: "var(--border-color)", color: "var(--text-muted)" }}
                  >
                    No blocks yet — add one below.
                  </div>
                )}
              </div>

              <div className="mt-4">
                <p className="text-xs font-semibold uppercase tracking-wide mb-2" style={{ color: "var(--text-muted)" }}>
                  Add block
                </p>
                <div className="flex flex-wrap gap-2">
                  {WIKI_BLOCK_TYPES.map((t) => (
                    <button
                      key={t.type}
                      type="button"
                      onClick={() => addBlock(t.type)}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition-all hover:scale-105"
                      style={{
                        background: "var(--bg-card)",
                        borderColor: "var(--border-color)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <i className={t.icon} style={{ color: "var(--accent-cyan)" }}></i>
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Live preview */}
            <div className="lg:sticky lg:top-[90px]">
              <h3 className="font-semibold text-sm uppercase tracking-wide mb-3" style={{ color: "var(--text-muted)" }}>
                Live Preview
              </h3>
              <div
                className="p-6 rounded-2xl border max-h-[70vh] overflow-y-auto"
                style={{ background: "var(--bg-card)", borderColor: "var(--border-color)" }}
              >
                <div className="flex items-center gap-2 mb-2">
                  <i className={draft.icon || "fa-solid fa-file-lines"} style={{ color: "var(--accent-cyan)" }}></i>
                  <span className="text-xs uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
                    {draft.section || "Section"}
                  </span>
                  {!draft.published && (
                    <span
                      className="text-[10px] px-2 py-0.5 rounded-full"
                      style={{ background: "rgba(245,158,11,0.15)", color: "var(--accent-orange)" }}
                    >
                      Draft
                    </span>
                  )}
                </div>
                <h1 className="text-2xl md:text-3xl font-extrabold mb-1">
                  {draft.title || "Untitled article"}
                </h1>
                <div className="text-xs mb-6" style={{ color: "var(--text-muted)" }}>
                  Updated {draft.updated || todayIso()}
                </div>
                <WikiBlocks blocks={previewBlocks} />
              </div>
            </div>
          </div>
        </form>
      ) : (
        <div>
          <div className="flex items-center justify-between gap-4 mb-6 flex-wrap">
            <h2 className="text-xl font-bold">Wiki Management</h2>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => { setShowSections((v) => !v); setSectionError(""); }}
                className="flex items-center gap-2 px-4 py-2.5 rounded-full text-sm font-medium border transition-all hover:scale-105"
                style={{
                  background: showSections ? "var(--bg-primary)" : "var(--bg-card)",
                  borderColor: "var(--border-color)",
                  color: "var(--text-secondary)",
                }}
              >
                <i className="fa-solid fa-layer-group"></i>
                Sections
              </button>
              <button
                type="button"
                onClick={load}
                disabled={loading}
                className="flex items-center gap-2 px-4 py-2.5 rounded-full text-sm font-medium border transition-all hover:scale-105 disabled:opacity-50"
                style={{ background: "var(--bg-card)", borderColor: "var(--border-color)", color: "var(--text-muted)" }}
              >
                <i className={`fa-solid ${loading ? "fa-spinner fa-spin" : "fa-rotate"}`}></i>
                Refresh
              </button>
              <button
                type="button"
                onClick={openNewArticle}
                className="flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold transition-all hover:scale-105"
                style={{ background: "linear-gradient(135deg, var(--accent-cyan), var(--accent-purple))", color: "#fff" }}
              >
                <i className="fa-solid fa-plus"></i>
                New Article
              </button>
            </div>
          </div>

          {showSections && (
            <div
              className="p-5 rounded-2xl border mb-8"
              style={{ background: "var(--bg-card)", borderColor: "var(--border-color)" }}
            >
              <h3 className="font-semibold mb-4 flex items-center gap-2">
                <i className="fa-solid fa-layer-group" style={{ color: "var(--accent-cyan)" }}></i>
                Sections
              </h3>

              {sectionError && (
                <div
                  className="mb-4 px-4 py-3 rounded-xl text-sm flex items-center gap-2"
                  style={{ background: "rgba(236,72,153,0.08)", border: "1px solid rgba(236,72,153,0.25)", color: "var(--accent-pink)" }}
                >
                  <i className="fa-solid fa-circle-exclamation"></i>
                  {sectionError}
                </div>
              )}

              <form onSubmit={handleSaveSection} className="grid gap-3 md:grid-cols-12 items-end mb-5">
                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold mb-1.5">Name</label>
                  <input
                    value={sectionDraft.name}
                    onChange={(e) => setSectionDraft({ ...sectionDraft, name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border text-sm"
                    style={inputStyle}
                    placeholder="Section name"
                    required
                    maxLength={100}
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold mb-1.5">Icon (Font Awesome class)</label>
                  <input
                    value={sectionDraft.icon}
                    onChange={(e) => setSectionDraft({ ...sectionDraft, icon: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border text-sm font-mono"
                    style={inputStyle}
                    placeholder="fa-solid fa-folder"
                    maxLength={100}
                  />
                </div>
                <div className="md:col-span-4">
                  <label className="block text-xs font-semibold mb-1.5">Description</label>
                  <input
                    value={sectionDraft.description}
                    onChange={(e) => setSectionDraft({ ...sectionDraft, description: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border text-sm"
                    style={inputStyle}
                    placeholder="Short description"
                    maxLength={500}
                  />
                </div>
                <div className="md:col-span-1">
                  <label className="block text-xs font-semibold mb-1.5">Order</label>
                  <input
                    type="number"
                    value={sectionDraft.order}
                    onChange={(e) => setSectionDraft({ ...sectionDraft, order: e.target.value })}
                    className="w-full px-2 py-2 rounded-xl border text-sm"
                    style={inputStyle}
                  />
                </div>
                <div className="md:col-span-1 flex items-center gap-1.5">
                  <button
                    type="submit"
                    disabled={sectionSaving}
                    title={sectionDraft.id ? "Save section" : "Add section"}
                    className="w-full h-[38px] rounded-xl text-sm font-semibold transition-all hover:scale-105 disabled:opacity-50"
                    style={{ background: "linear-gradient(135deg, var(--accent-cyan), var(--accent-purple))", color: "#fff" }}
                  >
                    {sectionSaving ? (
                      <i className="fa-solid fa-spinner fa-spin"></i>
                    ) : sectionDraft.id ? (
                      <i className="fa-solid fa-check"></i>
                    ) : (
                      <i className="fa-solid fa-plus"></i>
                    )}
                  </button>
                </div>
                {sectionDraft.id && (
                  <div className="md:col-span-12">
                    <button
                      type="button"
                      onClick={resetSectionDraft}
                      className="text-xs font-medium hover:underline"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Cancel editing section
                    </button>
                  </div>
                )}
              </form>

              <div className="space-y-2">
                {sections.map((section) => {
                  const count = articles.filter((a) => a.section === section.name).length;
                  return (
                    <div
                      key={section.id}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl border"
                      style={{ background: "var(--bg-primary)", borderColor: "var(--border-color)" }}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="inline-flex items-center justify-center w-9 h-9 rounded-xl flex-shrink-0"
                          style={{ background: "var(--bg-card)", color: "var(--accent-purple)" }}
                        >
                          <i className={section.icon}></i>
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{section.name}</p>
                          <p className="text-xs truncate" style={{ color: "var(--text-muted)" }}>
                            {section.description || "No description"} · {count} article{count === 1 ? "" : "s"} · order {section.order}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setSectionDraft({
                              id: section.id,
                              name: section.name,
                              icon: section.icon,
                              description: section.description,
                              order: String(section.order),
                            });
                            setSectionError("");
                          }}
                          title="Edit section"
                          className="w-8 h-8 rounded-lg border text-xs transition-all hover:scale-105"
                          style={iconButtonStyle}
                        >
                          <i className="fa-solid fa-pen"></i>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSection(section)}
                          title="Delete section"
                          className="w-8 h-8 rounded-lg border text-xs transition-all hover:scale-105"
                          style={{ ...iconButtonStyle, color: "var(--accent-pink)", borderColor: "rgba(236,72,153,0.3)" }}
                        >
                          <i className="fa-solid fa-trash"></i>
                        </button>
                      </div>
                    </div>
                  );
                })}
                {sections.length === 0 && (
                  <p className="text-sm" style={{ color: "var(--text-muted)" }}>
                    No sections yet. Add one above.
                  </p>
                )}
              </div>
            </div>
          )}

          {articles.length === 0 ? (
            <div
              className="p-10 rounded-2xl border text-center"
              style={{ background: "var(--bg-card)", borderColor: "var(--border-color)" }}
            >
              <div
                className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl"
                style={{ background: "rgba(0,212,255,0.1)", color: "var(--accent-cyan)" }}
              >
                <i className="fa-solid fa-book"></i>
              </div>
              <p style={{ color: "var(--text-muted)" }}>No wiki articles yet</p>
              <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>
                Click "New Article" to create the first one
              </p>
            </div>
          ) : (
            <div className="space-y-8">
              {grouped.map(({ section, items }) => {
                if (items.length === 0) return null;
                return (
                  <div key={section.id}>
                    <div className="flex items-center gap-2 mb-3">
                      <i className={section.icon} style={{ color: "var(--accent-purple)" }}></i>
                      <h3 className="font-bold">{section.name}</h3>
                      <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                        ({items.length})
                      </span>
                    </div>
                    <div className="space-y-2">
                      {items.map((article) => (
                        <div
                          key={article.id}
                          className="flex items-center justify-between gap-4 p-4 rounded-2xl border"
                          style={{ background: "var(--bg-card)", borderColor: "var(--border-color)" }}
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <span
                              className="inline-flex items-center justify-center w-10 h-10 rounded-xl flex-shrink-0"
                              style={{ background: "var(--bg-primary)", color: "var(--accent-cyan)" }}
                            >
                              <i className={article.icon}></i>
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h4 className="font-semibold text-sm truncate">{article.title}</h4>
                                {!article.published && (
                                  <span
                                    className="text-[10px] px-2 py-0.5 rounded-full"
                                    style={{ background: "rgba(245,158,11,0.2)", color: "var(--accent-orange)" }}
                                  >
                                    Draft
                                  </span>
                                )}
                              </div>
                              <p className="text-xs truncate" style={{ color: "var(--text-muted)" }}>
                                /wiki/{article.slug} · Updated {article.updated || "—"} · {article.blocks.length} block{article.blocks.length === 1 ? "" : "s"} · order {article.order}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            {article.published && (
                              <a
                                href={`/wiki/${article.slug}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Open public page"
                                className="w-8 h-8 inline-flex items-center justify-center rounded-lg border text-xs transition-all hover:scale-105"
                                style={iconButtonStyle}
                              >
                                <i className="fa-solid fa-arrow-up-right-from-square"></i>
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => handleTogglePublish(article)}
                              title={article.published ? "Unpublish" : "Publish"}
                              className="w-8 h-8 rounded-lg border text-xs transition-all hover:scale-105"
                              style={iconButtonStyle}
                            >
                              <i className={`fa-solid ${article.published ? "fa-eye-slash" : "fa-eye"}`}></i>
                            </button>
                            <button
                              type="button"
                              onClick={() => openArticle(article)}
                              title="Edit article"
                              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium border transition-all hover:scale-105"
                              style={{ ...iconButtonStyle, color: "var(--accent-cyan)", borderColor: "rgba(0,212,255,0.25)" }}
                            >
                              <i className="fa-solid fa-pen"></i>
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteArticle(article)}
                              title="Delete article"
                              className="w-8 h-8 rounded-lg border text-xs transition-all hover:scale-105"
                              style={{ ...iconButtonStyle, color: "var(--accent-pink)", borderColor: "rgba(236,72,153,0.3)" }}
                            >
                              <i className="fa-solid fa-trash"></i>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
