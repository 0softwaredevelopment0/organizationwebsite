import type { CSSProperties } from "react";

// Small inline icon set (stroke icons on a 24px grid + filled brand marks).
// Accepts either a short name ("github") or a legacy Font Awesome class
// string ("fa-solid fa-book"), so icon names stored in the database keep working.

const STROKE_ICONS: Record<string, string> = {
  "loader": "M12 3a9 9 0 1 0 9 9",
  "x": "M6 6l12 12M18 6L6 18",
  "check": "M4.5 12.5l5 5 10-11",
  "plus": "M12 5v14M5 12h14",
  "minus": "M5 12h14",
  "arrow-left": "M19 12H5M11 6l-6 6 6 6",
  "arrow-right": "M5 12h14M13 6l6 6-6 6",
  "chevron-right": "M9 5l7 7-7 7",
  "chevron-down": "M5 9l7 7 7-7",
  "external-link": "M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
  "login": "M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5M15 8l4 4-4 4M19 12H9",
  "logout": "M14 4h5a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-5M10 8l-4 4 4 4M6 12h10",
  "lock": "M6 11h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1zM8 11V7a4 4 0 0 1 8 0v4",
  "lock-open": "M6 11h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1zM8 11V7a4 4 0 0 1 7.5-2",
  "key": "M14.5 9.5a4.5 4.5 0 1 1-2.2 2.2M12 11l-8 8v3h3l1-1v-2h2v-2h2l1.5-1.5",
  "shield": "M12 3l7 3v6c0 4.2-2.8 7.5-7 9-4.2-1.5-7-4.8-7-9V6l7-3zM9 12l2 2 4-4",
  "fingerprint": "M12 11a2 2 0 0 1 2 2c0 3-1 5-1 5M8 12a4 4 0 0 1 8 0c0 2-.4 4-1 5M5 12a7 7 0 0 1 14 0c0 1.5-.2 3-.5 4M10 20c1-1.5 1.5-3.5 1.5-6",
  "alert-triangle": "M12 4l9 16H3L12 4zM12 10v4M12 17.5v.01",
  "alert-circle": "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 8v5M12 16.5v.01",
  "info": "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 7.5v.01",
  "check-circle": "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12.5l2.5 2.5 5-5.5",
  "x-circle": "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9 9l6 6M15 9l-6 6",
  "dot": "M12 12h.01",
  "dot-filled": "M12 12h.01",
  "refresh": "M20 11a8 8 0 0 0-14.5-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14.5 4L20 15M20 20v-5h-5",
  "folder": "M3 7a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7z",
  "folder-open": "M3 7a1 1 0 0 1 1-1h5l2 2h8a1 1 0 0 1 1 1v1H3V7zM3 10h18l-2 8H5l-2-8z",
  "file-text": "M6 3h8l4 4v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM14 3v4h4M8 12h8M8 16h8M8 8h3",
  "book": "M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5zM4 19a2 2 0 0 1 2-2h13M8 7h7",
  "newspaper": "M4 5h13v14H5a1 1 0 0 1-1-1V5zM17 8h3v10a1 1 0 0 1-1 1h-2M7 9h7M7 12h7M7 15h4",
  "star": "M12 3.5l2.6 5.4 5.9.8-4.3 4.2 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.2 5.9-.8L12 3.5z",
  "star-half": "M12 3.5l2.6 5.4 5.9.8-4.3 4.2 1 5.9-5.2-2.8V3.5z",
  "git-fork": "M6 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM18 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM12 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM6 8v2a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8M12 12v3",
  "git-branch": "M6 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM6 8v12M18 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM18 10V8a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v4",
  "git-commit": "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM3 12h6M15 12h6",
  "git-pr": "M6 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM6 8v12M18 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 8v6a3 3 0 0 1-3 3h-3M14 15l-2 2 2 2",
  "code": "M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 5l-3 14",
  "trash": "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5",
  "layers": "M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5",
  "send": "M21 3L3 10.5l7 2.5 2.5 7L21 3zM10 13l4.5-4.5",
  "hourglass": "M7 3h10M7 21h10M7 3c0 6 5 6 5 9s-5 3-5 9M17 3c0 6-5 6-5 9s5 3 5 9",
  "crown": "M4 18h16M4 18L3 7l5 4 4-6 4 6 5-4-1 11",
  "link": "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  "comment": "M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9l-5 4V6a1 1 0 0 1 1-1z",
  "comment-slash": "M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9l-5 4V6a1 1 0 0 1 1-1zM3 3l18 18",
  "cubes": "M12 3l4 2.2v4.6L12 12 8 9.8V5.2L12 3zM6 12l4 2.2v4.6L6 21l-4-2.2v-4.6L6 12zM18 12l4 2.2v4.6L18 21l-4-2.2v-4.6L18 12z",
  "cube": "M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3zM4 7.5l8 4.5 8-4.5M12 12v9",
  "database": "M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6",
  "terminal": "M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM7 9l3 3-3 3M13 15h4",
  "settings": "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19 12l1.5-1-1-2.6-1.8.4a6.5 6.5 0 0 0-1.5-1.5l.4-1.8-2.6-1-1 1.5a6.5 6.5 0 0 0-2 0l-1-1.5-2.6 1 .4 1.8a6.5 6.5 0 0 0-1.5 1.5l-1.8-.4-1 2.6L5 12l-1.5 1 1 2.6 1.8-.4a6.5 6.5 0 0 0 1.5 1.5l-.4 1.8 2.6 1 1-1.5a6.5 6.5 0 0 0 2 0l1 1.5 2.6-1-.4-1.8a6.5 6.5 0 0 0 1.5-1.5l1.8.4 1-2.6L19 12z",
  "globe": "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c2.5 2.5 3.7 5.5 3.7 9s-1.2 6.5-3.7 9c-2.5-2.5-3.7-5.5-3.7-9S9.5 5.5 12 3z",
  "user": "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.6-6 8-6s8 2 8 6",
  "users": "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2 21c0-3.4 3.1-5.5 7-5.5s7 2.1 7 5.5M16 4.3a3.5 3.5 0 0 1 0 6.4M18 15.7c2.4.7 4 2.4 4 5.3",
  "save": "M5 3h11l3 3v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM8 3v5h7V3M8 21v-7h8v7",
  "eye": "M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  "eye-slash": "M3 3l18 18M10.6 5.2A10.9 10.9 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.3 4.2M6.2 6.7C3.5 8.5 2 12 2 12s3.6 7 10 7c1.7 0 3.2-.4 4.5-1.1M9.9 9.9a3 3 0 0 0 4.2 4.2",
  "pen": "M4 20l1-5L16 4l4 4L9 19l-5 1zM14 6l4 4",
  "calendar": "M4 6h16a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM3 10h18M8 3v4M16 3v4",
  "home": "M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10",
  "tag": "M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9-9-9zM7.5 7.5v.01",
  "flask": "M9 3h6M10 3v6L4.5 19a1.5 1.5 0 0 0 1.3 2h12.4a1.5 1.5 0 0 0 1.3-2L14 9V3M7 15h10",
  "gauge": "M4 18a9 9 0 1 1 16 0M12 14l4-4",
  "list": "M8 6h13M8 12h13M8 18h13M4 6v.01M4 12v.01M4 18v.01",
  "list-ol": "M10 6h11M10 12h11M10 18h11M4 5h1v4M4 9h2M4 14.5c0-.8 2-1 2 0 0 .8-2 1.5-2 2.5h2",
  "bar-chart": "M4 20V10M10 20V4M16 20v-7M22 20H2",
  "signal": "M4 20v-3M9 20v-7M14 20V9M19 20V4",
  "hash": "M5 9h14M5 15h14M10 4L8 20M16 4l-2 16",
  "ban": "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM5.6 5.6l12.8 12.8",
  "plug": "M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0V8zM12 17v4",
  "scale": "M12 4v17M7 21h10M5 8h14M12 4L7 8l-3 6a4 4 0 0 0 8 0L9 8M12 4l5 4 3 6a4 4 0 0 1-8 0l3-6",
  "smartphone": "M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2",
  "paperclip": "M20 11l-8.5 8.5a5 5 0 0 1-7-7L13 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L14 7",
  "cloud-upload": "M7 18a4.5 4.5 0 0 1-.7-8.9A6 6 0 0 1 18 10a4 4 0 0 1 0 8H7zM12 20v-8M9 15l3-3 3 3",
  "rocket": "M12 3c3 1.5 5 4.5 5 8l-3 3H10l-3-3c0-3.5 2-6.5 5-8zM10 14l-3 2-1 4 4-1 2-3M14 14l3 2 1 4-4-1-2-3M12 9v.01",
  "medal": "M12 15a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM8.5 14L7 21l5-2.5L17 21l-1.5-7",
  "people": "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2 21c0-3.4 3.1-5.5 7-5.5s7 2.1 7 5.5M17 4.5a3.5 3.5 0 0 1 0 6M18 15.6c2.4.7 4 2.4 4 5.4",
  "floppy": "M5 3h11l3 3v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM8 3v5h7V3M8 21v-7h8v7",
};

