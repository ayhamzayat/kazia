import "dotenv/config";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const services = [
    { code: "SYRIATEL_UNITS", name: "شحن وحدات سيرياتيل", category: "اتصالات", provider: "RTC", isActive: false, requiresPhone: true },
    { code: "MTN_UNITS", name: "شحن وحدات MTN", category: "اتصالات", provider: "RTC", isActive: false, requiresPhone: true },
  ];
  for (const service of services) {
    await prisma.service.upsert({
      where: { code: service.code },
      update: { name: service.name, category: service.category, provider: service.provider },
      create: service,
    });
  }
  console.log("Kazia starter services seeded (disabled until provider setup).");
}

main().finally(async () => prisma.$disconnect());
