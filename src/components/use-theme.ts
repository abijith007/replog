"use client";
import { useEffect } from "react";
export type ThemePreference = "system" | "light" | "dark";
export function useTheme(preference?: ThemePreference, loaded = false) {
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    let choice: ThemePreference = preference ?? "system";
    if (!loaded) {
      try {
        const cached = localStorage.getItem("replog-theme");
        if (cached === "light" || cached === "dark") choice = cached;
      } catch {}
    }
    const apply = () => {
      const theme =
        choice === "system" ? (media.matches ? "dark" : "light") : choice;
      document.documentElement.dataset.theme = theme;
      document.documentElement.dataset.themePreference = choice;
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute("content", theme === "dark" ? "#111216" : "#f6f6f7");
    };
    apply();
    if (loaded)
      try {
        localStorage.setItem("replog-theme", choice);
      } catch {}
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [preference, loaded]);
}
