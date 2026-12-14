import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, username: string) {
  const password = process.env.RAHYAR_TEST_DEMO_PASSWORD;
  if (!password) throw new Error("Missing browser test demo password");

  await page.getByLabel("شناسهٔ کاربری").fill(username);
  await page.getByLabel("رمز عبور").fill(password);
  await page.getByRole("button", { name: "ورود", exact: true }).click();
}

test("a student creates and reloads a ticket that another student cannot access", async ({ page }) => {
  const title = `خطای ثبت‌نام ${randomUUID().slice(0, 8)}`;
  const description = "سامانه هنگام ثبت‌نام پیام خطا نشان داد.";

  await page.goto("/");
  await login(page, "demo-student");
  await page.getByRole("link", { name: "ثبت تیکت", exact: true }).click();
  await page.getByLabel("دستهٔ درخواست").selectOption({ label: "ثبت‌نام آزمایشی" });
  await page.getByLabel("عنوان", { exact: true }).fill(title);
  await page.getByLabel("شرح درخواست").fill(description);
  await page.getByRole("button", { name: "ثبت تیکت", exact: true }).click();

  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("تیکت ثبت شد.");
  await expect(page.getByText("ثبت‌شده", { exact: true })).toBeVisible();
  await expect(page.getByText("شمارهٔ پیگیری")).toBeVisible();
  const ticketUrl = page.url();

  await page.reload();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByText(description)).toBeVisible();
  expect(await page.locator("body").evaluate((body) => body.scrollWidth))
    .toBeLessThanOrEqual(await page.locator("body").evaluate((body) => body.clientWidth));

  await page.getByRole("link", { name: "تیکت‌های من" }).click();
  await expect(page.getByRole("link", { name: title })).toBeVisible();
  await page.getByRole("button", { name: "خروج", exact: true }).click();

  await login(page, "demo-student-2");
  await expect(page.getByRole("heading", { name: "تیکت‌های من" })).toBeVisible();
  await expect(page.getByRole("link", { name: title })).toHaveCount(0);

  const lookup = page.waitForResponse((response) =>
    response.request().method() === "GET" && /\/api\/v1\/tickets\/[a-f0-9-]+\/$/.test(new URL(response.url()).pathname));
  await page.goto(ticketUrl);
  expect((await lookup).status()).toBe(404);
  await expect(page.getByRole("alert")).toHaveText("تیکت در دسترس نیست.");
});

test("Swagger UI renders the published ticket API through the development proxy", async ({ page }) => {
  await page.goto("/api/docs/");
  await expect(page.getByRole("heading", { name: "RahYar Student Ticket API" })).toBeVisible();
  await expect(page.getByText("/tickets/", { exact: true }).first()).toBeVisible();
});
