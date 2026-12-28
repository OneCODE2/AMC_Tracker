"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { ToastProvider } from "@/components/ui/toast";
import { GlobalFetchProgressBar } from "@/components/ui/navigation-progress";
import {
  DEFAULT_UI_PREFERENCES,
  UI_PREFERENCES_STORAGE_KEY,
  uiPreferencesSchema,
  type UiPreferences,
} from "@/lib/preferences";

interface PreferencesContextValue {
  preferences: UiPreferences;
  setTheme: (theme: "light" | "dark") => void;
  toggleTheme: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleSidebar: () => void;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

function applyColorMode(theme: "light" | "dark") {
  if (typeof document !== "undefined") {
    document.documentElement.setAttribute("data-color-mode", theme);
  }
}

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60_000,
            gcTime: 5 * 60_000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      }),
  );

  const [preferences, setPreferences] = useState<UiPreferences>(DEFAULT_UI_PREFERENCES);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(UI_PREFERENCES_STORAGE_KEY);
      if (raw) {
        const parsed = uiPreferencesSchema.safeParse(JSON.parse(raw));
        if (parsed.success) {
          setPreferences(parsed.data);
          applyColorMode(parsed.data.theme);
          return;
        }
      }
    } catch {
      // Ignore malformed storage values and keep defaults
    }
    applyColorMode(DEFAULT_UI_PREFERENCES.theme);
  }, []);

  const persist = useCallback((updater: (prev: UiPreferences) => UiPreferences) => {
    setPreferences((prev) => {
      const next = updater(prev);
      applyColorMode(next.theme);
      try {
        localStorage.setItem(UI_PREFERENCES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore quota errors
      }
      return next;
    });
  }, []);

  const setTheme = useCallback((theme: "light" | "dark") => persist((p) => ({ ...p, theme })), [persist]);
  const toggleTheme = useCallback(
    () => persist((p) => ({ ...p, theme: p.theme === "light" ? "dark" : "light" })),
    [persist],
  );
  const setSidebarCollapsed = useCallback(
    (collapsed: boolean) => persist((p) => ({ ...p, isDesktopSidebarCollapsed: collapsed })),
    [persist],
  );
  const toggleSidebar = useCallback(
    () => persist((p) => ({ ...p, isDesktopSidebarCollapsed: !p.isDesktopSidebarCollapsed })),
    [persist],
  );

  return (
    <QueryClientProvider client={queryClient}>
      <PreferencesContext.Provider
        value={{ preferences, setTheme, toggleTheme, setSidebarCollapsed, toggleSidebar }}
      >
        <ToastProvider>
          <GlobalFetchProgressBar />
          {children}
        </ToastProvider>
      </PreferencesContext.Provider>
    </QueryClientProvider>
  );
}

export function useUiPreferences() {
  const ctx = useContext(PreferencesContext);
  if (!ctx) throw new Error("useUiPreferences must be used within AppProviders");
  return ctx;
}
