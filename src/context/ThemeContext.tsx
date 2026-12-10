"use client";

import { createContext, useCallback, useContext, useEffect, useSyncExternalStore, type ReactNode } from "react";

export type Theme = "dark" | "light";

type ThemeValue = {
  theme: Theme;
  toggle: () => void;
};

const ThemeContext = createContext<ThemeValue>({ theme: "dark", toggle: () => {} });
let volatileTheme: Theme = "dark";

function readTheme(): Theme {
  if (typeof window === "undefined") return "dark";
  try {
    const saved = localStorage.getItem("fadak-theme");
    if (saved === "dark" || saved === "light") {
      volatileTheme = saved;
      return saved;
    }
  } catch {
    // Fall back to the in-memory preference if storage is unavailable.
  }
  return volatileTheme;
}

function subscribeToTheme(onChange: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", onChange);
  window.addEventListener("fadak-theme-change", onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener("fadak-theme-change", onChange);
  };
}

function getServerTheme(): Theme {
  return "dark";
}

/** تم پیش‌فرض شب است؛ انتخاب روز/شب در مسیرها، نشست‌ها و زبانه‌های سایت هماهنگ می‌ماند. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const theme = useSyncExternalStore(subscribeToTheme, readTheme, getServerTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    const color = theme === "light" ? "#f4f0e8" : "#0a0a0a";
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.setAttribute("name", "theme-color");
      document.head.appendChild(meta);
    }
    meta.setAttribute("content", color);
  }, [theme]);

  const toggle = useCallback(() => {
    const nextTheme: Theme = theme === "dark" ? "light" : "dark";
    volatileTheme = nextTheme;
    try {
      localStorage.setItem("fadak-theme", nextTheme);
    } catch {
      // The current tab remains usable even when storage is blocked.
    }
    window.dispatchEvent(new Event("fadak-theme-change"));
  }, [theme]);

  return <ThemeContext.Provider value={{ theme, toggle }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
