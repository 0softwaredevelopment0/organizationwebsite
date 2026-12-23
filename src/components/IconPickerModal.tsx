"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import WikiIcon from "@/components/WikiIcon";
import Icon from "@/components/Icon";
import { MATERIAL_ICONS, MATERIAL_ICON_PREFIX } from "@/lib/material-icons";

const MAX_UPLOAD_DIMENSION = 128;

function fileToResizedDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("Only image files can be used as an icon"));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read the image file"));
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const img = new window.Image();
      img.onerror = () => reject(new Error("Could not decode the image file"));
      img.onload = () => {
        try {
          const scale = Math.min(1, MAX_UPLOAD_DIMENSION / Math.max(img.width || 1, img.height || 1));
          const width = Math.max(1, Math.round((img.width || 1) * scale));
          const height = Math.max(1, Math.round((img.height || 1) * scale));
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(dataUrl.slice(0, 400000));
            return;
          }
          ctx.clearRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL("image/png"));
        } catch {
          reject(new Error("Could not process the image file"));
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export default function IconPickerModal({
  value,
  title = "Choose icon",
  onApply,
  onClose,
}: {
  value: string;
  title?: string;
  onApply: (icon: string) => void;
  onClose: () => void;
}) {
  const [selected, setSelected] = useState(value);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [processing, setProcessing] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return MATERIAL_ICONS;
    return MATERIAL_ICONS.filter(
      (icon) => icon.name.includes(q) || icon.label.toLowerCase().includes(q)
    );
  }, [query]);

  const handleFile = useCallback(async (file: File | null | undefined) => {
    if (!file) return;
    setError("");
    setProcessing(true);
    try {
      const dataUrl = await fileToResizedDataUrl(file);
      if (dataUrl.length > 400000) {
        throw new Error("Icon image is too large even after resizing");
      }
      setSelected(dataUrl);
    } catch (err) {
      setError((err as Error).message || "Could not use this image");
    } finally {
      setProcessing(false);
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const onPaste = (event: ClipboardEvent) => {
      const clipboard = event.clipboardData;
      if (!clipboard) return;
      const files: File[] = [];
      for (const item of Array.from(clipboard.items || [])) {
        if (item.kind === "file" && item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) files.push(file);
        }
      }
      if (files.length === 0) {
        for (const file of Array.from(clipboard.files || [])) {
          if (file.type.startsWith("image/")) files.push(file);
        }
      }
      if (files.length > 0) {
        event.preventDefault();
        handleFile(files[0]);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("paste", onPaste);
    };
  }, [handleFile, onClose]);

  const isImage = selected.startsWith("data:image/");

  return (
    <div
      className="fixed inset-0 z-[140] flex items-center justify-center p-4"
      style={{ background: "rgba(8, 10, 18, 0.66)", backdropFilter: "blur(6px)" }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="icon-picker-title"
        className="w-full rounded-[4px] border flex flex-col"
        style={{
          maxWidth: "780px",
          maxHeight: "88vh",
          background: "var(--bg-card)",
          borderColor: "var(--border-color)",
        }}
      >
        <div
          className="flex items-center justify-between gap-3 px-5 py-4 border-b"
          style={{ borderColor: "var(--line)" }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <h2 id="icon-picker-title" className="text-lg font-bold truncate">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close icon picker"
            className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
            style={{ color: "var(--text-muted)", background: "var(--code-bg)" }}
          >
            <Icon name="x" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1 min-h-0">
          {error && (
            <div
              className="mb-4 px-4 py-3 rounded-[3px] text-sm flex items-center gap-2"
              style={{ background: "var(--danger-soft)", border: "1px solid var(--danger)", color: "var(--accent-pink)" }}
            >
              <Icon name="alert-circle" />
              {error}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center gap-4 mb-5">
            <div className="flex items-center gap-3">
              <span
                className="inline-flex items-center justify-center w-14 h-14 rounded-[4px] border text-2xl shrink-0"
                style={{
                  borderColor: "var(--accent)",
                  background: "var(--bg-primary)",
                  color: "var(--accent)",
                }}
                title="Selected icon preview"
              >
                <WikiIcon name={selected} />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
                  Selected icon
                </p>
                <p className="text-sm font-medium truncate">
                  {isImage
                    ? "Uploaded image"
                    : selected.startsWith(MATERIAL_ICON_PREFIX)
                      ? selected.slice(MATERIAL_ICON_PREFIX.length).replace(/_/g, " ")
                      : selected || "Default"}
                </p>
              </div>
            </div>

            <div className="flex-1 min-w-0">
              <label className="block text-xs font-semibold mb-1.5" style={{ color: "var(--text-secondary)" }}>
                Search Material icons
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm" style={{ color: "var(--text-muted)" }}>
                  <Icon name="search" />
                </span>
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search by name..."
                  className="w-full pl-9 pr-3 py-2.5 rounded-[3px] border text-sm"
                  style={{
                    background: "var(--bg-primary)",
                    borderColor: "var(--border-color)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>
            </div>
          </div>

          <div
            className="mb-5 rounded-[4px] border border-dashed p-4 transition-colors"
            style={{
              borderColor: dragOver ? "var(--accent)" : "var(--border-color)",
              background: dragOver ? "var(--accent-soft)" : "var(--bg-primary)",
            }}
            onDragOver={(event) => {
              event.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragOver(false);
              const file = event.dataTransfer.files?.[0];
              handleFile(file);
            }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
              <div className="text-sm">
                <p className="font-semibold flex items-center gap-2">
                  <Icon name="cloud-upload" style={{ color: "var(--accent)" }} />
                  Upload or paste a custom icon
                </p>
                <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>
                  Press <kbd className="mono px-1.5 py-0.5 rounded-[2px] border" style={{ borderColor: "var(--line)", background: "var(--bg-card)" }}>Ctrl+V</kbd>{" "}
                  to paste an image from the clipboard, drop a file here, or browse. Images are resized to 128px.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => fileInputRef.current?.click()}
                  className="btn btn-secondary btn-sm"
                >
                  <Icon name="folder-open" />
                  {processing ? "Processing..." : "Browse"}
                </button>
                {isImage && (
                  <button
                    type="button"
                    onClick={() => setSelected(MATERIAL_ICON_PREFIX + "folder")}
                    className="btn btn-ghost btn-sm"
                  >
                    <Icon name="trash" />
                    Remove
                  </button>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    handleFile(file);
                  }}
                />
              </div>
            </div>
          </div>

          <p className="text-xs font-semibold uppercase tracking-wide mb-3" style={{ color: "var(--text-muted)" }}>
            Material icons ({filtered.length})
          </p>
          {filtered.length === 0 ? (
            <p className="text-sm py-6 text-center" style={{ color: "var(--text-muted)" }}>
              No Material icons match &quot;{query}&quot;.
            </p>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2">
              {filtered.map((icon) => {
                const valueKey = MATERIAL_ICON_PREFIX + icon.name;
                const active = selected === valueKey;
                return (
                  <button
                    key={icon.name}
                    type="button"
                    onClick={() => setSelected(valueKey)}
                    title={icon.label}
                    className="flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-[3px] border text-center transition-all"
                    style={{
                      borderColor: active ? "var(--accent)" : "var(--border-color)",
                      background: active ? "var(--accent-soft)" : "var(--bg-primary)",
                      color: active ? "var(--accent)" : "var(--text-secondary)",
                    }}
                  >
                    <span className="text-[24px] leading-none flex items-center justify-center">
                      <WikiIcon name={valueKey} framed={false} />
                    </span>
                    <span className="text-[10px] leading-tight truncate w-full" title={icon.label}>
                      {icon.label}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div
          className="flex items-center justify-end gap-2 px-5 py-4 border-t"
          style={{ borderColor: "var(--line)", background: "var(--bg-primary)" }}
        >
          <button type="button" onClick={onClose} className="btn btn-ghost">
            Cancel
          </button>
          <button
            type="button"
            disabled={processing}
            onClick={() => {
              onApply(selected);
              onClose();
            }}
            className="btn btn-primary"
          >
            <Icon name="check" />
            Use icon
          </button>
        </div>
      </div>
    </div>
  );
}
