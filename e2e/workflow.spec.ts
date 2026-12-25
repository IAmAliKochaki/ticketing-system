import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, username: string) {
  const password = process.env.RAHYAR_TEST_DEMO_PASSWORD;
  if (!password) throw new Error("Missing test password");
  await page.getByLabel("شناسهٔ کاربری").fill(username);
  await page.getByLabel("رمز عبور").fill(password);
  await page.getByRole("button", { name: "ورود", exact: true }).click();
}

test("student and agent complete a ticket", async ({ browser }, testInfo) => {
  test.setTimeout(90000);
  const student = await browser.newContext({ baseURL: "http://127.0.0.1:5178", viewport: testInfo.project.use.viewport });
  const agent = await browser.newContext({ baseURL: "http://127.0.0.1:5178", viewport: testInfo.project.use.viewport });
  try {
    const studentPage = await student.newPage();
    const agentPage = await agent.newPage();
    const title = "آزمون گردش " + randomUUID().slice(0, 8);
    await studentPage.goto("/");
    await login(studentPage, "demo-student");
    await studentPage.getByRole("link", { name: "ثبت تیکت", exact: true }).click();
    await studentPage.getByLabel("دستهٔ درخواست").selectOption({ label: "ثبت‌نام آزمایشی" });
    await studentPage.getByLabel("عنوان", { exact: true }).fill(title);
    await studentPage.getByLabel("شرح درخواست").fill("شرح آزمایشی");
    await studentPage.getByRole("button", { name: "ثبت تیکت", exact: true }).click();
    await studentPage.getByRole("link", { name: "گفتگو و تاریخچه" }).click();
    const detailUrl = studentPage.url();
    await expect(studentPage.getByRole("heading", { name: title })).toBeVisible();
    await agentPage.goto("/");
    await login(agentPage, "demo-agent");
    await agentPage.getByRole("link", { name: title }).click();
    await agentPage.getByRole("button", { name: "پذیرش", exact: true }).click();
    await agentPage.getByRole("button", { name: "درخواست اطلاعات" }).click();
    await expect(agentPage.getByText("نیازمند پاسخ", { exact: false }).first()).toBeVisible();
    await studentPage.goto(detailUrl);
    await studentPage.getByLabel("پیام", { exact: true }).fill("اطلاعات تکمیلی");
    await studentPage.getByRole("button", { name: "ارسال پیام" }).click();
    await agentPage.getByRole("button", { name: "تازه سازی" }).click();
    await agentPage.getByRole("button", { name: "اعلام حل" }).click();
    await studentPage.getByRole("button", { name: "تازه سازی" }).click();
    await studentPage.getByRole("button", { name: "بستن", exact: true }).click();
    await expect(studentPage.getByText("بسته شده", { exact: false }).first()).toBeVisible();
  } finally {
    await student.close();
    await agent.close();
  }
});
