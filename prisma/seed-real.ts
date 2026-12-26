import { readFileSync } from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/password";
import {
  DEFAULT_LOOKUP_VALUES,
  DEFAULT_PERMISSIONS,
  DEFAULT_ROLES,
  DEFAULT_UOMS,
} from "../src/lib/rbac-defaults";

const prisma = new PrismaClient();

async function main() {
  const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  const adminName = process.env.SEED_ADMIN_NAME?.trim() || "System Administrator";

  if (!adminEmail || !adminPassword) {
    throw new Error(
      "SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD must be set in your environment before running seed-real.ts.",
    );
  }

  // Apply idempotent SQL invariants/triggers if present
  const constraintsPath = path.join(process.cwd(), "prisma/sql/constraints.sql");
  const constraintsSql = readFileSync(constraintsPath, "utf8");
  const statements = constraintsSql
    .split(";")
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && !s.startsWith("--"));

  // Note: dollar-quoted function body contains semicolons; execute full script safely.
  await prisma.$executeRawUnsafe(constraintsSql);
  void statements;

  // 1. Real default company (OQ-01: Operator TBD)
  const company = await prisma.company.upsert({
    where: { code: "OCLP" },
    update: {},
    create: {
      code: "OCLP",
      name: "Orange City Logistic Park (Operator - TBD)",
      isDemo: false,
    },
  });

  await prisma.companySettings.upsert({
    where: { companyId: company.id },
    update: {},
    create: {
      companyId: company.id,
      defaultCurrency: "INR",
      requireApprovalForChargeable: true,
      allowUrgentRepairBeforeApprove: true,
      defaultReminderOffsetsDays: [60, 30, 7],
      maintenanceMode: false,
      warehouseCodePattern: "^WH-[0-9]{2}$",
    },
  });

  // 2. Real site from workbook (raw spelling preserved)
  await prisma.site.upsert({
    where: { companyId_code: { companyId: company.id, code: "OCLP-NGP" } },
    update: {},
    create: {
      companyId: company.id,
      code: "OCLP-NGP",
      name: "Orange City Logistic Park, Nagpur",
      rawSourceName: "Orange City Logsitic Park, Nagpur",
      isDemo: false,
    },
  });

  // 3. Seed data-driven permissions
  const permissionMap = new Map<string, string>();
  for (const perm of DEFAULT_PERMISSIONS) {
    const row = await prisma.permission.upsert({
      where: { code: perm.code },
      update: { module: perm.module, description: perm.description },
      create: perm,
    });
    permissionMap.set(row.code, row.id);
  }

  // 4. Seed 7 system roles & permission mappings
  const roleMap = new Map<string, string>();
  for (const roleDef of DEFAULT_ROLES) {
    const existing = await prisma.role.findFirst({
      where: { companyId: company.id, code: roleDef.code },
    });
    const role =
      existing ??
      (await prisma.role.create({
        data: {
          companyId: company.id,
          code: roleDef.code,
          name: roleDef.name,
          description: roleDef.description,
          isSystem: true,
        },
      }));
    roleMap.set(role.code, role.id);

    for (const permCode of roleDef.permissions) {
      const permId = permissionMap.get(permCode);
      if (!permId) continue;
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId: permId } },
        update: {},
        create: { roleId: role.id, permissionId: permId },
      });
    }
  }

  // 5. Seed data-driven lookup values
  for (const lv of DEFAULT_LOOKUP_VALUES) {
    await prisma.lookupValue.upsert({
      where: {
        companyId_groupCode_code: {
          companyId: company.id,
          groupCode: lv.groupCode,
          code: lv.code,
        },
      },
      update: { label: lv.label, sortOrder: lv.sortOrder },
      create: {
        companyId: company.id,
        groupCode: lv.groupCode,
        code: lv.code,
        label: lv.label,
        sortOrder: lv.sortOrder,
        isActive: true,
      },
    });
  }

  // 6. Seed Units of Measure
  for (const uom of DEFAULT_UOMS) {
    await prisma.unitOfMeasure.upsert({
      where: { companyId_code: { companyId: company.id, code: uom.code } },
      update: { label: uom.label, symbol: uom.symbol },
      create: {
        companyId: company.id,
        code: uom.code,
        label: uom.label,
        symbol: uom.symbol,
      },
    });
  }

  // 7. Seed default category ("Fire Equipment" is one data row)
  await prisma.equipmentCategory.upsert({
    where: { companyId_code: { companyId: company.id, code: "FIRE_EQUIPMENT" } },
    update: {},
    create: {
      companyId: company.id,
      code: "FIRE_EQUIPMENT",
      name: "Fire Equipment",
      sortOrder: 1,
      isActive: true,
    },
  });

  // 8. Seed configurable semi-annual compliance rule (OQ-12: legal applicability UNCONFIRMED)
  await prisma.complianceRule.upsert({
    where: { companyId_code: { companyId: company.id, code: "MH_FIRE_ACT_BIANNUAL" } },
    update: {},
    create: {
      companyId: company.id,
      code: "MH_FIRE_ACT_BIANNUAL",
      name: "Licensed Fire Agency Maintenance Certificate (Jan & Jul)",
      complianceTypeCode: "MAINTENANCE_CERT",
      monthsOfYear: [1, 7],
      reminderOffsetsDays: [60, 30, 7],
      legalApplicabilityStatus: "UNCONFIRMED",
      isActive: true,
    },
  });

  // 9. Bootstrap initial Super Admin (no hardcoded passwords in repo)
  const adminPasswordHash = hashPassword(adminPassword);
  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: { fullName: adminName, passwordHash: adminPasswordHash, isActive: true },
    create: {
      companyId: company.id,
      email: adminEmail,
      fullName: adminName,
      passwordHash: adminPasswordHash,
      isActive: true,
      isDemo: false,
    },
  });

  const superAdminRoleId = roleMap.get("SUPER_ADMIN");
  if (superAdminRoleId) {
    const existingAssignment = await prisma.roleAssignment.findFirst({
      where: {
        userId: admin.id,
        roleId: superAdminRoleId,
        companyId: company.id,
        siteId: null,
        warehouseId: null,
        categoryId: null,
      },
    });
    if (!existingAssignment) {
      await prisma.roleAssignment.create({
        data: {
          userId: admin.id,
          roleId: superAdminRoleId,
          companyId: company.id,
        },
      });
    }
  }

  console.log("seed-real complete (no fake visits, prices, or certificates created).");
}

main()
  .catch((err) => {
    console.error("seed-real failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
