# راهیار

سامانهٔ ثبت و پیگیری درخواست‌های پشتیبانی دانشگاه. ورود و خروج دانشجو با نشست MySQL در محیط توسعه آمادهٔ آزمون‌اند.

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

رابط توسعه روی `http://127.0.0.1:5173` است. با `demo-student` یا `demo-student-2` و رمز زمان seed وارد شوید. Vite مسیر `/api` را به Express روی `127.0.0.1:3000` می‌فرستد. `GET /api/v1/health/` وضعیت فرایند API را گزارش می‌دهد.

برای آزمون یکپارچهٔ نشست، پایگاه موقت جداگانه را migrate و seed کنید. سپس `npm test` را با `RAHYAR_TEST_DATABASE_URL` و `RAHYAR_TEST_DEMO_PASSWORD` اجرا کنید.

[معماری](docs/architecture.md) · [قرارداد API](docs/api.md) · [وایرفریم](docs/student-wireframe.html) · [لاگ پروژه](PROJECT_LOG.md)
