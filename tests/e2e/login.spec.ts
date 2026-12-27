import { test, expect } from "@playwright/test";

test.describe("LexPay Login", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "Welcome back." })
    ).toBeVisible({ timeout: 15000 });
  });

  test("should display login form", async ({ page }) => {
    await expect(page.locator("#email")).toBeVisible();
    await expect(page.locator("#password")).toBeVisible();

    await expect(
      page.getByRole("button", { name: "Sign in to LexPay" })
    ).toBeVisible();
  });

  test("should display error for invalid login credentials", async ({ page }) => {
    await page.route("**/api/auth/login", async (route) => {
      await route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({
          error: "Invalid email or password",
        }),
      });
    });

    await page.locator("#email").fill("invalid-user@example.com");
    await page.locator("#password").fill("InvalidPassword123!");

    await page.getByRole("button", { name: "Sign in to LexPay" }).click();

    await expect(
      page.getByText("Invalid email or password")
    ).toBeVisible({ timeout: 15000 });
  });
});
