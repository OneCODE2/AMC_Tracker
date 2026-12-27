import { cookies } from "next/headers";
import { prisma } from "./db";
import { SESSION_COOKIE_NAME, verifySessionToken } from "./session";

export interface ScopedRoleAssignment {
  roleCode: string;
  companyId: string;
  siteId: string | null;
  warehouseId: string | null;
  categoryId: string | null;
  permissions: string[];
}

export interface AuthContext {
  userId: string;
  email: string;
  fullName: string;
  /** Active workspace ID (Company.id) for this session */
  companyId: string;
  /** User's home workspace ID (User.companyId) */
  homeCompanyId?: string;
  /** True when user holds the platform-level SUPER_ADMIN role */
  isSuperAdmin?: boolean;
  assignments: ScopedRoleAssignment[];
}

export function isSuperAdminContext(
  ctx: Pick<AuthContext, "assignments" | "isSuperAdmin">,
): boolean {
  return Boolean(ctx.isSuperAdmin || ctx.assignments.some((a) => a.roleCode === "SUPER_ADMIN"));
}

export class AuthorizationError extends Error {
  readonly status: 401 | 403 | 404;

  constructor(message: string, status: 401 | 403 | 404 = 403) {
    super(message);
    this.status = status;
    this.name = "AuthorizationError";
  }
}

/**
 * Pure RBAC check (easy to unit-test without database).
 * Returns whether the caller holds `permissionCode` covering the target scope.
 */
export function hasPermission(
  ctx: Pick<AuthContext, "assignments">,
  permissionCode: string,
  target?: { companyId?: string; siteId?: string | null; warehouseId?: string | null; categoryId?: string | null },
): boolean {
  return ctx.assignments.some((a) => {
    if (!a.permissions.includes(permissionCode)) return false;
    if (target?.companyId && a.companyId !== target.companyId) return false;
    if (a.siteId && (!target?.siteId || a.siteId !== target.siteId)) return false;
    if (a.warehouseId && (!target?.warehouseId || a.warehouseId !== target.warehouseId)) return false;
    if (a.categoryId && (!target?.categoryId || a.categoryId !== target.categoryId)) return false;
    return true;
  });
}

export interface AllowedScope {
  allInCompany: boolean;
  siteIds: string[];
  warehouseIds: string[];
}

/**
 * Pure helper: derive allowed warehouse scope for a permission.
 * - `allInCompany: true` means caller holds a company-wide assignment (no site/warehouse restriction) for that permission.
 * - Otherwise, returns allowed siteIds and warehouseIds arrays (intersected on DB queries).
 */
export function resolveAllowedScope(
  ctx: Pick<AuthContext, "assignments" | "companyId">,
  permissionCode: string,
): AllowedScope {
  let allInCompany = false;
  const siteIds = new Set<string>();
  const warehouseIds = new Set<string>();

  for (const a of ctx.assignments) {
    if (a.companyId !== ctx.companyId) continue;
    if (!a.permissions.includes(permissionCode)) continue;
    if (!a.siteId && !a.warehouseId) {
      allInCompany = true;
    } else if (a.warehouseId) {
      warehouseIds.add(a.warehouseId);
    } else if (a.siteId) {
      siteIds.add(a.siteId);
    }
  }

  return {
    allInCompany,
    siteIds: Array.from(siteIds),
    warehouseIds: Array.from(warehouseIds),
  };
}

export function isScopeEmpty(scope: AllowedScope): boolean {
  return !scope.allInCompany && scope.siteIds.length === 0 && scope.warehouseIds.length === 0;
}

/**
 * Build a Prisma `where` fragment for `Warehouse` queries.
 * Returns `{ id: { in: [] } }` on empty scope instead of `{ OR: [] }`, which would leak all rows.
 */
export function warehouseScopeWhere(scope: AllowedScope) {
  if (scope.allInCompany) return {};
  if (isScopeEmpty(scope)) return { id: { in: [] as string[] } };
  return {
    OR: [
      ...(scope.siteIds.length > 0 ? [{ siteId: { in: scope.siteIds } }] : []),
      ...(scope.warehouseIds.length > 0 ? [{ id: { in: scope.warehouseIds } }] : []),
    ],
  };
}

type NonNullWarehouseScopeWhere =
  | { OR?: undefined; warehouseId?: undefined }
  | { OR?: undefined; warehouseId: { in: string[] } }
  | {
      OR: Array<{ warehouse: { siteId: { in: string[] } } } | { warehouseId: { in: string[] } }>;
      warehouseId?: undefined;
    };

type NullableWarehouseScopeWhere =
  | { OR?: undefined; warehouseId?: undefined }
  | { OR?: undefined; warehouseId: { in: string[] } }
  | {
      OR: Array<
        { warehouseId: null } | { warehouse: { siteId: { in: string[] } } } | { warehouseId: { in: string[] } }
      >;
      warehouseId?: undefined;
    };

/**
 * Build a Prisma `where` fragment for models related to `Warehouse` via `warehouseId` / `warehouse.siteId`.
 * Returns `{ warehouseId: { in: [] } }` on empty scope so callers with no grants never see unscoped rows.
 */
