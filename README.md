# نظام إدارة المدرسة الذكي

تطبيق ويب لإدارة الموظفين والمعلمين، الجدول الدراسي، حصص الانتظار، المناوبة،
ومتابعة الحضور والتأخير وعدم الانصراف وخطابات لفت النظر والحسم.

- الموقع: https://ibra11.vercel.app
- البناء: React + Vite + Tailwind، والبيانات في Firebase (Firestore + Authentication).
- النشر: Vercel تلقائياً عند الدمج في الفرع `main`.

## التشغيل محلياً

```bash
npm install
npm run dev
```

إعدادات Firebase تُقرأ من متغيرات `VITE_FIREBASE_*` (انظر `.env.example`)،
وإن لم تُحدَّد يُستخدم الملف `firebase-applet-config.json`.

## أين تُحفظ البيانات

كل حساب يعمل على بيانات "صاحب البيانات" تحت `users/{ownerId}/school_data/`:

- وثيقة لكل نوع بيانات (`employees`، `settings`، `issuedNotices`، …) في الحقل `data`.
- سجل الحضور والتأخير مقسَّم إلى وثائق `attendance_YYYY-MM_N` (ربع شهر لكل وثيقة)
  لتجنب حد 1 ميغابايت للوثيقة. الوثيقة القديمة `attendanceRecords` محفوظة كنسخة احتياطية.

## قواعد الأمان

ملف `firestore.rules` هو المرجع. لا يُنشر تلقائياً مع Vercel:
يجب نسخه ونشره يدوياً من Firebase Console ← Firestore ← Rules.
