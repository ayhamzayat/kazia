import "dotenv/config";
import Fastify, { FastifyRequest } from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import jwt from "@fastify/jwt";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { PrismaClient, Prisma, UserRole, OrderStatus } from "@prisma/client";

const nodeEnv = process.env.NODE_ENV ?? "development";
const jwtSecret = process.env.JWT_SECRET ?? "";
if (nodeEnv === "production" && (jwtSecret.length < 32 || /replace-with|change-this|development-only/i.test(jwtSecret))) {
  throw new Error("JWT_SECRET must be set to a random value of at least 32 characters in production.");
}
if (nodeEnv !== "production" && !jwtSecret) {
  console.warn("Using the development-only JWT secret. Set JWT_SECRET before deployment.");
}

const prisma = new PrismaClient();
const app = Fastify({ logger: true, trustProxy: true });

await app.register(helmet);
await app.register(cors, {
  origin: (process.env.CORS_ORIGIN ?? "http://localhost:5173").split(","),
  credentials: true,
});
await app.register(rateLimit, { max: 100, timeWindow: "1 minute" });
await app.register(jwt, {
  secret: jwtSecret || "development-only-change-this-secret-before-deploying",
});

type AuthUser = { sub: string; role: UserRole; phone: string };
declare module "fastify" {
  interface FastifyRequest { authUser?: AuthUser }
}

async function authenticate(request: FastifyRequest) {
  try {
    request.authUser = await request.jwtVerify<AuthUser>();
  } catch {
    throw new Error("UNAUTHORIZED");
  }
}

async function requireAdmin(request: FastifyRequest) {
  await authenticate(request);
  if (request.authUser?.role !== UserRole.ADMIN) {
    throw new Error("FORBIDDEN");
  }
}

app.get("/health", async (_request, reply) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return {
      status: "ok",
      database: "connected",
      service: "kazia-api",
      architecture: "independent",
      liveTopupsEnabled: false,
    };
  } catch (error) {
    app.log.error({ err: error }, "Database health check failed");
    return reply.code(503).send({
      status: "degraded",
      database: "unavailable",
      service: "kazia-api",
      architecture: "independent",
      liveTopupsEnabled: false,
    });
  }
});

function normalizeSyrianPhone(phone: string) {
  return "+963" + phone.slice(1);
}

function twilioVerifyConfigured() {
  return Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_VERIFY_SERVICE_SID);
}

