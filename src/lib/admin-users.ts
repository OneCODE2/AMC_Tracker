import { z } from "zod";
import { prisma } from "@/lib/db";

export const roleAssignmentInputSchema = z.object({
  roleId: z.string().uuid(),
  siteId: z.string().uuid().nullable().optional(),
  warehouseId: z.string().uuid().nullable().optional(),
});

export type RoleAssignmentInput = z.infer<typeof roleAssignmentInputSchema>;

export const createUserSchema = z.object({
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters.").max(120),
  email: z.string().trim().email("Enter a valid email address.").toLowerCase(),
  password: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length === 0 || v.length >= 8, "Password must be at least 8 characters.")
    .optional(),
  isActive: z.boolean().default(true),
  isExternalVendor: z.boolean().default(false),
  roleAssignments: z.array(roleAssignmentInputSchema).min(1, "Assign at least one role."),
});

export const updateUserSchema = z.object({
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters.").max(120).optional(),
  email: z.string().trim().email("Enter a valid email address.").toLowerCase().optional(),
  password: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length === 0 || v.length >= 8, "Password must be at least 8 characters.")
    .optional(),
  isActive: z.boolean().optional(),
  isExternalVendor: z.boolean().optional(),
  roleAssignments: z.array(roleAssignmentInputSchema).min(1, "Assign at least one role.").optional(),
});

export interface ResolvedRoleAssignment {
  roleId: string;
  siteId: string | null;
  warehouseId: string | null;
}

/**
 * Validates that every role, site, and warehouse belongs to `companyId`.
 * When `warehouseId` is provided, its `siteId` is automatically resolved from the DB.
 */
export async function resolveAndValidateRoleAssignments(
  companyId: string,
  inputs: RoleAssignmentInput[],
): Promise<{ data?: ResolvedRoleAssignment[]; error?: string }> {
  const roleIds = Array.from(new Set(inputs.map((i) => i.roleId)));
  const roles = await prisma.role.findMany({
    where: { companyId, id: { in: roleIds } },
    select: { id: true },
  });
  const validRoleIds = new Set(roles.map((r) => r.id));
  for (const rId of roleIds) {
    if (!validRoleIds.has(rId)) return { error: "Selected role was not found in this company." };
  }

  const warehouseIds = Array.from(new Set(inputs.map((i) => i.warehouseId).filter((id): id is string => Boolean(id))));
  const warehouseSiteMap = new Map<string, string>();
  if (warehouseIds.length > 0) {
    const warehouses = await prisma.warehouse.findMany({
      where: { companyId, deletedAt: null, id: { in: warehouseIds } },
      select: { id: true, siteId: true },
    });
    for (const w of warehouses) warehouseSiteMap.set(w.id, w.siteId);
    for (const wId of warehouseIds) {
      if (!warehouseSiteMap.has(wId)) return { error: "Selected warehouse was not found in this company." };
    }
  }

  const siteIds = Array.from(new Set(inputs.map((i) => i.siteId).filter((id): id is string => Boolean(id))));
  if (siteIds.length > 0) {
    const sites = await prisma.site.findMany({
      where: { companyId, deletedAt: null, id: { in: siteIds } },
      select: { id: true },
    });
    const validSiteIds = new Set(sites.map((s) => s.id));
    for (const sId of siteIds) {
      if (!validSiteIds.has(sId)) return { error: "Selected site was not found in this company." };
    }
  }

  const deduped = new Map<string, ResolvedRoleAssignment>();
  for (const input of inputs) {
    const warehouseId = input.warehouseId ?? null;
    const siteId = warehouseId ? (warehouseSiteMap.get(warehouseId) ?? null) : (input.siteId ?? null);
    const key = `${input.roleId}:${siteId ?? ""}:${warehouseId ?? ""}`;
    deduped.set(key, { roleId: input.roleId, siteId, warehouseId });
  }

  return { data: Array.from(deduped.values()) };
}
