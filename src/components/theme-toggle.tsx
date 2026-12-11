"use client";

import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const dark = !mounted || resolvedTheme !== "light";

  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? "light" : "dark")}
      className="rounded-full border border-line bg-card px-3 py-1.5 text-xs text-muted transition hover:text-ink"
      aria-label={dark ? "切换亮色" : "切换暗色"}
    >
      {mounted ? (dark ? "亮色" : "暗色") : "主题"}
    </button>
  );
}
