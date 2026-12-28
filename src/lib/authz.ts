import { cookies } from "next/headers";
import { cache } from "react";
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

export const getAuthContextFromCookie = cache(async (): Promise<AuthContext | null> => {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return getAuthContextFromToken(token);
});

interface AuthLookupRow {
  user_id: string;
  email: string;
  full_name: string;
  home_company_id: string;
  is_active: boolean;
  deleted_at: Date | null;
  target_company_exists: boolean;
  assignment_company_id: string | null;
  site_id: string | null;
  warehouse_id: string | null;
  category_id: string | null;
  role_code: string | null;
  permissions: string[] | null;
}

export async function getAuthContextFromToken(token: string | undefined | null): Promise<AuthContext | null> {
  const payload = verifySessionToken(token);
  if (!payload) return null;

  // Single SQL round-trip instead of Prisma's 5 sequential nested queries.
  // Crucial for remote pooled Postgres where every extra round-trip adds 100-300ms.
  const rows = await prisma.$queryRaw<AuthLookupRow[]>`
    SELECT
      u.id AS user_id,
      u.email,
      u.full_name,
      u.company_id AS home_company_id,
      u.is_active,
      u.deleted_at,
      EXISTS (
        SELECT 1 FROM companies c
        WHERE c.id = ${payload.companyId}::uuid AND c.deleted_at IS NULL
      ) AS target_company_exists,
      ra.company_id AS assignment_company_id,
      ra.site_id,
      ra.warehouse_id,
      ra.category_id,
      r.code AS role_code,
      COALESCE(
        ARRAY_AGG(p.code) FILTER (WHERE p.code IS NOT NULL),
        ARRAY[]::text[]
      ) AS permissions
    FROM users u
    LEFT JOIN role_assignments ra ON ra.user_id = u.id
    LEFT JOIN roles r ON r.id = ra.role_id
    LEFT JOIN role_permissions rp ON rp.role_id = r.id
    LEFT JOIN permissions p ON p.id = rp.permission_id
    WHERE u.id = ${payload.userId}::uuid
    GROUP BY
      u.id, u.email, u.full_name, u.company_id, u.is_active, u.deleted_at,
      ra.id, ra.company_id, ra.site_id, ra.warehouse_id, ra.category_id, r.code
  `;

  const first = rows[0];
  if (!first || !first.is_active || first.deleted_at) return null;

  const assignments: ScopedRoleAssignment[] = [];
  let isSuperAdmin = false;
  const memberCompanyIds = new Set<string>([first.home_company_id]);

  for (const row of rows) {
    if (!row.role_code || !row.assignment_company_id) continue;
    if (row.role_code === "SUPER_ADMIN") isSuperAdmin = true;
    memberCompanyIds.add(row.assignment_company_id);
    assignments.push({
      roleCode: row.role_code,
      companyId: row.assignment_company_id,
      siteId: row.site_id,
      warehouseId: row.warehouse_id,
      categoryId: row.category_id,
      permissions: row.permissions ?? [],
    });
  }

  let activeCompanyId = first.home_company_id;
  if (
    payload.companyId !== first.home_company_id &&
    first.target_company_exists &&
    (isSuperAdmin || memberCompanyIds.has(payload.companyId))
  ) {
    activeCompanyId = payload.companyId;
  }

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
    userId: first.user_id,
    email: first.email,
    fullName: first.full_name,
    companyId: activeCompanyId,
    homeCompanyId: first.home_company_id,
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
