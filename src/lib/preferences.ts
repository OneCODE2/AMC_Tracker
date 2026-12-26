import { z } from "zod";

/**
 * Mirrors Vesta's `AnankePreferences` (`packages/ananke/src/domainModels/anankeConfiguration.ts`).
 */
export const uiPreferencesSchema = z.object({
  theme: z.enum(["light", "dark"]),
  isDesktopSidebarCollapsed: z.boolean(),
});

export type UiPreferences = z.infer<typeof uiPreferencesSchema>;

export const DEFAULT_UI_PREFERENCES: UiPreferences = {
  theme: "light",
  isDesktopSidebarCollapsed: false,
};

export const UI_PREFERENCES_STORAGE_KEY = "oclp_ui_preferences";
