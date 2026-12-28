import type { Prisma } from "@prisma/client";
import { hashPassword } from "./password";
import {
  DEFAULT_LOOKUP_VALUES,
  DEFAULT_PERMISSIONS,
  DEFAULT_ROLES,
  DEFAULT_UOMS,
} from "./rbac-defaults";

export interface ProvisionWorkspaceInput {
  code: string;
  name: string;
  defaultCurrency?: string;
  isDemo?: boolean;
  actorId?: string;
  adminUser?: {
    fullName: string;
    email: string;
    password?: string;
  };
}

/**
 * Provisions a clean, generic workspace (Company) with default settings,
 * lookups, units of measure, and roles inside a transaction.
 * Does not seed any organization-specific sites, warehouses, or demo records.
 */
export async function provisionWorkspace(
  tx: Prisma.TransactionClient,
  input: ProvisionWorkspaceInput,
) {
  const normalizedCode = input.code.trim().toUpperCase();
  const normalizedName = input.name.trim();

  const workspace = await tx.company.create({
    data: {
      code: normalizedCode,
      name: normalizedName,
      isDemo: Boolean(input.isDemo),
      settings: {
        create: {
          defaultCurrency: input.defaultCurrency?.trim().toUpperCase() || "INR",
          requireApprovalForChargeable: true,
          allowUrgentRepairBeforeApprove: true,
          defaultReminderOffsetsDays: [60, 30, 7],
          maintenanceMode: false,
          warehouseCodePattern: "^WH-[0-9]{2}$",
        },
      },
    },
    select: {
      id: true,
      code: true,
      name: true,
      isDemo: true,
      createdAt: true,
      settings: {
        select: {
          defaultCurrency: true,
          maintenanceMode: true,
        },
      },
    },
  });

  // Ensure global permissions exist
  const permissionIds = new Map<string, string>();
  for (const perm of DEFAULT_PERMISSIONS) {
    const row = await tx.permission.upsert({
      where: { code: perm.code },
      update: {},
      create: { code: perm.code, module: perm.module, description: perm.description },
      select: { id: true, code: true },
    });
    permissionIds.set(row.code, row.id);
  }

  // Create default lookups for this workspace
  await tx.lookupValue.createMany({
    data: DEFAULT_LOOKUP_VALUES.map((lv) => ({
      companyId: workspace.id,
      groupCode: lv.groupCode,
      code: lv.code,
      label: lv.label,
      sortOrder: lv.sortOrder,
    })),
    skipDuplicates: true,
  });

  // Create default units of measure
  await tx.unitOfMeasure.createMany({
    data: DEFAULT_UOMS.map((u) => ({
      companyId: workspace.id,
      code: u.code,
      label: u.label,
      symbol: u.symbol,
    })),
    skipDuplicates: true,
  });

  // Create default roles scoped to this workspace (skip SUPER_ADMIN which is platform-level)
  let companyAdminRoleId: string | null = null;
  for (const roleDef of DEFAULT_ROLES) {
    if (roleDef.code === "SUPER_ADMIN") continue;
    const role = await tx.role.create({
      data: {
        companyId: workspace.id,
        code: roleDef.code,
        name: roleDef.name,
        description: roleDef.description,
        isSystem: true,
      },
      select: { id: true, code: true },
    });

    if (role.code === "COMPANY_ADMIN") {
      companyAdminRoleId = role.id;
    }

    const rolePerms = roleDef.permissions
      .map((code) => permissionIds.get(code))
      .filter((id): id is string => Boolean(id));

    if (rolePerms.length > 0) {
      await tx.rolePermission.createMany({
        data: rolePerms.map((permissionId) => ({ roleId: role.id, permissionId })),
        skipDuplicates: true,
      });
    }
  }

  // Optionally create initial workspace admin user
  let initialAdmin: { id: string; email: string; fullName: string } | null = null;
  if (input.adminUser && companyAdminRoleId) {
    const email = input.adminUser.email.trim().toLowerCase();
    const passwordHash = input.adminUser.password ? hashPassword(input.adminUser.password) : null;
    initialAdmin = await tx.user.create({
      data: {
        companyId: workspace.id,
        email,
        fullName: input.adminUser.fullName.trim(),
        passwordHash,
        isActive: true,
        roleAssignments: {
          create: {
            companyId: workspace.id,
            roleId: companyAdminRoleId,
          },
        },
      },
      select: { id: true, email: true, fullName: true },
    });
  }

  if (input.actorId) {
    await tx.auditLog.create({
      data: {
        companyId: workspace.id,
        actorId: input.actorId,
        action: "WORKSPACE_CREATED",
        entityType: "company",
        entityId: workspace.id,
        newValue: {
          code: workspace.code,
          name: workspace.name,
          isDemo: workspace.isDemo,
          initialAdminEmail: initialAdmin?.email ?? null,
        },
      },
    });
  }

  return { workspace, initialAdmin };
}
