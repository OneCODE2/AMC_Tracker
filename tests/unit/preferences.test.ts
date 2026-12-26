import { describe, expect, it } from "vitest";
import { uiPreferencesSchema } from "@/lib/preferences";

describe("uiPreferencesSchema (Vesta AnankePreferences parity)", () => {
  it("accepts valid light/dark preferences", () => {
    expect(uiPreferencesSchema.parse({ theme: "light", isDesktopSidebarCollapsed: false })).toEqual({
      theme: "light",
      isDesktopSidebarCollapsed: false,
    });
    expect(uiPreferencesSchema.parse({ theme: "dark", isDesktopSidebarCollapsed: true })).toEqual({
      theme: "dark",
      isDesktopSidebarCollapsed: true,
    });
  });

  it("rejects invalid theme values", () => {
    expect(uiPreferencesSchema.safeParse({ theme: "purple", isDesktopSidebarCollapsed: false }).success).toBe(false);
  });
});
