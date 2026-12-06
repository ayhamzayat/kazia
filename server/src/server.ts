import "dotenv/config";
import Fastify, { FastifyRequest } from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import jwt from "@fastify/jwt";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { PrismaClient, Prisma, UserRole, OrderStatus } from "@prisma/client";

const prisma = new PrismaClient();
const app = Fastify({ logger: true, trustProxy: true });

await app.register(helmet);
await app.register(cors, {
  origin: (process.env.CORS_ORIGIN ?? "http://localhost:5173").split(","),
  credentials: true,
});
await app.register(rateLimit, { max: 100, timeWindow: "1 minute" });
await app.register(jwt, {
  secret: process.env.JWT_SECRET ?? "development-only-change-this-secret-before-deploying",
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

app.get("/health", async () => ({
  status: "ok",
  service: "kazia-api",
  architecture: "independent",
  liveTopupsEnabled: false,
}));

app.post("/api/v1/auth/register", async (request, reply) => {
  const schema = z.object({
    name: z.string().min(2).max(80),
    phone: z.string().regex(/^09\d{8}$/),
    password: z.string().min(8).max(100),
  });
  const parsed = schema.safeParse(request.body);
  if (!parsed.success) return reply.code(400).send({ error: "بيانات التسجيل غير صحيحة", details: parsed.error.flatten() });

  const existing = await prisma.user.findUnique({ where: { phone: parsed.data.phone } });
  if (existing) return reply.code(409).send({ error: "رقم الهاتف مسجل مسبقاً" });

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  const user = await prisma.user.create({
    data: {
      name: parsed.data.name,
      phone: parsed.data.phone,
      passwordHash,
      wallet: { create: { currency: "SYP" } },
    },
    select: { id: true, name: true, phone: true, role: true },
  });
  const token = app.jwt.sign({ sub: user.id, role: user.role, phone: user.phone }, { expiresIn: "12h" });
  return reply.code(201).send({ user, token });
});

app.post("/api/v1/auth/login", async (request, reply) => {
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
    select: { id: true, name: true, phone: true, role: true, wallet: { select: { balance: true, currency: true } } },
  });
  if (!user) return reply.code(404).send({ error: "المستخدم غير موجود" });
  return user;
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

app.get("/api/v1/admin/overview", { preHandler: requireAdmin }, async () => {
  const [users, services, orders, successfulOrders] = await Promise.all([
    prisma.user.count(),
    prisma.service.count(),
    prisma.order.count(),
    prisma.order.count({ where: { status: "SUCCESS" } }),
  ]);
  return { users, services, orders, successfulOrders };
});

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
  return prisma.user.findMany({
    where: {
      ...(query.role ? { role: query.role } : {}),
      ...(query.q ? { OR: [{ name: { contains: query.q } }, { phone: { contains: query.q } }] } : {}),
    },
    select: { id: true, name: true, phone: true, role: true, isActive: true, createdAt: true, wallet: { select: { balance: true, currency: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
});

app.patch("/api/v1/admin/users/:id", { preHandler: requireAdmin }, async (request, reply) => {
  const params = z.object({ id: z.string().min(1) }).safeParse(request.params);
  const body = z.object({ role: z.nativeEnum(UserRole).optional(), isActive: z.boolean().optional() }).strict().safeParse(request.body);
  if (!params.success || !body.success || Object.keys(body.data).length === 0) return reply.code(400).send({ error: "بيانات التعديل غير صحيحة" });
  if (params.data.id === request.authUser!.sub && body.data.isActive === false) return reply.code(400).send({ error: "لا يمكنك تعطيل حسابك الحالي" });
  try {
    return await prisma.user.update({
      where: { id: params.data.id },
      data: body.data,
      select: { id: true, name: true, phone: true, role: true, isActive: true },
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

app.setErrorHandler((error, _request, reply) => {
  app.log.error(error);
  const message = error instanceof Error ? error.message : String(error);
  if (message === "FORBIDDEN") return reply.code(403).send({ error: "غير مصرح" });
  if (message === "UNAUTHORIZED") return reply.code(401).send({ error: "يجب تسجيل الدخول" });
  return reply.code(500).send({ error: "حدث خطأ داخلي" });
});

const port = Number(process.env.PORT ?? 8080);
const host = process.env.HOST ?? "0.0.0.0";
try {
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
