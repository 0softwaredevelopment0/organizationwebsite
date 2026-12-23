import type { CSSProperties } from "react";
import Icon from "@/components/Icon";
import { MATERIAL_ICON_MAP, MATERIAL_ICON_PREFIX } from "@/lib/material-icons";

// Renders a wiki icon value:
// - "material:<name>" — bundled Material Symbols preset
// - "data:image/..."  — uploaded/pasted icon image, shown inside a frame
// - anything else     — legacy Font Awesome class / short name via Icon

export default function WikiIcon({
  name,
  className = "",
  style,
  size,
  strokeWidth,
  framed = true,
}: {
  name: string;
  className?: string;
  style?: CSSProperties;
  size?: number | string;
  strokeWidth?: number;
  /** Draw a border frame around uploaded image icons. */
  framed?: boolean;
}) {
  const raw = (name || "").trim();

  if (raw.startsWith("data:image/")) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={raw}
        alt=""
        width={size}
        height={size}
        className={`inline-block h-[1em] w-[1em] shrink-0 object-contain ${framed ? "rounded-[3px] border p-[1px]" : ""} ${className}`}
        style={{ ...style, ...(framed ? { borderColor: "var(--border-color)", background: "var(--bg-primary)" } : {}) }}
      />
    );
  }

  if (raw.startsWith(MATERIAL_ICON_PREFIX)) {
    const key = raw.slice(MATERIAL_ICON_PREFIX.length);
    const preset = MATERIAL_ICON_MAP[key] || MATERIAL_ICON_MAP.folder;
    return (
      <svg
        viewBox="0 -960 960 960"
        width={size}
        height={size}
        className={`inline-block h-[1em] w-[1em] shrink-0 ${className}`}
        style={style}
        fill="currentColor"
        aria-hidden="true"
        focusable="false"
      >
        <path d={preset.path} />
      </svg>
    );
  }

  // Plain names that match a Material preset are accepted as a convenience.
  if (MATERIAL_ICON_MAP[raw]) {
    const preset = MATERIAL_ICON_MAP[raw];
    return (
      <svg
        viewBox="0 -960 960 960"
        width={size}
        height={size}
        className={`inline-block h-[1em] w-[1em] shrink-0 ${className}`}
        style={style}
        fill="currentColor"
        aria-hidden="true"
        focusable="false"
      >
        <path d={preset.path} />
      </svg>
    );
  }

  return <Icon name={raw || "file-text"} className={className} style={style} size={size} strokeWidth={strokeWidth} />;
}
