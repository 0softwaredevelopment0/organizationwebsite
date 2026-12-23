"use client";

import { useEffect, useMemo } from "react";
import Icon from "@/components/Icon";
import WikiIcon from "@/components/WikiIcon";
import { buildWikiTree, collectDescendantIds, flattenDirectoryOptions } from "@/lib/wiki-tree";
import type { AdminSection, SectionDraft } from "./wiki-admin-types";

const inputStyle: React.CSSProperties = {
  background: "var(--bg-primary)",
  borderColor: "var(--border-color)",
  color: "var(--text-primary)",
};

export default function WikiSectionDialog({
  draft,
  sections,
  saving,
  error,
  onChange,
  onOpenIconPicker,
  onSubmit,
  onClose,
}: {
  draft: SectionDraft;
  sections: AdminSection[];
  saving: boolean;
  error: string;
  onChange: (patch: Partial<SectionDraft>) => void;
  onOpenIconPicker: () => void;
  onSubmit: () => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, saving]);

  const parentOptions = useMemo(() => {
    const tree = buildWikiTree(sections, []);
    const options = flattenDirectoryOptions(tree);
    if (!draft.id) return options;
    const blocked = new Set<string>([draft.id, ...collectDescendantIds(sections, draft.id)]);
    return options.filter((option) => !blocked.has(option.id));
  }, [draft.id, sections]);

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center p-4"
      style={{ background: "rgba(8, 10, 18, 0.66)", backdropFilter: "blur(6px)" }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="wiki-section-dialog-title"
        className="w-full rounded-[4px] border flex flex-col"
        style={{
          maxWidth: "560px",
          maxHeight: "90vh",
          background: "var(--bg-card)",
          borderColor: "var(--border-color)",
        }}
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        <div
          className="flex items-center justify-between gap-3 px-5 py-4 border-b"
          style={{ borderColor: "var(--line)" }}
        >
          <h2 id="wiki-section-dialog-title" className="text-lg font-bold flex items-center gap-2">
            <Icon name={draft.id ? "pen" : "folder"} style={{ color: "var(--accent)" }} />
            {draft.isRoot ? "Edit Root Directory" : draft.id ? "Edit Directory" : "New Directory"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close directory dialog"
            className="w-8 h-8 rounded-full flex items-center justify-center disabled:opacity-40"
            style={{ color: "var(--text-muted)", background: "var(--code-bg)" }}
          >
            <Icon name="x" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {error && (
            <div
              className="px-4 py-3 rounded-[3px] text-sm flex items-center gap-2"
              style={{ background: "var(--danger-soft)", border: "1px solid var(--danger)", color: "var(--accent-pink)" }}
            >
              <Icon name="alert-circle" />
              {error}
            </div>
          )}

          {draft.isRoot ? (
            <div
              className="px-4 py-3 rounded-[3px] border text-sm"
              style={{ background: "var(--bg-primary)", borderColor: "var(--border-color)", color: "var(--text-muted)" }}
            >
              Root directory <span className="mono">/</span> — directories created without a parent are placed here.
            </div>
          ) : (
            <>
              <div>
                <label className="block text-sm font-semibold mb-2">Name</label>
                <input
                  value={draft.name}
                  onChange={(event) => onChange({ name: event.target.value })}
                  className="w-full px-4 py-2.5 rounded-[3px] border text-sm"
                  style={inputStyle}
                  placeholder="Directory name"
                  required
                  maxLength={100}
                  autoFocus
                />
                <p className="text-[11px] mt-1.5" style={{ color: "var(--text-muted)" }}>
                  Letters, numbers, spaces and symbols are allowed — slashes are not.
                </p>
              </div>

              <div>
                <label className="block text-sm font-semibold mb-2">Parent directory</label>
                <select
                  value={draft.parentId}
                  onChange={(event) => onChange({ parentId: event.target.value })}
                  className="w-full px-4 py-2.5 rounded-[3px] border text-sm"
                  style={inputStyle}
                >
                  {parentOptions.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.isRoot
                        ? "/ (root)"
                        : `${"\u00A0\u00A0".repeat(option.depth)}↳ ${option.name}`}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          <div>
            <label className="block text-sm font-semibold mb-2">Icon</label>
            <button
              type="button"
              onClick={onOpenIconPicker}
              className="flex items-center gap-3 w-full px-3 py-2.5 rounded-[3px] border text-left transition-all"
              style={{ borderColor: "var(--border-color)", background: "var(--bg-primary)" }}
              title="Choose a Material icon or upload/paste an image"
            >
              <span
                className="inline-flex items-center justify-center w-11 h-11 rounded-[3px] border text-[22px] shrink-0"
                style={{
                  borderColor: "var(--accent)",
                  background: "var(--bg-card)",
                  color: "var(--accent)",
                }}
              >
                <WikiIcon name={draft.icon} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">Choose icon</span>
                <span className="block text-xs truncate" style={{ color: "var(--text-muted)" }}>
                  {draft.icon.startsWith("data:image/")
                    ? "Uploaded image"
                    : draft.icon.replace(/^material:/, "").replace(/_/g, " ") || "Default icon"}
                </span>
              </span>
              <Icon name="chevron-right" style={{ color: "var(--text-muted)" }} />
            </button>
          </div>

          <div>
            <label className="block text-sm font-semibold mb-2">Description</label>
            <input
              value={draft.description}
              onChange={(event) => onChange({ description: event.target.value })}
              className="w-full px-4 py-2.5 rounded-[3px] border text-sm"
              style={inputStyle}
              placeholder="Short description"
              maxLength={500}
            />
          </div>

          <div>
            <label className="block text-sm font-semibold mb-2">Order</label>
            <input
              type="number"
              value={draft.order}
              onChange={(event) => onChange({ order: event.target.value })}
              className="w-full px-4 py-2.5 rounded-[3px] border text-sm"
              style={inputStyle}
            />
          </div>
        </div>

        <div
          className="flex items-center justify-end gap-2 px-5 py-4 border-t"
          style={{ borderColor: "var(--line)", background: "var(--bg-primary)" }}
        >
          <button type="button" onClick={onClose} disabled={saving} className="btn btn-ghost">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="btn btn-primary">
            <Icon name={saving ? "spinner" : draft.id ? "check" : "plus"} className={saving ? "animate-spin" : undefined} />
            {saving ? "Saving..." : draft.id ? "Save" : "Create"}
          </button>
        </div>
      </form>
    </div>
  );
}
