# كازية | Kazia

منصة مستقلة للخدمات الرقمية والشحن، تتكون من موقع زبائن، لوحة إدارة، خادم API، وتطبيق Android. كازية تدير خدماتها وأسعارها وطلباتها ومحافظها بشكل مستقل.

## مكونات المستودع
- `app/`: تطبيق Android الحالي (Kotlin + Jetpack Compose).
- `web/`: واجهة المتجر ولوحة الإدارة (React + Vite).
- `server/`: خادم API (Fastify + TypeScript + Prisma).
- `docker-compose.yml`: قاعدة بيانات PostgreSQL للتطوير المحلي.

## تشغيل قاعدة البيانات والخادم محلياً
1. ثبّت Node.js 22 وDocker.
2. من جذر المشروع شغّل:
   ```bash
   docker compose up -d db
   ```
3. جهّز الخادم:
   ```bash
   cd server
   cp .env.example .env
   npm install
   npx prisma generate
   npx prisma db push
   npm run db:seed
   npm run dev
   ```
4. في طرفية ثانية شغّل الموقع:
   ```bash
   cd web
   npm install
   cp .env.example .env
   npm run dev
   ```

- الموقع: `http://localhost:5173`
- فحص الخادم: `http://localhost:8080/health`

## استقلال الشحن
كازية لا تعتمد على منصات إعادة بيع خارجية. الخطة هي ربط الخادم مباشرة بقنوات MTN وسيرياتيل الرسمية أو الموزعين المعتمدين، مع إبقاء بيانات الربط داخل الخادم فقط. عقد الربط الداخلي يدعم إضافة مزوّد مستقل لكل شبكة.

الشحن الحقيقي لا يُفعّل قبل الحصول على صلاحية وواجهة ربط مباشرة موثوقة واختبارها. لا تُنشأ عمليات نجاح وهمية، ولا يُخصم رصيد العميل قبل تأكيد تنفيذ العملية وفق سياسة مالية واضحة.

## مراحل التطوير
1. تأسيس الخادم وقاعدة البيانات وواجهات الموقع.
2. استكمال المصادقة ولوحة الإدارة وإدارة الخدمات والمحافظ والوكلاء.
3. بناء تكاملات مباشرة ومصرّح بها مع MTN وسيرياتيل.
4. ربط Android بواجهات Kazia API وإزالة USSD بعد نجاح التكامل.
5. إضافة الاختبارات وسجل التدقيق والنسخ الاحتياطي ومراقبة العمليات قبل الإطلاق.

## GitHub Codespaces

The Vite development server listens on `0.0.0.0:5173`. In Codespaces, open port 5173 from the Ports panel. The Vite config proxies `/api/*` and `/health` to the API at `127.0.0.1:8080`, so the browser can use the same Codespaces origin without hard-coding `localhost` in client requests.

Run the API in a second terminal:

```bash
cd /workspaces/kazia/server
cp .env.example .env
# Set DATABASE_URL to your reachable PostgreSQL instance.
# Set a unique JWT_SECRET and a strong ADMIN_PASSWORD before starting.
npm install
npx prisma generate
npx prisma db push
npm run db:seed
npm run dev
```

Run the web app in the first terminal:

```bash
cd /workspaces/kazia/web
npm install
npm run dev
```

The repository workflow `.github/workflows/web-api.yml` checks the web production build and API TypeScript build on relevant pushes and pull requests.

**Production readiness:** live MTN/Syriatel fulfillment is intentionally disabled until an authorized provider integration and credentials are supplied and verified. Do not use development credentials or demo wallet balances with real customers. Configure HTTPS, production secrets, managed PostgreSQL backups, monitoring, and operational reconciliation before launch.