// Brand marks are filled paths (24px viewBox).
const FILLED_ICONS: Record<string, string> = {
  github:
    "M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12",
  discord:
    "M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.865-.608 1.25a18.27 18.27 0 0 0-5.487 0c-.164-.393-.406-.875-.618-1.25a.077.077 0 0 0-.078-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.028C.533 9.046-.32 13.58.099 18.058a.082.082 0 0 0 .031.056 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.873-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.1 13.1 0 0 1-1.873-.892.077.077 0 0 1-.007-.128c.126-.094.252-.192.372-.291a.074.074 0 0 1 .077-.011c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.099.246.198.373.292a.077.077 0 0 1-.007.128 12.3 12.3 0 0 1-1.873.891.077.077 0 0 0-.04.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.84 19.84 0 0 0 6.002-3.03.077.077 0 0 0 .032-.055c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.029zM8.02 15.331c-1.182 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.211 0 2.176 1.095 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.175 1.095 2.156 2.42 0 1.333-.946 2.418-2.156 2.418z",
};

const ALIASES: Record<string, string> = {
  spinner: "loader",
  "times": "x",
  "xmark": "x",
  "triangle-exclamation": "alert-triangle",
  "circle-exclamation": "alert-circle",
  "circle-info": "info",
  "circle-check": "check-circle",
  "circle-xmark": "x-circle",
  "circle": "dot",
  "dot": "dot",
  "rotate": "refresh",
  "arrow-right-to-bracket": "login",
  "right-to-bracket": "login",
  "right-from-bracket": "logout",
  "shield-halved": "shield",
  "arrow-up-right-from-square": "external-link",
  "code-branch": "git-branch",
  "code-fork": "git-fork",
  "code-commit": "git-commit",
  "code-pull-request": "git-pr",
  "trash-can": "trash",
  "layer-group": "layers",
  "paper-plane": "send",
  "hourglass-half": "hourglass",
  "comment-slash": "comment-slash",
  "comments": "comment",
  "user-group": "users",
  "people-group": "people",
  "gear": "settings",
  "gears": "settings",
  "floppy-disk": "save",
  "house": "home",
  "vial": "flask",
  "gauge-simple-high": "gauge",
  "list-ol": "list-ol",
  "chart-simple": "bar-chart",
  "triangle": "alert-triangle",
  "file-lines": "file-text",
  "pen-to-square": "pen",
  "edit": "pen",
  "arrow": "arrow-right",
  "proof": "shield",
  "mobile-screen": "smartphone",
  "sign-in": "login",
  "sign-out": "logout",
  "upload": "cloud-upload",
  "balance": "scale",
  "scale-balanced": "scale",
  "rocket": "rocket",
  "medal": "medal",
  "cube": "cube",
  "cubes": "cubes",
  "database": "database",
  "terminal": "terminal",
  "globe": "globe",
  "calendar": "calendar",
  "tag": "tag",
  "hashtag": "hash",
  "ban": "ban",
  "plug": "plug",
  "signal": "signal",
  "star-half-stroke": "star-half",
  "lock-open": "lock-open",
  "key": "key",
  "fingerprint": "fingerprint",
  "link": "link",
  "eye": "eye",
  "eye-slash": "eye-slash",
  "pen": "pen",
  "crown": "crown",
  "newspaper": "newspaper",
  "book": "book",
  "folder": "folder",
  "folder-open": "folder-open",
  "list": "list",
};

export type IconName = keyof typeof STROKE_ICONS | keyof typeof FILLED_ICONS | string;

function normalize(raw: string): string {
  const tokens = raw.trim().split(/\s+/);
  const last = tokens[tokens.length - 1] || "";
  const stripped = last.startsWith("fa-") ? last.slice(3) : last;
  return ALIASES[stripped] || stripped;
}

export default function Icon({
  name,
  className = "",
  style,
  size,
  strokeWidth = 1.75,
}: {
  name: IconName;
  className?: string;
  style?: CSSProperties;
  size?: number | string;
  strokeWidth?: number;
}) {
  const key = normalize(name);
  const filled = FILLED_ICONS[key];

  if (filled) {
    return (
      <svg
        viewBox="0 0 24 24"
        width={size}
        height={size}
        className={`inline-block h-[1em] w-[1em] shrink-0 ${className}`}
        style={style}
        fill="currentColor"
        aria-hidden="true"
        focusable="false"
      >
        <path d={filled} />
      </svg>
    );
  }

  const path = STROKE_ICONS[key] || STROKE_ICONS["file-text"];
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={`inline-block h-[1em] w-[1em] shrink-0 ${className}`}
      style={style}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={path} />
    </svg>
  );
}
