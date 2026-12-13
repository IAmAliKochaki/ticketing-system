# راهیار

سامانهٔ ثبت و پیگیری درخواست‌های پشتیبانی دانشگاه. وضعیت فعلی، اسکلت توسعه و بررسی ارتباط React با API است.

## اجرای محلی

با Node.js 22 و npm، در ریشهٔ مخزن اجرا کنید:

```bash
npm ci
npm test
npm run build
```

برای اجرای توسعه در دو ترمینال جدا:

```bash
npm run dev:api
npm run dev:web
```

رابط توسعه روی `http://127.0.0.1:5173` است. Vite مسیر `/api` را به Express روی `127.0.0.1:3000` می‌فرستد. صفحهٔ آغازین پاسخ `GET /api/v1/health/` را نمایش می‌دهد. این endpoint وضعیت فرایند API را گزارش می‌دهد.

اسکیمای Prisma مدل‌های اولیهٔ حساب، واحد، دسته و تیکت را تعریف می‌کند. برای تنظیم اتصال محلی، الگوی `backend/.env.example` را در `backend/.env` کپی کنید و مشخصات حساب اختصاصی MySQL را وارد کنید. برای بررسی اسکیمای مستقل و تولید Client:

```bash
npm run db:validate --workspace backend
npm run db:generate --workspace backend
```

برای اجرای migration ثبت‌شده روی پایگاه اختصاصی توسعه، از پوشهٔ بک‌اند اجرا کنید:

```bash
cd backend
npx prisma migrate deploy
```

[معماری](docs/architecture.md) · [قرارداد API](docs/api.md) · [وایرفریم](docs/student-wireframe.html) · [لاگ پروژه](PROJECT_LOG.md)
