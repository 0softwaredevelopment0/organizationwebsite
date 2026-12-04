"use client";

import { useEffect, useState } from "react";

const GUILD_ID = "1535239295927853136";

type WidgetTheme = "dark" | "light";

export default function DiscordWidget({ height = 500 }: { height?: number }) {
  const [theme, setTheme] = useState<WidgetTheme>("dark");

  useEffect(() => {
    const readTheme = () => {
      setTheme(document.documentElement.dataset.theme === "light" ? "light" : "dark");
    };
    readTheme();
    window.addEventListener("theme-mode-change", readTheme);
    const observer = new MutationObserver(readTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => {
      window.removeEventListener("theme-mode-change", readTheme);
      observer.disconnect();
    };
  }, []);

  return (
    <iframe
      src={`https://discord.com/widget?id=${GUILD_ID}&theme=${theme}`}
      title="Software Development Discord server widget"
      width="100%"
      height={height}
      sandbox="allow-popups allow-popups-to-escape-sandbox allow-same-origin allow-scripts"
      frameBorder={0}
      loading="lazy"
      style={{ display: "block", width: "100%", height, border: 0 }}
    />
  );
}
