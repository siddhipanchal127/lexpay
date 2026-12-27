import { test, expect } from "@playwright/test";

test.describe("LexPay Session Security", () => {
  test("should reject unauthenticated session checks", async ({ request }) => {
    const response = await request.get("/api/auth/me");

    expect(response.status()).toBe(401);

    const body = await response.json();
    expect(body.error).toBe("Authentication required");
  });

  test("should reject unauthenticated payment history access", async ({ request }) => {
    const response = await request.get("/api/payments/history");

    expect(response.status()).toBe(401);
  });

  test("should clear the session cookie on logout", async ({ request }) => {
    const response = await request.post("/api/auth/logout");

    expect(response.status()).toBe(200);

    const body = await response.json();
    expect(body.status).toBe("success");

    const setCookie = response.headers()["set-cookie"] || "";
    expect(setCookie).toContain("lexpay_session");
  });
});