async function twilioVerifyRequest(path: string, values: Record<string, string>) {
  const accountSid = process.env.TWILIO_ACCOUNT_SID!;
  const authToken = process.env.TWILIO_AUTH_TOKEN!;
  const serviceSid = process.env.TWILIO_VERIFY_SERVICE_SID!;
  const credentials = Buffer.from(accountSid + ":" + authToken).toString("base64");
  const response = await fetch("https://verify.twilio.com/v2/Services/" + encodeURIComponent(serviceSid) + path, {
    method: "POST",
    headers: {
      Authorization: "Basic " + credentials,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(values),
    signal: AbortSignal.timeout(12000),
  });
  const result = await response.json().catch(() => ({})) as { status?: string; message?: string; code?: number };
  if (!response.ok) {
    app.log.warn({ status: response.status, providerCode: result.code }, "SMS verification provider rejected request");
    throw new Error("OTP_PROVIDER_REQUEST_FAILED");
  }
  return result;
}

app.post("/api/v1/auth/otp/request", { config: { rateLimit: { max: 3, timeWindow: "10 minutes" } } }, async (request, reply) => {
  const parsed = z.object({
    phone: z.string().regex(/^09\d{8}$/),
    channel: z.enum(["auto", "whatsapp", "sms"]).default("auto"),
  }).safeParse(request.body);
  if (!parsed.success) return reply.code(400).send({ error: "رقم الهاتف أو قناة الإرسال غير صحيحة" });
  if (!twilioVerifyConfigured()) {
    return reply.code(503).send({
      error: "OTP_PROVIDER_NOT_CONFIGURED",
      message: "إرسال رموز التحقق غير مفعّل بعد. لم يتم إرسال أي رسالة؛ يلزم إعداد مزوّد معتمد.",
      availableChannels: ["whatsapp", "sms"],
    });
  }
  const to = normalizeSyrianPhone(parsed.data.phone);
  try {
    let usedChannel: "whatsapp" | "sms" = parsed.data.channel === "sms" ? "sms" : "whatsapp";
    try {
      await twilioVerifyRequest("/Verifications", { To: to, Channel: usedChannel });
    } catch (error) {
      if (parsed.data.channel !== "auto" || usedChannel !== "whatsapp") throw error;
      usedChannel = "sms";
      await twilioVerifyRequest("/Verifications", { To: to, Channel: "sms" });
    }
    return reply.code(202).send({
      success: true,
      channel: usedChannel,
      message: usedChannel === "whatsapp" ? "تم طلب رمز التحقق عبر واتساب." : "تم طلب رمز التحقق عبر SMS.",
    });
  } catch {
    return reply.code(502).send({ error: "OTP_DELIVERY_FAILED", message: "تعذر إرسال رمز التحقق عبر القنوات المتاحة. حاول لاحقاً." });
  }
});

app.post("/api/v1/auth/otp/verify", { config: { rateLimit: { max: 5, timeWindow: "10 minutes" } } }, async (request, reply) => {
  const parsed = z.object({ phone: z.string().regex(/^09\d{8}$/), code: z.string().regex(/^\d{4,10}$/) }).safeParse(request.body);
  if (!parsed.success) return reply.code(400).send({ error: "رقم الهاتف أو رمز التحقق غير صحيح" });
  if (!twilioVerifyConfigured()) return reply.code(503).send({ error: "OTP_PROVIDER_NOT_CONFIGURED" });
  try {
    const result = await twilioVerifyRequest("/VerificationCheck", {
      To: normalizeSyrianPhone(parsed.data.phone),
      Code: parsed.data.code,
    });
    if (result.status !== "approved") return reply.code(400).send({ error: "رمز التحقق غير صحيح أو منتهي الصلاحية" });
    const verificationToken = app.jwt.sign(
      { purpose: "phone_verification", phone: parsed.data.phone },
      { expiresIn: "10m" },
    );
    return { verified: true, verificationToken };
  } catch {
    return reply.code(502).send({ error: "OTP_VERIFICATION_UNAVAILABLE", message: "تعذر التحقق من الرمز حالياً." });
  }
});

app.post("/api/v1/auth/register", { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } }, async (request, reply) => {
  const schema = z.object({
    name: z.string().min(2).max(80),
    phone: z.string().regex(/^09\d{8}$/),
    password: z.string().min(8).max(100),
    verificationToken: z.string().min(20).max(2000).optional(),
  });
  const parsed = schema.safeParse(request.body);
  if (!parsed.success) return reply.code(400).send({ error: "بيانات التسجيل غير صحيحة", details: parsed.error.flatten() });

  // Registration remains available when no OTP provider is configured.
  // Accounts created without a valid verification token stay explicitly unverified.
  let phoneVerified = false;
  if (parsed.data.verificationToken) {
    if (!twilioVerifyConfigured()) {
      return reply.code(503).send({ error: "OTP_PROVIDER_NOT_CONFIGURED", message: "خدمة التحقق غير مهيأة؛ أنشئ الحساب كرقم غير موثق أو أعد المحاولة لاحقاً." });
    }
    try {
      const verification = app.jwt.verify<{ purpose: string; phone: string }>(parsed.data.verificationToken);
      if (verification.purpose !== "phone_verification" || verification.phone !== parsed.data.phone) {
        return reply.code(403).send({ error: "PHONE_VERIFICATION_REQUIRED", message: "رمز التحقق لا يطابق رقم الهاتف." });
      }
      phoneVerified = true;
    } catch {
      return reply.code(403).send({ error: "PHONE_VERIFICATION_EXPIRED", message: "انتهت صلاحية التحقق. أعد تأكيد رقم الهاتف." });
    }
  }

  const existing = await prisma.user.findUnique({ where: { phone: parsed.data.phone } });
  if (existing) return reply.code(409).send({ error: "رقم الهاتف مسجل مسبقاً" });

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  let user;
  try {
    user = await prisma.user.create({
      data: {
        name: parsed.data.name,
        phone: parsed.data.phone,
        passwordHash,
        phoneVerifiedAt: phoneVerified ? new Date() : null,
        wallet: { create: { currency: "SYP" } },
      },
      select: { id: true, name: true, phone: true, role: true, phoneVerifiedAt: true },
    });
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") {
      return reply.code(409).send({ error: "رقم الهاتف مسجل مسبقاً" });
    }
    throw error;
  }
  const token = app.jwt.sign({ sub: user.id, role: user.role, phone: user.phone }, { expiresIn: "12h" });
  const { phoneVerifiedAt, ...profile } = user;
  return reply.code(201).send({ user: { ...profile, phoneVerified: Boolean(phoneVerifiedAt) }, token });
});

