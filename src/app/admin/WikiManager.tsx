"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import WikiMarkdown from "@/components/WikiMarkdown";
import Icon from "@/components/Icon";
import WikiIcon from "@/components/WikiIcon";
import IconPickerModal from "@/components/IconPickerModal";
import ConfirmModal from "@/components/ConfirmModal";
import WikiSectionDialog from "./WikiSectionDialog";
import {
  DEFAULT_ARTICLE_ICON,
  DEFAULT_DIRECTORY_ICON,
} from "@/lib/material-icons";
import {
  MAX_CONTENT_LENGTH,
  slugify,
  todayIso,
} from "@/lib/wiki-types";
import {
  buildWikiTree,
  collectDescendantIds,
  flattenDirectoryOptions,
  type WikiDirectoryNode,
} from "@/lib/wiki-tree";
import type {
  AdminArticle,
  AdminSection,
  ArticleDraft,
  ConfirmRequest,
  SectionDraft,
} from "./wiki-admin-types";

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
    icon: DEFAULT_ARTICLE_ICON,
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

function toAdminSection(node: WikiDirectoryNode): AdminSection {
  return {
    id: node.id,
    name: node.name,
    icon: node.icon,
    description: node.description,
    order: node.order,
    parentId: node.parentId,
    isRoot: node.isRoot,
  };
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

  const [sectionDialog, setSectionDialog] = useState<SectionDraft | null>(null);
  const [sectionSaving, setSectionSaving] = useState(false);
  const [sectionError, setSectionError] = useState("");

  const [iconPicker, setIconPicker] = useState<{ target: "article" | "section"; title: string } | null>(null);
  const [confirmRequest, setConfirmRequest] = useState<ConfirmRequest | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [collapsedDirs, setCollapsedDirs] = useState<Set<string>>(new Set());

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

  const rootSection = useMemo(
    () => sections.find((section) => section.isRoot) || null,
    [sections]
  );

  const tree = useMemo(() => buildWikiTree(sections, articles), [sections, articles]);

  const directoryOptions = useMemo(() => flattenDirectoryOptions(tree), [tree]);

  const openNewArticle = () => {
    setFormError("");
    setActionError("");
    setDraft(emptyDraft(rootSection?.name || "/"));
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
        icon: draft.icon || DEFAULT_ARTICLE_ICON,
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

  const requestDeleteArticle = (article: AdminArticle) => {
    setConfirmRequest({
      title: `Delete article "${article.title}"?`,
      message: "The article will be permanently removed from the wiki.",
      details: [
        `URL: /wiki/${article.slug}`,
        `${article.content ? `${article.content.length} characters` : "Empty article"} will be removed`,
        "This action cannot be undone.",
      ],
      confirmLabel: "Delete article",
      onConfirm: async () => {
        const res = await fetch(`/api/admin/wiki/${article.id}`, { method: "DELETE" });
        await readJson(res);
        setArticles((prev) => prev.filter((a) => a.id !== article.id));
        setDraft((prev) => (prev && prev.id === article.id ? null : prev));
        flashNotice("Article deleted");
      },
    });
  };

  const openNewSection = () => {
    setSectionError("");
    setSectionDialog({
      id: null,
      name: "",
      icon: DEFAULT_DIRECTORY_ICON,
      description: "",
      order: String(sections.length),
      parentId: rootSection?.id || "",
      isRoot: false,
    });
  };

  const openEditSection = (section: AdminSection) => {
    setSectionError("");
    setSectionDialog({
      id: section.id,
      name: section.name,
      icon: section.icon,
      description: section.description || "",
      order: String(section.order),
      parentId: section.parentId || rootSection?.id || "",
      isRoot: section.isRoot,
    });
  };

  const handleSaveSection = async () => {
    if (!sectionDialog || sectionSaving) return;
    setSectionSaving(true);
    setSectionError("");
    try {
      const payload: Record<string, unknown> = {
        icon: sectionDialog.icon || DEFAULT_DIRECTORY_ICON,
        description: sectionDialog.description.trim(),
        order: Number.isFinite(Number(sectionDialog.order)) ? Math.trunc(Number(sectionDialog.order)) : 0,
      };
      if (!sectionDialog.isRoot) {
        payload.name = sectionDialog.name.trim();
        payload.parentId = sectionDialog.parentId;
      }
      const res = await fetch(
        sectionDialog.id ? `/api/admin/wiki/sections/${sectionDialog.id}` : "/api/admin/wiki/sections",
        {
          method: sectionDialog.id ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const saved: AdminSection = await readJson(res);
      if (sectionDialog.id) {
        const previous = sections.find((section) => section.id === sectionDialog.id);
        setSections((prev) => prev.map((section) => (section.id === saved.id ? saved : section)));
        if (previous && previous.name !== saved.name) {
          setArticles((prev) =>
            prev.map((article) =>
              article.section === previous.name ? { ...article, section: saved.name } : article
            )
          );
          setDraft((prev) =>
            prev && prev.section === previous.name ? { ...prev, section: saved.name } : prev
          );
        }
        flashNotice(sectionDialog.isRoot ? "Root directory updated" : "Directory updated");
      } else {
        setSections((prev) => [...prev, saved]);
        flashNotice("Directory created");
      }
      setSectionDialog(null);
    } catch (err) {
      setSectionError((err as Error).message || "Failed to save directory");
    } finally {
      setSectionSaving(false);
    }
  };

  const requestDeleteSection = (section: AdminSection) => {
    if (section.isRoot) return;
    const descendants = collectDescendantIds(sections, section.id);
    const removedIds = new Set<string>([section.id, ...descendants]);
    const removedSections = sections.filter((item) => removedIds.has(item.id));
    const names = new Set(removedSections.map((item) => item.name));
    const affectedArticles = articles.filter((article) => names.has(article.section));
    const subdirectoryCount = Math.max(0, removedSections.length - 1);

    const details: string[] = [];
    if (subdirectoryCount > 0) {
      details.push(
        `${subdirectoryCount} nested subdirector${subdirectoryCount === 1 ? "y" : "ies"} will be deleted recursively`
      );
    }
    if (affectedArticles.length > 0) {
      details.push(
        `${affectedArticles.length} article${affectedArticles.length === 1 ? "" : "s"} inside will be deleted`
      );
    }
    details.push("This action cannot be undone.");

    setConfirmRequest({
      title: `Delete directory "${section.name}"?`,
      message: "The directory and everything inside it will be removed from the wiki.",
      details,
      confirmLabel: "Delete directory",
      onConfirm: async () => {
        const res = await fetch(`/api/admin/wiki/sections/${section.id}?cascade=1`, {
          method: "DELETE",
        });
        const data = await readJson(res);
        setSections((prev) => prev.filter((item) => !removedIds.has(item.id)));
        setArticles((prev) => prev.filter((article) => !names.has(article.section)));
        setDraft((prev) => (prev && names.has(prev.section) ? null : prev));
        setSectionDialog((prev) => (prev && prev.id && removedIds.has(prev.id) ? null : prev));
        flashNotice(
          `Directory deleted${data.deletedArticles ? ` with ${data.deletedArticles} article${data.deletedArticles === 1 ? "" : "s"}` : ""}`
        );
      },
    });
  };

  const requestRecreateRoot = () => {
    if (!rootSection) return;
    const otherDirs = sections.filter((section) => !section.isRoot).length;
    setConfirmRequest({
      title: "Recreate root directory?",
      message:
        "This resets the entire wiki: the root directory is deleted and recreated empty, and everything inside it is removed.",
      details: [
        `${otherDirs} director${otherDirs === 1 ? "y" : "ies"} will be deleted`,
        `${articles.length} article${articles.length === 1 ? "" : "s"} will be deleted`,
        "The whole wiki will be permanently reset.",
      ],
      confirmLabel: "Recreate root",
      onConfirm: async () => {
        const res = await fetch("/api/admin/wiki/reset", { method: "POST" });
        const data = await readJson(res);
        setSections([data.root as AdminSection]);
        setArticles([]);
        setDraft(null);
        setSectionDialog(null);
        setCollapsedDirs(new Set());
        flashNotice("Wiki reset: root directory recreated");
      },
    });
  };

  const runConfirm = async () => {
    if (!confirmRequest || confirmBusy) return;
    setConfirmBusy(true);
    setActionError("");
    try {
      await confirmRequest.onConfirm();
      setConfirmRequest(null);
    } catch (err) {
      setActionError((err as Error).message || "Action failed");
      setConfirmRequest(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  const applyIcon = (icon: string) => {
    if (!iconPicker) return;
    if (iconPicker.target === "article") {
      setDraft((prev) => (prev ? { ...prev, icon } : prev));
    } else {
      setSectionDialog((prev) => (prev ? { ...prev, icon } : prev));
    }
  };

  const toggleDirectory = (id: string) => {
    setCollapsedDirs((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const renderArticleRow = (article: AdminArticle) => (
    <div
      key={article.id}
      className="flex items-center justify-between gap-4 p-4 rounded-[4px] border"
      style={{ background: "var(--bg-card)", borderColor: "var(--border-color)" }}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <span
          className="inline-flex items-center justify-center w-10 h-10 rounded-[3px] border flex-shrink-0 text-[18px]"
          style={{ background: "var(--bg-primary)", borderColor: "var(--border-color)", color: "var(--accent)" }}
        >
          <WikiIcon name={article.icon} />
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
            /wiki/{article.slug} · Updated {article.updated || "—"} ·{" "}
            {article.content ? `${article.content.length} chars` : "empty"} · order {article.order}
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
            <Icon name="external-link" />
          </a>
        )}
        <button
          type="button"
          onClick={() => handleTogglePublish(article)}
          title={article.published ? "Unpublish" : "Publish"}
          className="w-8 h-8 rounded-[3px] border text-xs transition-all"
          style={iconButtonStyle}
        >
          <Icon name={article.published ? "eye-slash" : "eye"} />
        </button>
        <button
          type="button"
          onClick={() => openArticle(article)}
          title="Edit article"
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium border transition-all"
          style={{ ...iconButtonStyle, color: "var(--accent)", borderColor: "var(--accent)" }}
        >
          <Icon name="pen" />
          Edit
        </button>
        <button
          type="button"
          onClick={() => requestDeleteArticle(article)}
          title="Delete article"
          className="w-8 h-8 rounded-[3px] border text-xs transition-all"
          style={{ ...iconButtonStyle, color: "var(--danger)", borderColor: "var(--danger)" }}
        >
          <Icon name="trash" />
        </button>
      </div>
    </div>
  );

  const renderDirectory = (node: WikiDirectoryNode, depth: number) => {
    const isCollapsed = collapsedDirs.has(node.id);
    const hasContent = node.children.length > 0 || node.articles.length > 0;
    const adminNode = toAdminSection(node);

    return (
      <div key={node.id} className={depth > 0 ? "mt-2" : ""}>
        <div
          className="flex items-center justify-between gap-3 p-3 rounded-[3px] border"
          style={{
            background: depth === 0 ? "var(--bg-card)" : "var(--bg-primary)",
            borderColor: depth === 0 ? "var(--line-strong)" : "var(--border-color)",
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => toggleDirectory(node.id)}
              disabled={!hasContent}
              aria-label={isCollapsed ? `Expand ${node.name}` : `Collapse ${node.name}`}
              aria-expanded={!isCollapsed}
              className="w-7 h-7 rounded-[3px] border inline-flex items-center justify-center shrink-0 text-xs disabled:opacity-30"
              style={iconButtonStyle}
            >
              <Icon name={isCollapsed ? "chevron-right" : "chevron-down"} />
            </button>
            <span
              className="inline-flex items-center justify-center w-9 h-9 rounded-[3px] border flex-shrink-0 text-[18px]"
              style={{
                background: "var(--bg-card)",
                borderColor: "var(--border-color)",
                color: depth === 0 ? "var(--accent)" : "var(--accent)",
              }}
            >
              <WikiIcon name={node.icon} />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-sm font-semibold truncate">{node.isRoot ? "/" : node.name}</p>
                {node.isRoot && (
                  <span
                    className="text-[10px] px-2 py-0.5 rounded-full mono uppercase tracking-wide"
                    style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
                  >
                    Root
                  </span>
                )}
              </div>
              <p className="text-xs truncate" style={{ color: "var(--text-muted)" }}>
                {node.description || "No description"} · {node.children.length} director
                {node.children.length === 1 ? "y" : "ies"} · {node.articles.length} article
                {node.articles.length === 1 ? "" : "s"} · order {node.order}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <button
              type="button"
              onClick={() => openEditSection(adminNode)}
              title="Edit directory parameters"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-all"
              style={{ ...iconButtonStyle, color: "var(--text-secondary)" }}
            >
              <Icon name="pen" />
              Edit
            </button>
            {node.isRoot ? (
              <button
                type="button"
                onClick={requestRecreateRoot}
                title="Recreate root directory (resets the whole wiki)"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-all"
                style={{ ...iconButtonStyle, color: "var(--danger)", borderColor: "var(--danger)" }}
              >
                <Icon name="refresh" />
                Recreate
              </button>
            ) : (
              <button
                type="button"
                onClick={() => requestDeleteSection(adminNode)}
                title="Delete directory (recursive)"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-all"
                style={{ ...iconButtonStyle, color: "var(--danger)", borderColor: "var(--danger)" }}
              >
                <Icon name="trash" />
                Delete
              </button>
            )}
          </div>
        </div>

        {!isCollapsed && (
          <div
            className="mt-2 ml-3 sm:ml-5 pl-3 sm:pl-5 border-l space-y-2"
            style={{ borderColor: "var(--line)" }}
          >
            {(node.articles as AdminArticle[]).map(renderArticleRow)}
            {node.children.map((child) => renderDirectory(child, depth + 1))}
            {!hasContent && (
              <p className="text-xs py-2" style={{ color: "var(--text-muted)" }}>
                Empty directory — create a new directory or article from the buttons above.
              </p>
            )}
          </div>
        )}
      </div>
    );
  };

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

  const previewIcon = draft?.icon || DEFAULT_ARTICLE_ICON;

  return (
    <div>
      {notice && (
        <div
          className="mb-4 px-4 py-3 rounded-[3px] text-sm flex items-center gap-2"
          style={{ background: "var(--success-soft)", border: "1px solid var(--success)", color: "var(--accent-green)" }}
        >
          <Icon name="check-circle" />
          {notice}
        </div>
      )}
      {actionError && (
        <div
          className="mb-4 px-4 py-3 rounded-[3px] text-sm flex items-center gap-2"
          style={{ background: "var(--danger-soft)", border: "1px solid var(--danger)", color: "var(--accent-pink)" }}
        >
          <Icon name="alert-circle" />
          {actionError}
        </div>
      )}

      {draft ? (
        <form onSubmit={handleSave}>
          <div className="flex items-center justify-between gap-4 mb-6 flex-wrap">
            <h2 className="text-xl font-bold flex items-center gap-2">
              <WikiIcon name={previewIcon} style={{ color: "var(--accent)" }} />
              {draft.id ? "Edit Article" : "New Article"}
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => { setDraft(null); setFormError(""); }}
                disabled={saving}
                className="btn btn-ghost"
              >
                Cancel
              </button>
              <button type="submit" disabled={saving} className="btn btn-primary">
                {saving ? <Icon name="spinner" className="animate-spin" /> : <Icon name="save" />}
                {saving ? "Saving..." : "Save Article"}
              </button>
            </div>
          </div>

          {formError && (
            <div
              className="mb-4 px-4 py-3 rounded-[3px] text-sm flex items-center gap-2"
              style={{ background: "var(--danger-soft)", border: "1px solid var(--danger)", color: "var(--accent-pink)" }}
            >
              <Icon name="alert-circle" />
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
              <label className="block text-sm font-semibold mb-2">Directory</label>
              <select
                value={draft.section}
                onChange={(e) => updateDraft({ section: e.target.value })}
                className="w-full px-4 py-2.5 rounded-[3px] border text-sm"
                style={inputStyle}
              >
                {directoryOptions.map((option) => (
                  <option key={option.id} value={option.name}>
                    {option.isRoot
                      ? "/ (root)"
                      : `${"\u00A0\u00A0".repeat(option.depth)}↳ ${option.name}`}
                  </option>
                ))}
              </select>
              <p className="text-[11px] mt-1.5" style={{ color: "var(--text-muted)" }}>
                Current location: {draft.section === "/" ? "/ (root)" : draft.section}
              </p>
            </div>

            <div>
              <label className="block text-sm font-semibold mb-2">Icon</label>
              <button
                type="button"
                onClick={() => setIconPicker({ target: "article", title: "Article icon" })}
                className="flex items-center gap-3 w-full px-3 py-2 rounded-[3px] border text-left transition-all"
                style={{ borderColor: "var(--border-color)", background: "var(--bg-primary)" }}
                title="Click to choose an icon"
              >
                <span
                  className="inline-flex items-center justify-center w-10 h-10 rounded-[3px] border text-[20px] shrink-0"
                  style={{
                    borderColor: "var(--accent)",
                    background: "var(--bg-card)",
                    color: "var(--accent)",
                  }}
                >
                  <WikiIcon name={previewIcon} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">Click to change icon</span>
                  <span className="block text-xs truncate" style={{ color: "var(--text-muted)" }}>
                    {previewIcon.startsWith("data:image/")
                      ? "Uploaded image"
                      : previewIcon.replace(/^material:/, "").replace(/_/g, " ") || "Default"}
                  </span>
                </span>
                <Icon name="chevron-right" style={{ color: "var(--text-muted)" }} />
              </button>
            </div>

            <div className="md:col-span-2 grid grid-cols-2 gap-3">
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
                  <button
                    type="button"
                    onClick={() => setIconPicker({ target: "article", title: "Article icon" })}
                    title="Change icon"
                    className="inline-flex items-center justify-center rounded-[3px] text-[16px]"
                    style={{ color: "var(--accent)" }}
                  >
                    <WikiIcon name={previewIcon} />
                  </button>
                  <span className="text-xs uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
                    {draft.section || "/"}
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
                onClick={load}
                disabled={loading}
                className="flex items-center gap-2 px-4 py-2.5 rounded-full text-sm font-medium border transition-all disabled:opacity-50"
                style={{ background: "var(--bg-card)", borderColor: "var(--border-color)", color: "var(--text-muted)" }}
              >
                <Icon name={loading ? "spinner" : "refresh"} className={loading ? "animate-spin" : undefined} />
                Refresh
              </button>
              <button
                type="button"
                onClick={openNewSection}
                className="flex items-center gap-2 px-4 py-2.5 rounded-full text-sm font-semibold border transition-all"
                style={{ background: "var(--bg-card)", borderColor: "var(--accent)", color: "var(--accent)" }}
              >
                <Icon name="folder" />
                New Section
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

          <div
            className="p-5 rounded-[4px] border"
            style={{ background: "var(--bg-card)", borderColor: "var(--border-color)" }}
          >
            <div className="flex items-center justify-between gap-2 mb-4 flex-wrap">
              <h3 className="font-semibold flex items-center gap-2">
                <Icon name="account-tree" style={{ color: "var(--accent)" }} />
                Sections &amp; Articles
              </h3>
              <span className="text-xs mono" style={{ color: "var(--text-muted)" }}>
                {sections.filter((section) => !section.isRoot).length} directories · {articles.length} articles
              </span>
            </div>

            {tree.length === 0 ? (
              <p className="text-sm" style={{ color: "var(--text-muted)" }}>
                No directories yet. Create one with &quot;New Section&quot;.
              </p>
            ) : (
              <div className="space-y-3">{tree.map((node) => renderDirectory(node, 0))}</div>
            )}
          </div>
        </div>
      )}

      {sectionDialog && (
        <WikiSectionDialog
          draft={sectionDialog}
          sections={sections}
          saving={sectionSaving}
          error={sectionError}
          onChange={(patch) => setSectionDialog((prev) => (prev ? { ...prev, ...patch } : prev))}
          onOpenIconPicker={() => setIconPicker({ target: "section", title: "Directory icon" })}
          onSubmit={handleSaveSection}
          onClose={() => {
            if (!sectionSaving) setSectionDialog(null);
          }}
        />
      )}

      {iconPicker && (
        <IconPickerModal
          value={
            iconPicker.target === "article"
              ? previewIcon
              : sectionDialog?.icon || DEFAULT_DIRECTORY_ICON
          }
          title={iconPicker.title}
          onApply={applyIcon}
          onClose={() => setIconPicker(null)}
        />
      )}

      {confirmRequest && (
        <ConfirmModal
          title={confirmRequest.title}
          message={confirmRequest.message}
          details={confirmRequest.details}
          confirmLabel={confirmRequest.confirmLabel}
          busy={confirmBusy}
          onConfirm={runConfirm}
          onCancel={() => {
            if (!confirmBusy) setConfirmRequest(null);
          }}
        />
      )}
    </div>
  );
}
