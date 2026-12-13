# B1 | پشتهٔ فناوری راهیار

| لایه | انتخاب | دلیل |
|---|---|---|
| Backend | Node.js 22 LTS، Express 5، TypeScript strict و ESM | زبان مشترک با فرانت و امکان بررسی نوع داده در زمان build |
| پایگاه داده | MySQL 8 با InnoDB و utf8mb4 | روابط و تراکنش، پشتیبانی متن فارسی |
| ORM و migration | Prisma ORM 7، Prisma Migrate، `@prisma/adapter-mariadb` | Prisma Client نوع‌دار و تاریخچهٔ migration قابل بازبینی |
| API | REST JSON با Express Router، Zod، OpenAPI 3.1 و Swagger UI | اعتبارسنجی زمان اجرا و قرارداد قابل مطالعه برای فرانت |
| ورود | express-session با مخزن نشست MySQL، Argon2id و توکن CSRF | نشست قابل ابطال سروری و کنترل درخواست‌های تغییردهنده |
| Frontend | React، TypeScript، Vite، React Router، TanStack Query، React Hook Form و Zod | رابط RTL و تفکیک فرم و وضعیت داده‌های سرور |
| آزمون | Vitest، Supertest، Playwright | پوشش سرویس HTTP، نشست و مسیر مرورگر |

Node محلی 22.23.1 با بازهٔ Node 22 پشتیبانی‌شده در Prisma 7 سازگار است. نسخهٔ دقیق پکیج‌ها و lockfile هنگام راه‌اندازی ثبت می‌شوند. [نیازمندی‌های Prisma 7](https://www.prisma.io/docs/orm/v7/reference/system-requirements)

Prisma برای MySQL از provider برابر `mysql` و adapter با نام `@prisma/adapter-mariadb` استفاده می‌کند. نام adapter بیانگر درایور است و مقصد راهیار همان سرور MySQL است. [راهنمای اتصال Prisma](https://www.prisma.io/docs/orm/v7/core-concepts/supported-databases/mysql)

TypeScript خطاهای نوعی داخل برنامه را زودتر مشخص می‌کند. داده‌های ورودی HTTP همچنان در زمان اجرا با Zod اعتبارسنجی می‌شوند. مدیریت پایه با API مجوزدار و صفحات React در فاز تکمیل هسته انجام می‌شود.