app.post("/api/v1/auth/login", { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (request, reply) => {
  const schema = z.object({ phone: z.string().regex(/^09\d{8}$/), password: z.string().min(1) });
  const parsed = schema.safeParse(request.body);
  if (!parsed.success) return reply.code(400).send({ error: "رقم الهاتف أو كلمة المرور غير صحيحة" });

  const user = await prisma.user.findUnique({ where: { phone: parsed.data.phone } });
  if (!user || !user.isActive || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
    return reply.code(401).send({ error: "رقم الهاتف أو كلمة المرور غير صحيحة" });
  }
  const token = app.jwt.sign({ sub: user.id, role: user.role, phone: user.phone }, { expiresIn: "12h" });
  return { user: { id: user.id, name: user.name, phone: user.phone, role: user.role }, token };
});

app.get("/api/v1/me", { preHandler: authenticate }, async (request, reply) => {
  const user = await prisma.user.findUnique({
    where: { id: request.authUser!.sub },
    select: { id: true, name: true, phone: true, role: true, phoneVerifiedAt: true, wallet: { select: { balance: true, currency: true } } },
  });
  if (!user) return reply.code(404).send({ error: "المستخدم غير موجود" });
  const { phoneVerifiedAt, ...profile } = user;
  return { ...profile, phoneVerified: Boolean(phoneVerifiedAt) };
});

app.patch("/api/v1/me", { preHandler: authenticate }, async (request, reply) => {
  const parsed = z.object({ name: z.string().trim().min(2).max(80) }).strict().safeParse(request.body);
  if (!parsed.success) return reply.code(400).send({ error: "الاسم يجب أن يكون بين حرفين و80 حرفاً." });
  const user = await prisma.user.update({
    where: { id: request.authUser!.sub },
    data: { name: parsed.data.name },
    select: { id: true, name: true, phone: true, role: true, phoneVerifiedAt: true, wallet: { select: { balance: true, currency: true } } },
  });
  const { phoneVerifiedAt, ...profile } = user;
  return { ...profile, phoneVerified: Boolean(phoneVerifiedAt) };
});

app.post("/api/v1/me/password", { preHandler: authenticate, config: { rateLimit: { max: 5, timeWindow: "10 minutes" } } }, async (request, reply) => {
  const parsed = z.object({
    currentPassword: z.string().min(1).max(100),
    newPassword: z.string().min(8).max(100),
  }).strict().safeParse(request.body);
  if (!parsed.success) return reply.code(400).send({ error: "كلمة المرور الجديدة يجب ألا تقل عن 8 أحرف." });
  const user = await prisma.user.findUnique({ where: { id: request.authUser!.sub } });
  if (!user || !(await bcrypt.compare(parsed.data.currentPassword, user.passwordHash))) {
    return reply.code(400).send({ error: "كلمة المرور الحالية غير صحيحة." });
  }
  const passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
  return { success: true, message: "تم تغيير كلمة المرور بنجاح." };
});

app.get("/api/v1/services", async () => {
  return prisma.service.findMany({
    where: { isActive: true },
    orderBy: [{ category: "asc" }, { name: "asc" }],
    select: { id: true, code: true, name: true, description: true, category: true, provider: true, requiresPhone: true, denominations: true, price: true },
  });
});

app.post("/api/v1/orders", { preHandler: authenticate }, async (request, reply) => {
  const schema = z.object({
    serviceId: z.string().min(1),
    recipient: z.string().min(3).max(32),
    amount: z.number().positive().max(100000000),
    idempotencyKey: z.string().min(12).max(100),
  });
  const parsed = schema.safeParse(request.body);
  if (!parsed.success) return reply.code(400).send({ error: "بيانات الطلب غير صحيحة", details: parsed.error.flatten() });

  const service = await prisma.service.findUnique({ where: { id: parsed.data.serviceId } });
  if (!service || !service.isActive) return reply.code(404).send({ error: "الخدمة غير متاحة" });

  return reply.code(503).send({
    error: "DIRECT_PROVIDER_NOT_CONFIGURED",
    message: "الشحن المباشر لهذه الشبكة غير مفعّل بعد. لن يتم خصم رصيد أو تسجيل نجاح قبل تجهيز قناة تنفيذ معتمدة.",
  });
});


// Immutable internal wallet ledger. These endpoints move Kazia wallet balances only;
// they do not call MTN, SYRIATEL, or any external top-up provider.
app.get("/api/v1/wallet/transactions", { preHandler: authenticate }, async (request) => {
  const wallet = await prisma.wallet.findUnique({ where: { userId: request.authUser!.sub } });
  if (!wallet) return [];
  return prisma.ledgerEntry.findMany({
    where: { walletId: wallet.id },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
});

// Wallet-to-wallet transfers are intentionally not supported.

app.post("/api/v1/admin/wallets/:userId/adjust", { preHandler: requireAdmin }, async (request, reply) => {
  const params = z.object({ userId: z.string().min(1) }).safeParse(request.params);
  const schema = z.object({
    direction: z.enum(["CREDIT", "DEBIT"]),
    amount: z.number().finite().positive().max(100000000000),
    idempotencyKey: z.string().min(12).max(100),
    description: z.string().trim().min(3).max(250),
  }).strict();
  const parsed = schema.safeParse(request.body);
  if (!params.success || !parsed.success) return reply.code(400).send({ error: "بيانات حركة المحفظة غير صحيحة" });
  const targetUser = await prisma.user.findUnique({ where: { id: params.data.userId }, select: { phoneVerifiedAt: true } });
  if (!targetUser) return reply.code(404).send({ error: "المستخدم غير موجود" });
  if (!targetUser.phoneVerifiedAt) return reply.code(403).send({ error: "PHONE_NOT_VERIFIED", message: "لا يمكن إجراء تسوية مالية لحساب قبل توثيق رقم الهاتف." });
  const wallet = await prisma.wallet.findUnique({ where: { userId: params.data.userId } });
  if (!wallet) return reply.code(404).send({ error: "محفظة المستخدم غير موجودة" });
  const amount = new Prisma.Decimal(parsed.data.amount);
  try {
    const entry = await prisma.$transaction(async (tx) => {
      const changed = await tx.wallet.updateMany({
        where: { id: wallet.id, ...(parsed.data.direction === "DEBIT" ? { balance: { gte: amount } } : {}) },
        data: { balance: parsed.data.direction === "CREDIT" ? { increment: amount } : { decrement: amount } },
      });
      if (changed.count !== 1) throw new Error("INSUFFICIENT_FUNDS");
      const updated = await tx.wallet.findUniqueOrThrow({ where: { id: wallet.id }, select: { balance: true } });
      return tx.ledgerEntry.create({
        data: {
          walletId: wallet.id,
          direction: parsed.data.direction,
          type: "ADMIN_ADJUSTMENT",
          amount,
          balanceAfter: updated.balance,
          idempotencyKey: parsed.data.idempotencyKey,
          groupId: parsed.data.idempotencyKey,
          createdBy: request.authUser!.sub,
          description: parsed.data.description,
        },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return reply.code(201).send(entry);
  } catch (error) {
    if (error instanceof Error && error.message === "INSUFFICIENT_FUNDS") return reply.code(409).send({ error: "الرصيد غير كافٍ للسحب" });
    if ((error as { code?: string }).code === "P2002") return reply.code(409).send({ error: "مفتاح العملية مستخدم مسبقاً؛ لم يتم تكرار الحركة" });
    if ((error as { code?: string }).code === "P2034") return reply.code(409).send({ error: "تعارض مؤقت؛ أعد المحاولة بنفس مفتاح العملية" });
    throw error;
  }
});

app.get("/api/v1/admin/ledger", { preHandler: requireAdmin }, async (request) => {
  const query = z.object({
    userId: z.string().optional(),
    direction: z.enum(["CREDIT", "DEBIT"]).optional(),
    type: z.enum(["ADMIN_ADJUSTMENT", "TRANSFER", "COMMISSION"]).optional(),
    limit: z.coerce.number().int().min(1).max(200).default(100),
  }).parse(request.query);
  return prisma.ledgerEntry.findMany({
    where: {
      ...(query.userId ? { wallet: { userId: query.userId } } : {}),
      ...(query.direction ? { direction: query.direction } : {}),
      ...(query.type ? { type: query.type } : {}),
    },
    include: { wallet: { select: { user: { select: { id: true, name: true, phone: true } }, currency: true } } },
    orderBy: { createdAt: "desc" },
    take: query.limit,
  });
});

app.get("/api/v1/admin/ledger/summary", { preHandler: requireAdmin }, async () => {
  const [credits, debits, wallets] = await Promise.all([
    prisma.ledgerEntry.aggregate({ where: { direction: "CREDIT" }, _sum: { amount: true }, _count: { _all: true } }),
    prisma.ledgerEntry.aggregate({ where: { direction: "DEBIT" }, _sum: { amount: true }, _count: { _all: true } }),
    prisma.wallet.aggregate({ _sum: { balance: true }, _count: { _all: true } }),
  ]);
  return {
    credits: { amount: credits._sum.amount?.toString() ?? "0", count: credits._count._all },
    debits: { amount: debits._sum.amount?.toString() ?? "0", count: debits._count._all },
    wallets: { balance: wallets._sum.balance?.toString() ?? "0", count: wallets._count._all },
    currency: "SYP",
  };
});

app.get("/api/v1/wallet", { preHandler: authenticate }, async (request, reply) => {
  const wallet = await prisma.wallet.findUnique({
    where: { userId: request.authUser!.sub },
    select: { balance: true, currency: true, updatedAt: true },
  });
  if (!wallet) return reply.code(404).send({ error: "المحفظة غير موجودة" });
  return wallet;
});

app.get("/api/v1/orders", { preHandler: authenticate }, async (request) => {
  return prisma.order.findMany({
    where: { userId: request.authUser!.sub },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { service: { select: { name: true, provider: true } } },
  });
});

// Customer order details are scoped to the authenticated owner. Returning 404
// for another user's order avoids exposing whether that order ID exists.
app.get("/api/v1/orders/:id", { preHandler: authenticate }, async (request, reply) => {
  const params = z.object({ id: z.string().min(1).max(100) }).safeParse(request.params);
  if (!params.success) return reply.code(404).send({ error: "الطلب غير موجود" });
  const order = await prisma.order.findFirst({
    where: { id: params.data.id, userId: request.authUser!.sub },
    include: {
      service: { select: { name: true, provider: true, category: true } },
    },
  });
  if (!order) return reply.code(404).send({ error: "الطلب غير موجود" });
  return order;
});

app.get("/api/v1/admin/overview", { preHandler: requireAdmin }, async () => {
  const [users, services, orders, successfulOrders] = await Promise.all([
    prisma.user.count(),
    prisma.service.count(),
    prisma.order.count(),
    prisma.order.count({ where: { status: "SUCCESS" } }),
  ]);
  return { users, services, orders, successfulOrders };
});

// Explicit production gates. This endpoint reports configuration state only;
// it never exposes secrets or claims that a carrier adapter is live.
app.get("/api/v1/admin/system/readiness", { preHandler: requireAdmin }, async () => ({
  environment: nodeEnv,
  database: "connected",
  customerPhoneVerification: twilioVerifyConfigured() ? "twilio_verify_configured" : "not_configured",
  carriers: {
    MTN: { adapter: "not_implemented", authorizedCredentials: "not_configured", liveTopups: false },
    SYRIATEL: { adapter: "not_implemented", authorizedCredentials: "not_configured", liveTopups: false },
  },
  providerCallbacks: nodeEnv === "production" ? "disabled_until_signed_provider_adapter" : "development_only_shared_secret",
  productionMigrations: "prisma_migrate_deploy",
  liveTopupsEnabled: false,
  blockers: [
    "Obtain written legal classification and any required Central Bank license/approval.",
    "Execute operator or authorized-distributor agreements and obtain official API specifications.",
    "Implement and test each carrier adapter, signed callbacks, status queries and reconciliation.",
    ...(twilioVerifyConfigured() ? [] : ["Configure and test Twilio Verify SMS credentials for phone ownership verification (OTP)."]),
    "Complete production hosting, security, backup and financial reconciliation reviews.",
  ],
}));

// Admin service catalogue management
app.get("/api/v1/admin/services", { preHandler: requireAdmin }, async () => {
  return prisma.service.findMany({ orderBy: [{ provider: "asc" }, { name: "asc" }] });
});

app.post("/api/v1/admin/services", { preHandler: requireAdmin }, async (request, reply) => {
  const schema = z.object({
    code: z.string().trim().min(2).max(40).regex(/^[A-Z0-9_]+$/),
    name: z.string().trim().min(2).max(100),
    description: z.string().max(500).optional().nullable(),
    category: z.string().trim().min(2).max(60),
    provider: z.enum(["MTN", "SYRIATEL"]),
    isActive: z.boolean().default(false),
    requiresPhone: z.boolean().default(true),
    price: z.number().nonnegative().max(100000000).default(0),
    costPrice: z.number().nonnegative().max(100000000).default(0),
    denominations: z.array(z.number().positive()).max(100).optional(),
  });
  const parsed = schema.safeParse(request.body);
  if (!parsed.success) return reply.code(400).send({ error: "بيانات الخدمة غير صحيحة", details: parsed.error.flatten() });
  const data = parsed.data;
  try {
    const service = await prisma.service.create({ data: {
      ...data,
      denominations: data.denominations,
    } });
    return reply.code(201).send(service);
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") return reply.code(409).send({ error: "رمز الخدمة مستخدم مسبقاً" });
    throw error;
  }
});

app.patch("/api/v1/admin/services/:id", { preHandler: requireAdmin }, async (request, reply) => {
  const params = z.object({ id: z.string().min(1) }).safeParse(request.params);
  const schema = z.object({
    name: z.string().trim().min(2).max(100).optional(),
    description: z.string().max(500).nullable().optional(),
    category: z.string().trim().min(2).max(60).optional(),
    provider: z.enum(["MTN", "SYRIATEL"]).optional(),
    isActive: z.boolean().optional(),
    requiresPhone: z.boolean().optional(),
    price: z.number().nonnegative().max(100000000).optional(),
    costPrice: z.number().nonnegative().max(100000000).optional(),
    denominations: z.array(z.number().positive()).max(100).nullable().optional(),
  });
  const parsed = schema.safeParse(request.body);
  if (!params.success || !parsed.success || Object.keys(parsed.data).length === 0) {
    return reply.code(400).send({ error: "بيانات التعديل غير صحيحة" });
  }
  try {
    const { denominations, ...serviceData } = parsed.data;
    return await prisma.service.update({
      where: { id: params.data.id },
      data: { ...serviceData, ...(denominations === null ? { denominations: Prisma.DbNull } : denominations !== undefined ? { denominations } : {}) },
    });
  } catch (error) {
    if ((error as { code?: string }).code === "P2025") return reply.code(404).send({ error: "الخدمة غير موجودة" });
    throw error;
  }
});

app.delete("/api/v1/admin/services/:id", { preHandler: requireAdmin }, async (request, reply) => {
  const params = z.object({ id: z.string().min(1) }).safeParse(request.params);
  if (!params.success) return reply.code(400).send({ error: "معرّف الخدمة غير صحيح" });
  try {
    await prisma.service.update({ where: { id: params.data.id }, data: { isActive: false } });
    return { success: true, message: "تم إيقاف الخدمة. احتفظنا بسجل الطلبات المرتبطة بها." };
  } catch (error) {
    if ((error as { code?: string }).code === "P2025") return reply.code(404).send({ error: "الخدمة غير موجودة" });
    throw error;
  }
});

// Admin customer and agent management
app.get("/api/v1/admin/users", { preHandler: requireAdmin }, async (request) => {
  const query = z.object({ q: z.string().max(80).optional(), role: z.nativeEnum(UserRole).optional() }).parse(request.query);
  const users = await prisma.user.findMany({
    where: {
      ...(query.role ? { role: query.role } : {}),
      ...(query.q ? { OR: [{ name: { contains: query.q } }, { phone: { contains: query.q } }] } : {}),
    },
    select: { id: true, name: true, phone: true, role: true, isActive: true, phoneVerifiedAt: true, commissionRate: true, agentId: true, createdAt: true, wallet: { select: { balance: true, currency: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return users.map(({ phoneVerifiedAt, ...user }) => ({ ...user, phoneVerified: Boolean(phoneVerifiedAt) }));
});

app.patch("/api/v1/admin/users/:id", { preHandler: requireAdmin }, async (request, reply) => {
  const params = z.object({ id: z.string().min(1) }).safeParse(request.params);
  const body = z.object({ role: z.nativeEnum(UserRole).optional(), isActive: z.boolean().optional(), commissionRate: z.number().min(0).max(100).optional(), agentId: z.string().min(1).nullable().optional() }).strict().safeParse(request.body);
  if (!params.success || !body.success || Object.keys(body.data).length === 0) return reply.code(400).send({ error: "بيانات التعديل غير صحيحة" });
  if (params.data.id === request.authUser!.sub && body.data.isActive === false) return reply.code(400).send({ error: "لا يمكنك تعطيل حسابك الحالي" });
  if (body.data.agentId !== undefined && body.data.agentId !== null) {
    const [target, agent] = await Promise.all([
      prisma.user.findUnique({ where: { id: params.data.id }, select: { role: true } }),
      prisma.user.findUnique({ where: { id: body.data.agentId }, select: { id: true, role: true, isActive: true } }),
    ]);
    if (!target || target.role !== UserRole.CUSTOMER || (body.data.role && body.data.role !== UserRole.CUSTOMER)) {
      return reply.code(400).send({ error: "يمكن ربط الوكيل بحساب زبون فقط" });
    }
    if (!agent || agent.role !== UserRole.AGENT || !agent.isActive || agent.id === params.data.id) {
      return reply.code(400).send({ error: "الوكيل المحدد غير موجود أو غير فعال" });
    }
  }
  if (body.data.role === UserRole.AGENT) {
    const current = await prisma.user.findUnique({ where: { id: params.data.id }, select: { agentId: true } });
    if (current?.agentId) return reply.code(400).send({ error: "افصل الزبون عن وكيله قبل ترقيته إلى وكيل" });
  }
  if (body.data.commissionRate !== undefined) {
    const target = await prisma.user.findUnique({ where: { id: params.data.id }, select: { role: true } });
    if (!target) return reply.code(404).send({ error: "المستخدم غير موجود" });
    if ((body.data.role ?? target.role) !== UserRole.AGENT) return reply.code(400).send({ error: "يمكن تحديد العمولة لحساب الوكيل فقط" });
  }
  try {
    return await prisma.user.update({
      where: { id: params.data.id },
      data: body.data,
      select: { id: true, name: true, phone: true, role: true, isActive: true, commissionRate: true },
    });
  } catch (error) {
    if ((error as { code?: string }).code === "P2025") return reply.code(404).send({ error: "المستخدم غير موجود" });
    throw error;
  }
});

// Admin order monitoring and manual status review. This does not execute or claim a top-up.
app.get("/api/v1/admin/orders", { preHandler: requireAdmin }, async (request) => {
  const query = z.object({ status: z.nativeEnum(OrderStatus).optional() }).parse(request.query);
  return prisma.order.findMany({
    where: query.status ? { status: query.status } : {},
    include: {
      user: { select: { name: true, phone: true } },
      service: { select: { name: true, provider: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
});

app.patch("/api/v1/admin/orders/:id", { preHandler: requireAdmin }, async (request, reply) => {
  const params = z.object({ id: z.string().min(1) }).safeParse(request.params);
  const body = z.object({
    status: z.enum(["PENDING", "PROCESSING", "FAILED"]),
    failureReason: z.string().max(500).optional().nullable(),
  }).safeParse(request.body);
  if (!params.success || !body.success) return reply.code(400).send({ error: "بيانات تحديث الطلب غير صحيحة" });
  try {
    return await prisma.order.update({
      where: { id: params.data.id },
      data: { status: body.data.status, failureReason: body.data.failureReason },
    });
  } catch (error) {
    if ((error as { code?: string }).code === "P2025") return reply.code(404).send({ error: "الطلب غير موجود" });
    throw error;
  }
});


/**
 * Provider settlement endpoint. It is intentionally unavailable until a private
 * PROVIDER_WEBHOOK_SECRET is configured by the operator and a provider integration
 * is authorized. Admins cannot manually mark an order as successful.
 */
app.post("/api/v1/internal/orders/:id/settle", async (request, reply) => {
  // The legacy static shared-secret callback is development-only. Production
  // callbacks must use the operator's documented signature and replay controls.
  if (nodeEnv === "production") {
    return reply.code(503).send({ error: "PROVIDER_CALLBACK_ADAPTER_NOT_IMPLEMENTED" });
  }
  const secret = process.env.PROVIDER_WEBHOOK_SECRET;
  if (!secret) return reply.code(503).send({ error: "PROVIDER_WEBHOOK_NOT_CONFIGURED" });
  if (request.headers["x-provider-secret"] !== secret) return reply.code(401).send({ error: "غير مصرح" });
  const params = z.object({ id: z.string().min(1) }).safeParse(request.params);
  const body = z.object({
    status: z.enum(["SUCCESS", "FAILED"]),
    providerRef: z.string().min(3).max(150).optional(),
    failureReason: z.string().max(500).optional(),
  }).strict().safeParse(request.body);
  if (!params.success || !body.success) return reply.code(400).send({ error: "بيانات نتيجة المزود غير صحيحة" });
  try {
    const settled = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({ where: { id: params.data.id }, include: { user: { include: { wallet: true, agent: { include: { wallet: true } } } } } });
      if (!order) throw new Error("ORDER_NOT_FOUND");
      if (order.status === "SUCCESS" || order.status === "FAILED") {
        if (order.status === body.data.status) return { order, commission: null, alreadySettled: true };
        throw new Error("ORDER_ALREADY_SETTLED");
      }
      if (order.status !== "PENDING" && order.status !== "PROCESSING") throw new Error("ORDER_NOT_SETTLEABLE");
      const updated = await tx.order.update({
        where: { id: order.id },
        data: {
          status: body.data.status,
          providerRef: body.data.providerRef,
          failureReason: body.data.status === "FAILED" ? (body.data.failureReason ?? "Provider reported failure") : null,
        },
      });
      const commissionAgent = order.user.role === "AGENT" ? order.user : order.user.agent;
      if (body.data.status !== "SUCCESS" || !commissionAgent || !commissionAgent.wallet) {
        return { order: updated, commission: null, alreadySettled: false };
      }
      const profit = Prisma.Decimal.max(new Prisma.Decimal(0), order.sellPrice.sub(order.costPrice));
      const rate = commissionAgent.commissionRate;
      const commissionAmount = profit.mul(rate).div(100).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
      if (commissionAmount.lte(0)) return { order: updated, commission: null, alreadySettled: false };
      const walletUpdate = await tx.wallet.update({
        where: { id: commissionAgent.wallet.id },
        data: { balance: { increment: commissionAmount } },
        select: { balance: true },
      });
      const commission = await tx.agentCommission.create({
        data: { orderId: order.id, agentId: commissionAgent.id, amount: commissionAmount, baseProfit: profit, rate },
      });
      await tx.ledgerEntry.create({
        data: {
          walletId: commissionAgent.wallet.id,
          direction: "CREDIT",
          type: "COMMISSION",
          amount: commissionAmount,
          balanceAfter: walletUpdate.balance,
          idempotencyKey: "commission:" + order.id,
          groupId: "commission:" + order.id,
          description: "عمولة الوكيل عن الطلب " + order.id,
        },
      });
      return { order: updated, commission, alreadySettled: false };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return reply.send(settled);
  } catch (error) {
    if (error instanceof Error && error.message === "ORDER_NOT_FOUND") return reply.code(404).send({ error: "الطلب غير موجود" });
    if (error instanceof Error && ["ORDER_ALREADY_SETTLED", "ORDER_NOT_SETTLEABLE"].includes(error.message)) return reply.code(409).send({ error: "الطلب تمت تسويته مسبقاً أو حالته غير قابلة للتسوية" });
    if ((error as { code?: string }).code === "P2002") return reply.code(409).send({ error: "نتيجة المزود مكررة" });
    if ((error as { code?: string }).code === "P2034") return reply.code(409).send({ error: "تعارض مؤقت؛ أعد إرسال نتيجة المزود" });
    throw error;
  }
});


// Agent self-service statement and admin agent account statement.
// These are read-only views over the immutable commission and wallet ledgers.
async function buildAgentStatement(agentId: string, from?: Date, to?: Date, limit = 100) {
  const agent = await prisma.user.findFirst({
    where: { id: agentId, role: UserRole.AGENT },
    select: {
      id: true, name: true, phone: true, commissionRate: true, isActive: true,
      wallet: { select: { balance: true, currency: true, updatedAt: true } },
      customers: { select: { id: true, name: true, phone: true, isActive: true }, orderBy: { name: "asc" } },
      _count: { select: { customers: true } },
    },
  });
  if (!agent) return null;
  const createdAt = {
    ...(from ? { gte: from } : {}),
    ...(to ? { lte: to } : {}),
  };
  const [commissionSummary, commissions, ledger] = await Promise.all([
    prisma.agentCommission.aggregate({
      where: { agentId, createdAt },
      _sum: { amount: true, baseProfit: true },
      _count: { _all: true },
    }),
    prisma.agentCommission.findMany({
      where: { agentId, createdAt },
      include: { order: { select: { id: true, recipient: true, sellPrice: true, costPrice: true, status: true, createdAt: true, service: { select: { name: true, provider: true } } } } },
      orderBy: { createdAt: "desc" },
      take: limit,
    }),
    prisma.ledgerEntry.findMany({
      where: { wallet: { userId: agentId }, type: "COMMISSION", createdAt },
      orderBy: { createdAt: "desc" },
      take: limit,
    }),
  ]);
  return {
    agent: {
      id: agent.id, name: agent.name, phone: agent.phone,
      commissionRate: agent.commissionRate.toString(), isActive: agent.isActive,
      customersCount: agent._count.customers,
    },
    customers: agent.customers,
    wallet: agent.wallet ? {
      balance: agent.wallet.balance.toString(),
      currency: agent.wallet.currency,
      updatedAt: agent.wallet.updatedAt,
    } : null,
    totals: {
      commissionAmount: commissionSummary._sum.amount?.toString() ?? "0",
      grossProfitBase: commissionSummary._sum.baseProfit?.toString() ?? "0",
      commissionCount: commissionSummary._count._all,
    },
    commissions,
    commissionLedger: ledger,
    currency: agent.wallet?.currency ?? "SYP",
  };
}

app.get("/api/v1/agent/statement", { preHandler: authenticate }, async (request, reply) => {
  if (request.authUser!.role !== UserRole.AGENT) return reply.code(403).send({ error: "هذه الخدمة مخصصة لحسابات الوكلاء" });
  const query = z.object({
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    limit: z.coerce.number().int().min(1).max(200).default(100),
  }).parse(request.query);
  if (query.from && query.to && query.from > query.to) return reply.code(400).send({ error: "نطاق التاريخ غير صحيح" });
  const statement = await buildAgentStatement(request.authUser!.sub, query.from, query.to, query.limit);
  if (!statement) return reply.code(404).send({ error: "حساب الوكيل غير موجود" });
  return statement;
});

app.get("/api/v1/agent/customers/:customerId/orders", { preHandler: authenticate }, async (request, reply) => {
  if (request.authUser!.role !== UserRole.AGENT) return reply.code(403).send({ error: "هذه الخدمة مخصصة لحسابات الوكلاء" });
  const params = z.object({ customerId: z.string().min(1) }).safeParse(request.params);
  const query = z.object({ limit: z.coerce.number().int().min(1).max(100).default(50) }).safeParse(request.query);
  if (!params.success || !query.success) return reply.code(400).send({ error: "بيانات الطلب غير صحيحة" });

  const agentId = request.authUser!.sub;
  const [agent, customer] = await Promise.all([
    prisma.user.findFirst({ where: { id: agentId, role: UserRole.AGENT, isActive: true }, select: { id: true } }),
    prisma.user.findFirst({
      where: { id: params.data.customerId, agentId, role: UserRole.CUSTOMER },
      select: { id: true, name: true, phone: true, isActive: true },
    }),
  ]);
  if (!agent) return reply.code(403).send({ error: "حساب الوكيل غير فعّال" });
  // Return 404 for customers outside this agent's assignment to avoid account enumeration.
  if (!customer) return reply.code(404).send({ error: "الزبون غير موجود ضمن زبائن وكالتك" });

  const orders = await prisma.order.findMany({
    where: { userId: customer.id },
    select: {
      id: true, recipient: true, amount: true, sellPrice: true, currency: true,
      status: true, failureReason: true, createdAt: true, updatedAt: true,
      service: { select: { name: true, provider: true, category: true } },
    },
    orderBy: { createdAt: "desc" },
    take: query.data.limit,
  });
  return { customer, orders };
});

app.get("/api/v1/admin/agents/:id/statement", { preHandler: requireAdmin }, async (request, reply) => {
  const params = z.object({ id: z.string().min(1) }).safeParse(request.params);
  const query = z.object({
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    limit: z.coerce.number().int().min(1).max(200).default(100),
  }).parse(request.query);
  if (!params.success) return reply.code(400).send({ error: "معرّف الوكيل غير صحيح" });
  if (query.from && query.to && query.from > query.to) return reply.code(400).send({ error: "نطاق التاريخ غير صحيح" });
  const statement = await buildAgentStatement(params.data.id, query.from, query.to, query.limit);
  if (!statement) return reply.code(404).send({ error: "حساب الوكيل غير موجود" });
  return statement;
});

app.get("/api/v1/admin/commissions", { preHandler: requireAdmin }, async (request) => {
  const query = z.object({
    agentId: z.string().optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    limit: z.coerce.number().int().min(1).max(200).default(100),
  }).parse(request.query);
  return prisma.agentCommission.findMany({
    where: {
      ...(query.agentId ? { agentId: query.agentId } : {}),
      createdAt: { ...(query.from ? { gte: query.from } : {}), ...(query.to ? { lte: query.to } : {}) },
    },
    include: { agent: { select: { id: true, name: true, phone: true } }, order: { select: { id: true, sellPrice: true, costPrice: true, createdAt: true } } },
    orderBy: { createdAt: "desc" },
    take: query.limit,
  });
});

app.get("/api/v1/admin/reports/financial", { preHandler: requireAdmin }, async (request) => {
  const query = z.object({
    period: z.enum(["day", "month"]).default("day"),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
  }).parse(request.query);
  const bucket = query.period === "month" ? "month" : "day";
  const from = query.from ?? new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const to = query.to ?? new Date();
  const rows = await prisma.$queryRaw<Array<{ period: Date; orders: bigint; sales: Prisma.Decimal; costs: Prisma.Decimal; grossProfit: Prisma.Decimal; commissions: Prisma.Decimal }>>(Prisma.sql`
    SELECT date_trunc(${bucket}, o."createdAt") AS period,
      COUNT(*)::bigint AS orders,
      COALESCE(SUM(o."sellPrice"), 0)::numeric AS sales,
      COALESCE(SUM(o."costPrice"), 0)::numeric AS costs,
      COALESCE(SUM(o."sellPrice" - o."costPrice"), 0)::numeric AS "grossProfit",
      COALESCE(SUM(c.amount), 0)::numeric AS commissions
    FROM "Order" o
    LEFT JOIN "AgentCommission" c ON c."orderId" = o.id
    WHERE o.status = 'SUCCESS' AND o."createdAt" >= ${from} AND o."createdAt" <= ${to}
    GROUP BY 1
    ORDER BY 1 ASC
  `);
  const totals = rows.reduce((acc, row) => ({
    orders: acc.orders + Number(row.orders),
    sales: acc.sales + Number(row.sales),
    costs: acc.costs + Number(row.costs),
    grossProfit: acc.grossProfit + Number(row.grossProfit),
    commissions: acc.commissions + Number(row.commissions),
  }), { orders: 0, sales: 0, costs: 0, grossProfit: 0, commissions: 0 });
  return { period: bucket, from, to, currency: "SYP", totals: { ...totals, netProfit: totals.grossProfit - totals.commissions }, rows: rows.map(row => ({ period: row.period, orders: Number(row.orders), sales: row.sales.toString(), costs: row.costs.toString(), grossProfit: row.grossProfit.toString(), commissions: row.commissions.toString(), netProfit: row.grossProfit.sub(row.commissions).toString() })) };
});

app.setErrorHandler((error, _request, reply) => {
  app.log.error(error);
  const message = error instanceof Error ? error.message : String(error);
  if (message === "FORBIDDEN") return reply.code(403).send({ error: "غير مصرح" });
  if (message === "UNAUTHORIZED") return reply.code(401).send({ error: "يجب تسجيل الدخول" });
  return reply.code(500).send({ error: "حدث خطأ داخلي" });
});

async function ensureStarterServices() {
  const starterServices = [
    { code: "MTN_UNITS", name: "شحن وحدات MTN", category: "اتصالات", provider: "MTN" },
    { code: "SYRIATEL_UNITS", name: "شحن وحدات سيرياتيل", category: "اتصالات", provider: "SYRIATEL" },
  ] as const;
  for (const service of starterServices) {
    await prisma.service.upsert({
      where: { code: service.code },
      // Never overwrite administrator-managed prices, descriptions, or activation state.
      update: {},
      create: {
        ...service,
        isActive: false,
        requiresPhone: true,
        price: 0,
        costPrice: 0,
      },
    });
  }
}

async function bootstrapAdmin() {
  const phone = process.env.ADMIN_PHONE;
  const password = process.env.ADMIN_PASSWORD;
  if (!phone && !password) {
    app.log.warn("ADMIN_PHONE and ADMIN_PASSWORD are not set; no administrator bootstrap was performed.");
    return;
  }
  if (!phone || !/^09\d{8}$/.test(phone) || !password || password.length < 12) {
    throw new Error("Set a valid ADMIN_PHONE (09xxxxxxxx) and ADMIN_PASSWORD (at least 12 characters) together.");
  }
  const existing = await prisma.user.findUnique({ where: { phone } });
  if (existing) {
    if (existing.role !== UserRole.ADMIN) {
      throw new Error("ADMIN_PHONE already belongs to a non-admin account. Choose a dedicated administrator phone.");
    }
    app.log.info("Configured administrator account already exists.");
    return;
  }
  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.user.create({
    data: {
      name: "مدير كازية",
      phone,
      passwordHash,
      role: UserRole.ADMIN,
      wallet: { create: { currency: "SYP" } },
    },
  });
  app.log.info("Initial administrator account created from environment configuration.");
}

const port = Number(process.env.PORT ?? 8080);
const host = process.env.HOST ?? "0.0.0.0";
try {
  await ensureStarterServices();
  await bootstrapAdmin();
  await app.listen({ port, host });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, async () => {
    await app.close();
    await prisma.$disconnect();
    process.exit(0);
  });
}
