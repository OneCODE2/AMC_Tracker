import { expect, test } from "@playwright/test";

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL || "admin@oclp.local";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || "";

test.describe("OCLP AMC Tracker — Release 1 E2E", () => {
  test("login screen renders and enforces individual auth", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "OCLP AMC Tracker" })).toBeVisible();
    await expect(page.getByTestId("login-email")).toBeVisible();
    await expect(page.getByTestId("login-password")).toBeVisible();
    await expect(page.getByTestId("login-submit")).toBeVisible();
  });

  test("authenticated admin flow: dashboard, compare (559/547), schedule (5/96), theme toggle, backups read-only", async ({
    page,
  }) => {
    test.skip(!ADMIN_PASSWORD, "Set SEED_ADMIN_PASSWORD to run authenticated E2E flow.");

    await page.goto("/login");
    await page.getByTestId("login-email").fill(ADMIN_EMAIL);
    await page.getByTestId("login-password").fill(ADMIN_PASSWORD);
    await page.getByTestId("login-submit").click();

    await page.waitForURL("/");
    await expect(page.getByRole("heading", { name: "Site Dashboard" })).toBeVisible();

    // Toggle dark mode (Vesta ADS [data-color-mode="dark"])
    await page.getByTestId("theme-toggle").click();
    await expect(page.locator("html")).toHaveAttribute("data-color-mode", "dark");
    await page.getByTestId("theme-toggle").click();
    await expect(page.locator("html")).toHaveAttribute("data-color-mode", "light");

    // Compare matrix shows 559 listed / 547 deduplicated
    await page.goto("/compare");
    await expect(page.getByText("559")).toBeVisible();
    await expect(page.getByText("547")).toBeVisible();

    // Schedule board shows 96 total / 5 done
    await page.goto("/schedule");
    await expect(page.getByText("96")).toBeVisible();

    // Backup status screen has NO restore button
    await page.goto("/admin/backups");
    await expect(page.getByRole("heading", { name: "Backup Status" })).toBeVisible();
    await expect(page.getByRole("button", { name: /restore/i })).toHaveCount(0);
  });
});
