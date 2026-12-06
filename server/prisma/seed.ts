import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient, UserRole } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const services = [
    { code: "SYRIATEL_UNITS", name: "شحن وحدات سيرياتيل", category: "اتصالات", provider: "SYRIATEL", isActive: false, requiresPhone: true },
    { code: "MTN_UNITS", name: "شحن وحدات MTN", category: "اتصالات", provider: "MTN", isActive: false, requiresPhone: true },
  ];
  for (const service of services) {
    await prisma.service.upsert({
      where: { code: service.code },
      update: { name: service.name, category: service.category, provider: service.provider },
      create: service,
    });
  }

  const adminPhone = process.env.ADMIN_PHONE;
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (adminPhone && adminPassword) {
    if (!/^09\d{8}$/.test(adminPhone) || adminPassword.length < 12) {
      throw new Error("ADMIN_PHONE must be a Syrian mobile number and ADMIN_PASSWORD must be at least 12 characters.");
    }
    const existingAdmin = await prisma.user.findUnique({ where: { phone: adminPhone } });
    if (existingAdmin && existingAdmin.role !== UserRole.ADMIN) {
      throw new Error("ADMIN_PHONE already belongs to a non-admin account. Choose a dedicated administrator phone.");
    }
    if (!existingAdmin) {
      const passwordHash = await bcrypt.hash(adminPassword, 12);
      await prisma.user.create({
        data: {
          name: "مدير كازية",
          phone: adminPhone,
          passwordHash,
          role: UserRole.ADMIN,
          wallet: { create: { currency: "SYP" } },
        },
      });
      console.log("Initial administrator account created.");
    } else {
      console.log("Administrator already exists; password and account settings were not changed.");
    }
  } else {
    console.log("Admin account not created: set ADMIN_PHONE and ADMIN_PASSWORD to bootstrap it.");
  }

  console.log("Kazia starter services seeded (disabled until provider setup).");
}

main().finally(async () => prisma.$disconnect());
