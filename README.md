# فدک — پایگاه حفظ و نشر آثار کربلایی حسین طاهری

حسینیه مجازی هیأت فدائیان حضرت زهرا (س) — Next.js + Supabase + Vercel

## اجرا در لوکال
```bash
npm install
npm run dev
```

## دیپلوی
1. کد را روی GitHub پوش کن
2. در Vercel پروژه را Import کن
3. متغیرهای `.env.example` را در Vercel وارد کن
4. دامنه fadak.me را در Settings → Domains اضافه کن

## همگام‌سازی مراسم Telegram
- ربات را در هر دو کانال `@fadakinfo_channel` و `@hoseintaheri_telegram` ادمین کنید تا `channel_post` را دریافت کند.
- در Vercel، `TELEGRAM_BOT_TOKEN`، `TELEGRAM_ALLOWED_CHANNELS` و یک `TELEGRAM_WEBHOOK_SECRET` تصادفی تنظیم کنید؛ secret را در چت یا Git قرار ندهید.
- وبهوک را روی `https://fadak-site-murex.vercel.app/api/telegram/webhook` ثبت کنید و `secret_token` را برابر `TELEGRAM_WEBHOOK_SECRET` و `allowed_updates` را شامل `channel_post` و `message` قرار دهید.
- migrationهای `supabase/events-daily-status.sql` و `supabase/telegram-event-date-rpc.sql` زمان‌بندی روزانهٔ ۰۰:۰۵ تهران و RPC محدود برای به‌روزرسانی امن وضعیت را فراهم می‌کنند.

## ساختار
- `src/app` — صفحات (خانه، مراسم، آرشیو، صوت، ریلز، ...)
- `src/components` — هدر، فوتر، کارت‌ها
- `src/data` — داده نمونه (بعداً از Supabase می‌آید)
- `supabase/schema.sql` — اسکیمای دیتابیس
- `docs/setup-guide.md` — راهنمای ساخت اکانت‌ها
