"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import WikiMarkdown from "@/components/WikiMarkdown";
import {
  MAX_CONTENT_LENGTH,
  slugify,
  todayIso,
  type WikiArticle,
  type WikiSection,
} from "@/lib/wiki-types";
import Icon from "@/components/Icon";

interface AdminArticle extends WikiArticle {
  id: string;
  published: boolean;
  order: number;
  content: string;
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
  content: string;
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
    content: "",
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
    content: article.content || "",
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
        content: draft.content,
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
        setDraft((prev) => (prev && !prev.section ? { ...prev, section: saved.name } : prev));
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
    const count = articles.filter((a) => a.section === section.name).length;
    const message =
      count > 0
        ? `Delete section "${section.name}" and its ${count} article${count === 1 ? "" : "s"}? This cannot be undone.`
        : `Delete section "${section.name}"?`;
    if (!confirm(message)) return;
    setSectionError("");
    try {
      const res = await fetch(
        `/api/admin/wiki/sections/${section.id}${count > 0 ? "?cascade=1" : ""}`,
        { method: "DELETE" }
      );
      await readJson(res);
      setSections((prev) => prev.filter((s) => s.id !== section.id));
      if (count > 0) {
        setArticles((prev) => prev.filter((a) => a.section !== section.name));
      }
      if (draft && draft.section === section.name) {
        setDraft(null);
      }
      if (sectionDraft.id === section.id) resetSectionDraft();
      flashNotice(count > 0 ? `Section deleted with ${count} article${count === 1 ? "" : "s"}` : "Section deleted");
    } catch (err) {
      setSectionError((err as Error).message || "Failed to delete section");
    }
  };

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
        <Icon name="spinner" className="mr-2 animate-spin" />
        Loading wiki...
      </div>
    );
  }

  if (loadError) {
    return (
      <div
        className="p-6 rounded-[4px] border text-center"
        style={{ background: "var(--bg-card)", borderColor: "var(--border-color)" }}
      >
        <p className="text-sm mb-4" style={{ color: "var(--text-muted)" }}>{loadError}</p>
        <button
          onClick={load}
          className="px-5 py-2.5 rounded-full text-sm font-semibold transition-all"
          style={{ background: "var(--accent)", color: "var(--accent-contrast)" }}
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
          className="mb-4 px-4 py-3 rounded-[3px] text-sm flex items-center gap-2"
          style={{ background: "var(--success-soft)", border: "1px solid var(--success)", color: "var(--accent-green)" }}
        >
          <Icon name="circle-check" />
          {notice}
        </div>
      )}
      {actionError && (
        <div
          className="mb-4 px-4 py-3 rounded-[3px] text-sm flex items-center gap-2"
          style={{ background: "var(--danger-soft)", border: "1px solid var(--danger)", color: "var(--accent-pink)" }}
        >
          <Icon name="circle-exclamation" />
          {actionError}
        </div>
      )}

      {draft ? (
        <form onSubmit={handleSave}>
          <div className="flex items-center justify-between gap-4 mb-6 flex-wrap">
            <h2 className="text-xl font-bold flex items-center gap-2">
              <Icon name="book" style={{ color: "var(--accent-cyan)" }} />
              {draft.id ? "Edit Article" : "New Article"}
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => { setDraft(null); setFormError(""); }}
                disabled={saving}
                className="px-4 py-2 rounded-[3px] text-sm font-semibold border transition-all disabled:opacity-50"
                style={{ borderColor: "var(--border-color)", color: "var(--text-secondary)" }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-2 px-5 py-2 rounded-[3px] text-sm font-semibold transition-all disabled:opacity-50"
                style={{ background: "var(--accent)", color: "var(--accent-contrast)" }}
              >
                {saving ? <Icon name="spinner" className="animate-spin" /> : <Icon name="floppy-disk" />}
                {saving ? "Saving..." : "Save Article"}
              </button>
            </div>
          </div>

          {formError && (
            <div
              className="mb-4 px-4 py-3 rounded-[3px] text-sm flex items-center gap-2"
              style={{ background: "var(--danger-soft)", border: "1px solid var(--danger)", color: "var(--accent-pink)" }}
            >
              <Icon name="circle-exclamation" />
              {formError}
            </div>
          )}

          {/* Metadata */}
          <div
            className="p-5 rounded-[4px] border mb-6 grid gap-4 md:grid-cols-2"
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
                className="w-full px-4 py-2.5 rounded-[3px] border text-sm"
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
                className="w-full px-4 py-2.5 rounded-[3px] border text-sm font-mono"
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
                className="w-full px-4 py-2.5 rounded-[3px] border text-sm"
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
                  className="inline-flex items-center justify-center w-10 h-10 rounded-[3px] border flex-shrink-0"
                  style={{ borderColor: "var(--border-color)", color: "var(--accent-cyan)", background: "var(--bg-primary)" }}
                >
                  <Icon name={draft.icon || "fa-solid fa-file-lines"} />
                </span>
                <input
                  value={draft.icon}
                  onChange={(e) => updateDraft({ icon: e.target.value })}
                  className="flex-1 px-4 py-2.5 rounded-[3px] border text-sm font-mono"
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
                  className="w-full px-4 py-2.5 rounded-[3px] border text-sm"
                  style={inputStyle}
                />
              </div>
              <div>
                <label className="block text-sm font-semibold mb-2">Order</label>
                <input
                  type="number"
                  value={draft.order}
                  onChange={(e) => updateDraft({ order: Number(e.target.value) })}
                  className="w-full px-4 py-2.5 rounded-[3px] border text-sm"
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

          {/* Markdown editor + live preview */}
          <div className="grid gap-6 lg:grid-cols-2 items-start">
            <div>
              <div className="flex items-center justify-between mb-3 gap-2 flex-wrap">
                <h3 className="font-semibold text-sm uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
                  Content (Markdown)
                </h3>
                <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                  {draft.content.length} / {MAX_CONTENT_LENGTH} chars
                </span>
              </div>
              <textarea
                value={draft.content}
                onChange={(e) => updateDraft({ content: e.target.value })}
                className="w-full px-4 py-3 rounded-[4px] border text-sm font-mono min-h-[520px] leading-relaxed"
                style={inputStyle}
                placeholder={"Write the article in Markdown...\n\n## Heading\n\nParagraph with **bold**, *italic* and `code`.\n\n- List item\n- Another item\n\n> Note or callout\n\n```\ncode block\n```"}
                spellCheck={false}
                maxLength={MAX_CONTENT_LENGTH}
              />
              <div
                className="mt-3 p-4 rounded-[3px] border text-xs space-y-1.5"
                style={{ background: "var(--bg-card)", borderColor: "var(--border-color)", color: "var(--text-muted)" }}
              >
                <p className="font-semibold mb-1" style={{ color: "var(--text-secondary)" }}>Markdown quick reference</p>
                <p><code># Heading</code>, <code>## Heading</code>, <code>### Heading</code> — section headings</p>
                <p><code>**bold**</code>, <code>*italic*</code>, <code>`inline code`</code>, <code>[link](https://...)</code></p>
                <p><code>- item</code> or <code>1. item</code> — lists · <code>&gt; text</code> — note / callout</p>
                <p><code>```</code> on its own lines — code block · <code>---</code> — divider · <code>![alt](url)</code> — image</p>
              </div>
            </div>

            {/* Live preview */}
            <div className="lg:sticky lg:top-[90px]">
              <h3 className="font-semibold text-sm uppercase tracking-wide mb-3" style={{ color: "var(--text-muted)" }}>
                Live Preview
              </h3>
              <div
                className="p-6 rounded-[4px] border max-h-[70vh] overflow-y-auto"
                style={{ background: "var(--bg-card)", borderColor: "var(--border-color)" }}
              >
                <div className="flex items-center gap-2 mb-2">
                  <Icon name={draft.icon || "fa-solid fa-file-lines"} style={{ color: "var(--accent-cyan)" }} />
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
                <WikiMarkdown content={draft.content} />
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
                className="flex items-center gap-2 px-4 py-2.5 rounded-full text-sm font-medium border transition-all"
                style={{
                  background: showSections ? "var(--bg-primary)" : "var(--bg-card)",
                  borderColor: "var(--border-color)",
                  color: "var(--text-secondary)",
                }}
              >
                <Icon name="layer-group" />
                Sections
              </button>
              <button
                type="button"
                onClick={load}
                disabled={loading}
                className="flex items-center gap-2 px-4 py-2.5 rounded-full text-sm font-medium border transition-all disabled:opacity-50"
                style={{ background: "var(--bg-card)", borderColor: "var(--border-color)", color: "var(--text-muted)" }}
              >
                <Icon name={loading ? "spinner" : "rotate"} className={loading ? "animate-spin" : undefined} />
                Refresh
              </button>
              <button
                type="button"
                onClick={openNewArticle}
                className="flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold transition-all"
                style={{ background: "var(--accent)", color: "var(--accent-contrast)" }}
              >
                <Icon name="plus" />
                New Article
              </button>
            </div>
          </div>

          {showSections && (
            <div
              className="p-5 rounded-[4px] border mb-8"
              style={{ background: "var(--bg-card)", borderColor: "var(--border-color)" }}
            >
              <h3 className="font-semibold mb-4 flex items-center gap-2">
                <Icon name="layer-group" style={{ color: "var(--accent-cyan)" }} />
                Sections
              </h3>

              {sectionError && (
                <div
                  className="mb-4 px-4 py-3 rounded-[3px] text-sm flex items-center gap-2"
                  style={{ background: "var(--danger-soft)", border: "1px solid var(--danger)", color: "var(--accent-pink)" }}
                >
                  <Icon name="circle-exclamation" />
                  {sectionError}
                </div>
              )}

              <form onSubmit={handleSaveSection} className="grid gap-3 md:grid-cols-12 items-end mb-5">
                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold mb-1.5">Name</label>
                  <input
                    value={sectionDraft.name}
                    onChange={(e) => setSectionDraft({ ...sectionDraft, name: e.target.value })}
                    className="w-full px-3 py-2 rounded-[3px] border text-sm"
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
                    className="w-full px-3 py-2 rounded-[3px] border text-sm font-mono"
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
                    className="w-full px-3 py-2 rounded-[3px] border text-sm"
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
                    className="w-full px-2 py-2 rounded-[3px] border text-sm"
                    style={inputStyle}
                  />
                </div>
                <div className="md:col-span-1 flex items-center gap-1.5">
                  <button
                    type="submit"
                    disabled={sectionSaving}
                    title={sectionDraft.id ? "Save section" : "Add section"}
                    className="w-full h-[38px] rounded-[3px] text-sm font-semibold transition-all disabled:opacity-50"
                    style={{ background: "var(--accent)", color: "var(--accent-contrast)" }}
                  >
                    {sectionSaving ? (
                      <Icon name="spinner" className="animate-spin" />
                    ) : sectionDraft.id ? (
                      <Icon name="check" />
                    ) : (
                      <Icon name="plus" />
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
                      className="flex items-center justify-between gap-3 p-3 rounded-[3px] border"
                      style={{ background: "var(--bg-primary)", borderColor: "var(--border-color)" }}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="inline-flex items-center justify-center w-9 h-9 rounded-[3px] flex-shrink-0"
                          style={{ background: "var(--bg-card)", color: "var(--accent-purple)" }}
                        >
                          <Icon name={section.icon} />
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
                          className="w-8 h-8 rounded-[3px] border text-xs transition-all"
                          style={iconButtonStyle}
                        >
                          <Icon name="pen" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSection(section)}
                          title="Delete section"
                          className="w-8 h-8 rounded-[3px] border text-xs transition-all"
                          style={{ ...iconButtonStyle, color: "var(--accent-pink)", borderColor: "var(--danger)" }}
                        >
                          <Icon name="trash" />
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
              className="p-10 rounded-[4px] border text-center"
              style={{ background: "var(--bg-card)", borderColor: "var(--border-color)" }}
            >
              <div
                className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl"
                style={{ background: "var(--accent-soft)", color: "var(--accent-cyan)" }}
              >
                <Icon name="book" />
              </div>
              <p style={{ color: "var(--text-muted)" }}>No wiki articles yet</p>
              <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>
                Click &quot;New Article&quot; to create the first one
              </p>
            </div>
          ) : (
            <div className="space-y-8">
              {grouped.map(({ section, items }) => {
                if (items.length === 0) return null;
                return (
                  <div key={section.id}>
                    <div className="flex items-center gap-2 mb-3">
                      <Icon name={section.icon} style={{ color: "var(--accent-purple)" }} />
                      <h3 className="font-bold">{section.name}</h3>
                      <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                        ({items.length})
                      </span>
                    </div>
                    <div className="space-y-2">
                      {items.map((article) => (
                        <div
                          key={article.id}
                          className="flex items-center justify-between gap-4 p-4 rounded-[4px] border"
                          style={{ background: "var(--bg-card)", borderColor: "var(--border-color)" }}
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <span
                              className="inline-flex items-center justify-center w-10 h-10 rounded-[3px] flex-shrink-0"
                              style={{ background: "var(--bg-primary)", color: "var(--accent-cyan)" }}
                            >
                              <Icon name={article.icon} />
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
                                /wiki/{article.slug} · Updated {article.updated || "—"} · {article.content ? `${article.content.length} chars` : "empty"} · order {article.order}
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
                                className="w-8 h-8 inline-flex items-center justify-center rounded-[3px] border text-xs transition-all"
                                style={iconButtonStyle}
                              >
                                <Icon name="arrow-up-right-from-square" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => handleTogglePublish(article)}
                              title={article.published ? "Unpublish" : "Publish"}
                              className="w-8 h-8 rounded-[3px] border text-xs transition-all"
                              style={iconButtonStyle}
                            >
                              <Icon name={article.published ? "fa-eye-slash" : "fa-eye"} />
                            </button>
                            <button
                              type="button"
                              onClick={() => openArticle(article)}
                              title="Edit article"
                              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium border transition-all"
                              style={{ ...iconButtonStyle, color: "var(--accent-cyan)", borderColor: "var(--accent)" }}
                            >
                              <Icon name="pen" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteArticle(article)}
                              title="Delete article"
                              className="w-8 h-8 rounded-[3px] border text-xs transition-all"
                              style={{ ...iconButtonStyle, color: "var(--accent-pink)", borderColor: "var(--danger)" }}
                            >
                              <Icon name="trash" />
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