export function relatedWarehouseScopeWhere(
  scope: AllowedScope,
  options: { includeNullWarehouse: true },
): NullableWarehouseScopeWhere;
export function relatedWarehouseScopeWhere(
  scope: AllowedScope,
  options?: { includeNullWarehouse?: false },
): NonNullWarehouseScopeWhere;
export function relatedWarehouseScopeWhere(
  scope: AllowedScope,
  options?: { includeNullWarehouse?: boolean },
): NonNullWarehouseScopeWhere | NullableWarehouseScopeWhere {
  if (scope.allInCompany) return {};
  if (isScopeEmpty(scope)) return { warehouseId: { in: [] } };
  if (options?.includeNullWarehouse) {
    return {
      OR: [
        { warehouseId: null },
        ...(scope.siteIds.length > 0 ? [{ warehouse: { siteId: { in: scope.siteIds } } }] : []),
        ...(scope.warehouseIds.length > 0 ? [{ warehouseId: { in: scope.warehouseIds } }] : []),
      ],
    };
  }
  return {
    OR: [
      ...(scope.siteIds.length > 0 ? [{ warehouse: { siteId: { in: scope.siteIds } } }] : []),
      ...(scope.warehouseIds.length > 0 ? [{ warehouseId: { in: scope.warehouseIds } }] : []),
    ],
  };
}

/**
 * Enforce permission against an optional target warehouse.
 * Per security rules, asking for an unassigned warehouse returns 404 (not 403) to avoid ID enumeration.
 */
export function assertWarehouseAccess(
  ctx: AuthContext,
  permissionCode: string,
  target: { companyId: string; siteId: string; warehouseId: string },
): void {
  if (!hasPermission(ctx, permissionCode, target)) {
    throw new AuthorizationError("Resource not found.", 404);
  }
}

export async function getAuthContextFromCookie(): Promise<AuthContext | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return getAuthContextFromToken(token);
}

export async function getAuthContextFromToken(token: string | undefined | null): Promise<AuthContext | null> {
  const payload = verifySessionToken(token);
  if (!payload) return null;

  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    select: {
      id: true,
      email: true,
      fullName: true,
      companyId: true,
      isActive: true,
      deletedAt: true,
      roleAssignments: {
        select: {
          companyId: true,
          siteId: true,
          warehouseId: true,
          categoryId: true,
          role: {
            select: {
              code: true,
              rolePermissions: {
                select: {
                  permission: { select: { code: true } },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!user || !user.isActive || user.deletedAt) return null;

  const isSuperAdmin = user.roleAssignments.some((ra) => ra.role.code === "SUPER_ADMIN");
  const memberCompanyIds = new Set<string>([
    user.companyId,
    ...user.roleAssignments.map((ra) => ra.companyId),
  ]);

  let activeCompanyId = user.companyId;
  if (payload.companyId !== user.companyId) {
    if (isSuperAdmin) {
      const targetCompany = await prisma.company.findFirst({
        where: { id: payload.companyId, deletedAt: null },
        select: { id: true },
      });
      if (targetCompany) {
        activeCompanyId = targetCompany.id;
      }
    } else if (memberCompanyIds.has(payload.companyId)) {
      const targetCompany = await prisma.company.findFirst({
        where: { id: payload.companyId, deletedAt: null },
        select: { id: true },
      });
      if (targetCompany) {
        activeCompanyId = targetCompany.id;
      }
    }
  }

  const assignments: ScopedRoleAssignment[] = user.roleAssignments.map((ra) => ({
    roleCode: ra.role.code,
    companyId: ra.companyId,
    siteId: ra.siteId,
    warehouseId: ra.warehouseId,
    categoryId: ra.categoryId,
    permissions: ra.role.rolePermissions.map((rp) => rp.permission.code),
  }));

  // When a Super Admin enters another workspace, project their SUPER_ADMIN grant onto activeCompanyId
  // so all workspace-scoped API routes and permission checks work uniformly without special-casing.
  if (isSuperAdmin && !assignments.some((a) => a.roleCode === "SUPER_ADMIN" && a.companyId === activeCompanyId)) {
    const superPerms = Array.from(
      new Set(assignments.filter((a) => a.roleCode === "SUPER_ADMIN").flatMap((a) => a.permissions)),
    );
    assignments.push({
      roleCode: "SUPER_ADMIN",
      companyId: activeCompanyId,
      siteId: null,
      warehouseId: null,
      categoryId: null,
      permissions: superPerms,
    });
  }

  return {
    userId: user.id,
    email: user.email,
    fullName: user.fullName,
    companyId: activeCompanyId,
    homeCompanyId: user.companyId,
    isSuperAdmin,
    assignments,
  };
}

export interface AccessibleWorkspace {
  id: string;
  code: string;
  name: string;
  isDemo: boolean;
}

export async function getAccessibleWorkspaces(ctx: AuthContext): Promise<AccessibleWorkspace[]> {
  if (isSuperAdminContext(ctx)) {
    return prisma.company.findMany({
      where: { deletedAt: null },
      select: { id: true, code: true, name: true, isDemo: true },
      orderBy: [{ isDemo: "asc" }, { name: "asc" }],
    });
  }

  const allowedIds = Array.from(
    new Set([
      ctx.companyId,
      ...(ctx.homeCompanyId ? [ctx.homeCompanyId] : []),
      ...ctx.assignments.map((a) => a.companyId),
    ]),
  );

  return prisma.company.findMany({
    where: { id: { in: allowedIds }, deletedAt: null },
    select: { id: true, code: true, name: true, isDemo: true },
    orderBy: [{ name: "asc" }],
  });
}
