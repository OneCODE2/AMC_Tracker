import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/password";

/**
 * SEPARATE DEMO SEED — clearly labeled `isDemo: true`.
 * Never run in production. Never creates fake entries in real company records.
 * Used for local RBAC testing, cross-warehouse isolation verification, and UI demos.
 */
const prisma = new PrismaClient();

async function main() {
  const demoPassword = process.env.SEED_DEMO_PASSWORD;
  if (!demoPassword) {
    throw new Error("SEED_DEMO_PASSWORD must be set before running seed-demo.ts.");
  }

  const company = await prisma.company.upsert({
    where: { code: "DEMO-CO" },
    update: {},
    create: {
      code: "DEMO-CO",
      name: "[DEMO] Sample Logistics Park",
      isDemo: true,
    },
  });

  const site = await prisma.site.upsert({
    where: { companyId_code: { companyId: company.id, code: "DEMO-SITE" } },
    update: {},
    create: {
      companyId: company.id,
      code: "DEMO-SITE",
      name: "[DEMO] Sample Site",
      isDemo: true,
    },
  });

  const wh01 = await prisma.warehouse.upsert({
    where: { siteId_code: { siteId: site.id, code: "WH-01" } },
    update: {},
    create: {
      companyId: company.id,
      siteId: site.id,
      code: "WH-01",
      displayName: "[DEMO] Warehouse 01",
      statusCode: "ACTIVE",
      isDemo: true,
    },
  });

  const wh02 = await prisma.warehouse.upsert({
    where: { siteId_code: { siteId: site.id, code: "WH-02" } },
    update: {},
    create: {
      companyId: company.id,
      siteId: site.id,
      code: "WH-02",
      displayName: "[DEMO] Warehouse 02",
      statusCode: "ACTIVE",
      isDemo: true,
    },
  });

  // Reuse system role templates from real seed if available
  const viewerRole = await prisma.role.findFirst({ where: { code: "AUDITOR_VIEWER" } });
  const managerRole = await prisma.role.findFirst({ where: { code: "WAREHOUSE_MANAGER" } });
  if (!viewerRole || !managerRole) {
    throw new Error("Run seed-real.ts first so system roles exist.");
  }

  const pwHash = hashPassword(demoPassword);

  const wh01User = await prisma.user.upsert({
    where: { email: "wh01.demo@example.com" },
    update: { passwordHash: pwHash, isActive: true },
    create: {
      companyId: company.id,
      email: "wh01.demo@example.com",
      fullName: "[DEMO] WH-01 Occupant Viewer",
      passwordHash: pwHash,
      isDemo: true,
    },
  });

  const managerUser = await prisma.user.upsert({
    where: { email: "manager.demo@example.com" },
    update: { passwordHash: pwHash, isActive: true },
    create: {
      companyId: company.id,
      email: "manager.demo@example.com",
      fullName: "[DEMO] Park Facility Manager",
      passwordHash: pwHash,
      isDemo: true,
    },
  });

  const existingWh01Assign = await prisma.roleAssignment.findFirst({
    where: { userId: wh01User.id, roleId: viewerRole.id, companyId: company.id, warehouseId: wh01.id },
  });
  if (!existingWh01Assign) {
    await prisma.roleAssignment.create({
      data: {
        userId: wh01User.id,
        roleId: viewerRole.id,
        companyId: company.id,
        siteId: site.id,
        warehouseId: wh01.id,
      },
    });
  }

  const existingMgrAssign = await prisma.roleAssignment.findFirst({
    where: { userId: managerUser.id, roleId: managerRole.id, companyId: company.id, siteId: site.id, warehouseId: null },
  });
  if (!existingMgrAssign) {
    await prisma.roleAssignment.create({
      data: {
        userId: managerUser.id,
        roleId: managerRole.id,
        companyId: company.id,
        siteId: site.id,
      },
    });
  }

  console.log(`seed-demo complete: ${wh01.code}, ${wh02.code}, wh01.demo@example.com, manager.demo@example.com`);
}

main()
  .catch((err) => {
    console.error("seed-demo failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
