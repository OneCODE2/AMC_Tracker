import { describe, expect, it } from "vitest";
import {
  assertWarehouseAccess,
  AuthorizationError,
  hasPermission,
  resolveAllowedScope,
  type AuthContext,
} from "@/lib/authz";
import { DEFAULT_PERMISSIONS, DEFAULT_ROLES } from "@/lib/rbac-defaults";

const COMPANY_A = "aaaa0000-0000-4000-8000-000000000001";
const COMPANY_B = "bbbb0000-0000-4000-8000-000000000002";
const SITE_1 = "51110000-0000-4000-8000-000000000001";
const WH_01 = "10000000-0000-4000-8000-000000000001";
const WH_02 = "10000000-0000-4000-8000-000000000002";
const CAT_FIRE = "ca110000-0000-4000-8000-000000000001";
const CAT_HVAC = "ca110000-0000-4000-8000-000000000002";

const wh01Viewer: AuthContext = {
  userId: "u-1",
  email: "wh01@example.com",
  fullName: "WH-01 Occupant",
  companyId: COMPANY_A,
  assignments: [
    {
      roleCode: "AUDITOR_VIEWER",
      companyId: COMPANY_A,
      siteId: SITE_1,
      warehouseId: WH_01,
      categoryId: null,
      permissions: ["org.view", "equipment_list.view", "report.export"],
    },
  ],
};

const siteManager: AuthContext = {
  userId: "u-2",
  email: "mgr@example.com",
  fullName: "Site Manager",
  companyId: COMPANY_A,
  assignments: [
    {
      roleCode: "WAREHOUSE_MANAGER",
      companyId: COMPANY_A,
      siteId: SITE_1,
      warehouseId: null,
      categoryId: null,
      permissions: ["org.view", "work_order.approve", "equipment_list.publish"],
    },
  ],
};

const fireOnlyTech: AuthContext = {
  userId: "u-3",
  email: "tech@example.com",
  fullName: "Fire Tech",
  companyId: COMPANY_A,
  assignments: [
    {
      roleCode: "INSPECTOR_TECHNICIAN",
      companyId: COMPANY_A,
      siteId: SITE_1,
      warehouseId: WH_01,
      categoryId: CAT_FIRE,
      permissions: ["work_order.create"],
    },
  ],
};

describe("RBAC cross-warehouse isolation (AT-7 foundation)", () => {
  it("allows WH-01 user to view WH-01 and blocks WH-02 with 404", () => {
    expect(
      hasPermission(wh01Viewer, "org.view", {
        companyId: COMPANY_A,
        siteId: SITE_1,
        warehouseId: WH_01,
      }),
    ).toBe(true);

    expect(
      hasPermission(wh01Viewer, "org.view", {
        companyId: COMPANY_A,
        siteId: SITE_1,
        warehouseId: WH_02,
      }),
    ).toBe(false);

    expect(() =>
      assertWarehouseAccess(wh01Viewer, "org.view", {
        companyId: COMPANY_A,
        siteId: SITE_1,
        warehouseId: WH_02,
      }),
    ).toThrow(AuthorizationError);

    try {
      assertWarehouseAccess(wh01Viewer, "org.view", {
        companyId: COMPANY_A,
        siteId: SITE_1,
        warehouseId: WH_02,
      });
    } catch (err) {
      expect(err).toBeInstanceOf(AuthorizationError);
      expect((err as AuthorizationError).status).toBe(404);
    }
  });

  it("blocks cross-company access completely", () => {
    expect(
      hasPermission(siteManager, "org.view", {
        companyId: COMPANY_B,
        siteId: SITE_1,
        warehouseId: WH_01,
      }),
    ).toBe(false);
  });

  it("allows site manager across all warehouses in assigned site", () => {
    expect(hasPermission(siteManager, "work_order.approve", { companyId: COMPANY_A, siteId: SITE_1, warehouseId: WH_01 })).toBe(true);
    expect(hasPermission(siteManager, "work_order.approve", { companyId: COMPANY_A, siteId: SITE_1, warehouseId: WH_02 })).toBe(true);
  });

  it("enforces optional category scoping", () => {
    expect(
      hasPermission(fireOnlyTech, "work_order.create", {
        companyId: COMPANY_A,
        siteId: SITE_1,
        warehouseId: WH_01,
        categoryId: CAT_FIRE,
      }),
    ).toBe(true);
    expect(
      hasPermission(fireOnlyTech, "work_order.create", {
        companyId: COMPANY_A,
        siteId: SITE_1,
        warehouseId: WH_01,
        categoryId: CAT_HVAC,
      }),
    ).toBe(false);
  });

  it("resolves exact allowed scope sets", () => {
    expect(resolveAllowedScope(wh01Viewer, "org.view")).toEqual({
      allInCompany: false,
      siteIds: [],
      warehouseIds: [WH_01],
    });
    expect(resolveAllowedScope(siteManager, "org.view")).toEqual({
      allInCompany: false,
      siteIds: [SITE_1],
      warehouseIds: [],
    });
  });

  it("verifies all seeded role permissions exist in DEFAULT_PERMISSIONS", () => {
    const known = new Set<string>(DEFAULT_PERMISSIONS.map((p) => p.code));
    expect(DEFAULT_ROLES).toHaveLength(7);
    for (const role of DEFAULT_ROLES) {
      for (const perm of role.permissions) {
        expect(known.has(perm), `Unknown permission ${perm} in role ${role.code}`).toBe(true);
      }
    }
  });
});
