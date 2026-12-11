# اعتماد قاعدة بيانات كازية القديمة بعد استخدام prisma db push

هذا الدليل مخصص لقاعدة بيانات تطوير موجودة مسبقاً، تم إنشاؤها أو تحديثها سابقاً باستخدام `prisma db push`. لا تستخدمه على قاعدة إنتاج قبل نسخة احتياطية ومراجعة مسؤول قاعدة البيانات.

## تحذير مهم

لا تشغّل `prisma migrate deploy` مباشرة على قاعدة قديمة تحتوي الجداول نفسها؛ قد تحاول الترحيلات إنشاء جداول أو أعمدة موجودة مسبقاً. لا تحذف مجلد Docker volume ولا تنفذ `docker compose down -v` لأن ذلك يحذف بيانات PostgreSQL.

## 1. خذ نسخة احتياطية

من جذر المشروع، وبعد التأكد أن قاعدة البيانات تعمل:

```bash
docker compose exec -T db pg_dump -U kazia -d kazia -Fc > kazia-before-migration.dump
```

احتفظ بالملف خارج المستودع ولا ترفعه إلى GitHub.

## 2. افحص حالة الترحيلات

داخل مجلد `server`:

```bash
npx prisma migrate status
```

إذا كانت الترحيلات مسجلة ومطبقة بالفعل، لا تنفذ أوامر اعتماد يدوية. إذا لم يكن جدول `_prisma_migrations` موجوداً، تابع فقط بعد التأكد من أن هذه قاعدة قديمة منشأة بواسطة `db push`.

## 3. قارن مخطط قاعدة البيانات مع Prisma

داخل مجلد `server` ومع ضبط `DATABASE_URL` على قاعدة البيانات القديمة:

```bash
npx prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel prisma/schema.prisma --script
```

يجب أن تكون النتيجة فارغة عملياً (لا توجد أوامر CREATE/ALTER/DROP). إذا ظهرت تغييرات، توقف ولا تعتمد الترحيلات؛ اطلب مراجعة الفرق أولاً حتى لا تضيع بيانات أو تُسقط أعمدة.

## 4. اعتماد سلسلة الترحيلات الموجودة فقط إذا كان المخطط مطابقاً

السلسلة الحالية في المستودع هي:

```text
20261206120000_init
20261206130000_add_service_price
20261206150000_add_wallet_ledger
20261206170000_agent_commissions_reports
```

بعد النسخة الاحتياطية والمقارنة الناجحة، ومن مجلد `server`:

```bash
npx prisma migrate resolve --applied 20261206120000_init
npx prisma migrate resolve --applied 20261206130000_add_service_price
npx prisma migrate resolve --applied 20261206150000_add_wallet_ledger
npx prisma migrate resolve --applied 20261206170000_agent_commissions_reports
npx prisma migrate status
```

هذه الأوامر تسجل أن بنية قاعدة البيانات الموجودة تطابق الترحيلات؛ لا تنفذ SQL ولا تعدل أرصدة أو طلبات.

## 5. التشغيل بعد الاعتماد

بعد أن يعرض `migrate status` أن جميع الترحيلات مطبقة:

```bash
npx prisma generate
npm run db:seed
npm run dev
```

لا تعِد تشغيل `prisma db push` على قاعدة الإنتاج. أي تغيير مستقبلي في `schema.prisma` يجب أن يمر عبر ترحيل جديد ومراجعة واختبارات CI.

## إذا فشلت المقارنة أو الاعتماد

توقف فوراً، احتفظ بنسخة `kazia-before-migration.dump` وسجلات الأوامر، ولا تحذف قاعدة البيانات أو مجلد Docker volume. يجب إعداد ترحيل مخصص بناءً على الفرق الفعلي.
