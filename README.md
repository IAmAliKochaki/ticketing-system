# راهیار

سامانهٔ ثبت و پیگیری درخواست‌های پشتیبانی دانشگاه. مسیر دانشجو از ورود تا ثبت، فهرست و مشاهدهٔ جزئیات تیکت در محیط توسعه آمادهٔ آزمون است.

## اجرای محلی

با Node.js 22 و npm، در ریشهٔ مخزن اجرا کنید:

```bash
npm ci
npm test
npm run build
```

الگوی `backend/.env.example` را در `backend/.env` کپی کنید. نشانی پایگاه اختصاصی MySQL را در `DATABASE_URL` بگذارید، یک `SESSION_SECRET` تصادفی با دست‌کم ۳۲ نویسه تعیین کنید و برای دو حساب ساختگی یک `DEMO_PASSWORD` با دست‌کم ۱۲ نویسه انتخاب کنید. راه تولید راز نشست با Node:

```bash
node -e 'console.log(require("node:crypto").randomBytes(32).toString("hex"))'
```

پایگاه توسعه باید از قبل وجود داشته باشد. از پوشهٔ بک‌اند، migration و seed را اجرا کنید. seed در اجرای دوباره، رمز حساب موجود را بازنویسی نمی‌کند.

```bash
cd backend
npm run db:generate
npx prisma migrate deploy
npx prisma db seed
```

از ریشهٔ مخزن در دو ترمینال جدا:

```bash
npm run dev:api
npm run dev:web
```

رابط توسعه روی `http://127.0.0.1:5173` است. با `demo-student` یا `demo-student-2` و رمز زمان seed وارد شوید. Vite مسیر `/api` را به Express روی `127.0.0.1:3000` می‌فرستد. `GET /api/v1/health/` وضعیت فرایند API را گزارش می‌دهد. مستند تعاملی محلی در `http://127.0.0.1:5173/api/docs/` نمایش داده می‌شود.

برای آزمون یکپارچهٔ نشست و ثبت تیکت، پایگاه موقت جداگانه را migrate و seed کنید. سپس `npm test` را با `RAHYAR_TEST_DATABASE_URL` و `RAHYAR_TEST_DEMO_PASSWORD` اجرا کنید.

در رابط، پس از ورود «ثبت تیکت» را بزنید و دستهٔ آزمایشی، عنوان و شرح را وارد کنید. صفحهٔ جزئیات شناسهٔ پیگیری را نشان می‌دهد. با بارگذاری دوباره، جزئیات از MySQL خوانده می‌شود.

[معماری](docs/architecture.md) · [قرارداد API](docs/api.md) · [طرح Figma](https://www.figma.com/design/DaVLAhXEEvw6MzHz5RmZzS?node-id=0-1) · [وایرفریم مرورگری](docs/student-wireframe.html) · [لاگ پروژه](PROJECT_LOG.md) · [برد و سناریوی تحویل اسپرینت دوم](docs/sprint-reports/handoff.md)

## آزمون مرورگری

مرورگر Chromium را یک بار با `npx playwright install chromium --only-shell` نصب کنید. برای آزمون، یک پایگاه **جدا و قابل دورریختن** بسازید و migration و seed را روی همان پایگاه اجرا کنید. آزمون در هر اندازهٔ صفحه یک تیکت نمونه ایجاد می‌کند.

`RAHYAR_TEST_DATABASE_URL` را روی نشانی همان پایگاه، `RAHYAR_TEST_DEMO_PASSWORD` را روی رمز زمان seed و `RAHYAR_TEST_SESSION_SECRET` را روی یک راز تصادفی دست‌کم ۳۲ نویسه‌ای تنظیم کنید. از ریشهٔ مخزن `npm run test:e2e` را اجرا کنید. این فرمان سرورهای آزمون را روی پورت‌های محلی ۳۰۱۸ و ۵۱۷۸ بالا می‌آورد.

## اسپرینت سوم

پس از migration و seed، حساب های demo-agent، demo-agent-2، demo-it و demo-admin نیز با رمز DEMO_PASSWORD ساخته می شوند. حساب های موجود هنگام seed دوباره رمزگذاری نمی شوند. برای دموی چرخه، با دانشجو تیکت بسازید، با کارشناس واحد وارد شوید و تیکت را بپذیرید. سپس درخواست اطلاعات، پاسخ دانشجو، اعلام حل و بستن را امتحان کنید. مدیر می تواند تیکت فعال را به واحد دیگر ارجاع دهد.

پیوست اختیاری تا ۲ مگابایت با قالب PDF، PNG و JPEG پشتیبانی می شود. دانلود به نشست مجاز نیاز دارد. نقش ها، اولویت و وضعیت در سرور کنترل می شوند.

[گزارش اسپرینت سوم](docs/sprint-reports/sprint-3.md) · [گزارش آزمون](docs/test-report.md) · [طرح فیگما](https://www.figma.com/design/DaVLAhXEEvw6MzHz5RmZzS?node-id=0-1)

## مستندات نسخه نهایی

- [طرح تکمیلی رابط](docs/workflow-wireframe.html)
- [ERD نهایی قابل ویرایش](docs/diagrams/erd-final.drawio) و [نمای SVG](docs/diagrams/erd-final.svg)
- [گردش وضعیت](docs/diagrams/workflow.mmd) و [توالی پذیرش](docs/diagrams/claim-sequence.mmd)
- [ماتریس تحویل و برنامه راه اندازی](docs/sprint-reports/final-checklist.md)
