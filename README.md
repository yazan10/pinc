# iPanic Lab — مختبر تشخيص وتحليل أعطال أجهزة iPhone

**iPanic Lab** منصة تقنية متخصصة لمساعدة فنيّي صيانة أجهزة Apple على قراءة وتحليل سجلات أعطال iPhone وفهم مؤشرات الأعطال البرمجية والهاردوير بصورة أوضح. تدعم المنصة ملفات السجلات مثل `.ips` و`panic-full` و`ResetCounter`، كما توفر أدوات مرجعية للأخطاء الشائعة والحساسات ومسارات الفحص، مع تقارير تشخيصية وإرشادات فنية.

## ماذا يقدم iPanic Lab؟

- **تحليل سجلات الأعطال:** رفع ملفات `.ips` أو إدخال نصوص Panic Log وتحليل محتواها.
- **فهم أسباب إعادة التشغيل:** إبراز مؤشرات Kernel Panic والحساسات أو الخدمات التي قد ترتبط بالعطل.
- **مرجع للأخطاء الشائعة:** معلومات مساعدة حول أكواد Restore وأعطال iPhone المتكررة.
- **خريطة الحساسات ومسارات الفحص:** مرجع فني يساعد على توجيه عملية الفحص على مستوى اللوحة.
- **تقارير وسجل فحوصات:** تنظيم نتائج التحليل وإمكانية تصدير التقارير.
- **الدعم الفني:** قناة للتواصل وإرسال استفسارات مرتبطة بالتشخيص.

> **ملاحظة فنية:** نتائج التحليل مؤشرات مساعدة وليست حكماً نهائياً على سلامة القطعة أو تحديداً مؤكداً لموضع العطل. يجب التحقق من النتائج بالقياسات والمخططات والمراجع الفنية المناسبة قبل إجراء أي إصلاح.

## رابط المشروع على GitHub

يمكن زيارة مستودع iPanic Lab عبر الرابط التالي:

**[https://github.com/yazsalaq/ipaniclab.git](https://github.com/yazsalaq/ipaniclab.git)**

## المطور والتواصل (Developer & Support)

- **Instagram:** [@yaz.salaqq](https://instagram.com/yaz.salaqq)
- **GitHub:** [yazsalaq](https://github.com/yazsalaq)
- **مستودع المشروع:** [yazsalaq/ipaniclab](https://github.com/yazsalaq/ipaniclab)

---

## النشر على GitHub و Vercel (Deployment Guide)

### 1. الرفع على GitHub
```bash
git init
git add .
git commit -m "Initial release of iPanic Lab"
git branch -M main
git remote add origin https://github.com/<your-username>/ipanic-lab.git
git push -u origin main
```

### 2. الربط مع Vercel
1. افتح لوحة تحكم **Vercel** واضغط **Add New Project**.
2. اختر مستودع **GitHub** الخاص بالمشروع.
3. سيقرأ Vercel ملف `vercel.json` تلقائياً (أمر البناء `npm run build` ومجلد المخرجات `dist` مع تفعيل دوال `/api/*`).
4. (اختياري) أضف متغيرات البيئة في إعدادات Vercel:
   - `OPENCODE_API_KEY`
   - `GEMINI_API_KEY`
5. اضغط **Deploy**.

---

## نظام الـ API الداخلي (Internal API Endpoints)

- `POST /api/v1/analyze`: تحليل سجل `.ips` أو `panicString` مع التبديل التلقائي بين النماذج.
- `GET /api/v1/status`: فحص حالة الخادم والـ API الداخلي.
- `POST /api/v1/support`: إرسال تذكرة دعم فني.
