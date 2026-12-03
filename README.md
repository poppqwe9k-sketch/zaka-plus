# ذكاء بلس | Plus AI

واجهة دردشة عربية RTL مبنية بـ React وVite. ينشرها Cloudflare Worker مع أصول Vite من `dist/` ومسارات خادمية آمنة لـ Gemini على `/api/*`.

## تدوير المفاتيح والمعالجة الخلفية

تقرأ مسارات الخادم (`/api/chat` و`/api/agent` وغيرها) المفاتيح بالترتيب: `GEMINI_API_KEY` ثم `CUSTOM_GEMINI_KEY_1` إلى `CUSTOM_GEMINI_KEY_10`، مع تجاهل أي مفتاح غير معرّف أو فارغ وتذكّر آخر مفتاح نجح. عند استنفاد الحصة (`429` / `RESOURCE_EXHAUSTED`) أو وجود مفتاح غير صالح يتم التبديل تلقائياً إلى المفتاح التالي ثم الانتقال لنموذج `gemini-3.5-flash-lite` عند الحاجة.

## إعداد Cloudflare

- خزّن `GEMINI_API_KEY` والمفاتيح الاحتياطية `CUSTOM_GEMINI_KEY_1`..`CUSTOM_GEMINI_KEY_10` كـ Worker Secrets.
- يمكنك ضبط `GEMINI_MODE` أو `GEMINI_MODEL` كمتغيرات تشغيل اختيارية (الافتراضي: `gemini-4-hydrogen` لوضع بلس بلاس و`gemini-3.5-flash-lite` لوضع بلس).
- لا تستخدم متغيرات `VITE_*` لمفاتيح Gemini لأنها تنكشف في المتصفح.

## البناء والنشر

```bash
npm install
npm run build
npx wrangler deploy
```

ينشئ Vite الأصول في `dist/` ويقدمها Worker، بينما يعالج Worker طلبات `/api/*` من جانب الخادم.
