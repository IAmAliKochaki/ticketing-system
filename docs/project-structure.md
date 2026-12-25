# C | ساختار پروژه

| مسیر | مسئولیت |
|---|---|
| `backend/src/app.ts` و `server.ts` | ساخت برنامهٔ Express و راه‌اندازی فرایند |
| `backend/src/auth.ts` و `session-store.ts` | ورود، خروج، CSRF و ذخیرهٔ نشست در MySQL |
| `backend/src/tickets.ts` | اعتبارسنجی، ثبت و خواندن تیکت‌های محدود به مالک |
| `backend/prisma/` | مدل رابطه‌ای، migration ثبت‌شده و seed دادهٔ دمو |
| `backend/src/*.test.ts` | آزمون فرایند HTTP و آزمون یکپارچهٔ MySQL |
| `frontend/src/` | رابط فارسی React، مسیر دانشجو و ارتباط با API |
| `e2e/` و `playwright.config.ts` | آزمون مسیر واقعی از مرورگر روی پایگاه آزمایشی |
| `docs/` | طراحی، قراردادها، نمودارها و گزارش اسپرینت |
| `package.json` و `package-lock.json` | مدیریت workspaceها و نسخهٔ وابستگی‌ها |

[راهنمای اجرا](../README.md) · [معماری](architecture.md)

در اسپرینت سوم، `backend/src/workflow.ts` مسیرهای گردش، تاریخچه، پیوست و کاتالوگ مدیر و `frontend/src/workspace.tsx` صف، گفتگو و پنل مدیریت را فراهم می کنند. آزمون های جدید در `backend/src/workflow.test.ts` و `e2e/workflow.spec.ts` قرار دارند.
