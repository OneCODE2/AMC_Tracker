import { describe, expect, it } from "vitest";
import { hasPermission, isSuperAdminContext, resolveAllowedScope } from "@/lib/authz";

describe("workspace & super admin auth helpers", () => {
  it("recognizes explicit isSuperAdmin flag", () => {
    expect(isSuperAdminContext({ isSuperAdmin: true, assignments: [] })).toBe(true);
    expect(isSuperAdminContext({ isSuperAdmin: false, assignments: [] })).toBe(false);
  });

  it("recognizes SUPER_ADMIN role assignment even without flag", () => {
    expect(
      isSuperAdminContext({
        assignments: [
          {
            roleCode: "SUPER_ADMIN",
            companyId: "ws-1",
            siteId: null,
            warehouseId: null,
            categoryId: null,
            permissions: ["org.view"],
          },
        ],
      }),
    ).toBe(true);
  });

  it("does not treat COMPANY_ADMIN as SUPER_ADMIN", () => {
    expect(
      isSuperAdminContext({
        assignments: [
          {
            roleCode: "COMPANY_ADMIN",
            companyId: "ws-1",
            siteId: null,
            warehouseId: null,
            categoryId: null,
            permissions: ["org.view", "users.manage"],
          },
        ],
      }),
    ).toBe(false);
  });

  it("scopes permissions strictly to the active workspace", () => {
    const ctx = {
      companyId: "ws-2",
      assignments: [
        {
          roleCode: "COMPANY_ADMIN",
          companyId: "ws-1",
          siteId: null,
          warehouseId: null,
          categoryId: null,
          permissions: ["org.view"],
        },
        {
          roleCode: "SUPER_ADMIN",
          companyId: "ws-2",
          siteId: null,
          warehouseId: null,
          categoryId: null,
          permissions: ["org.view", "org.manage"],
        },
      ],
    };

    expect(hasPermission(ctx, "org.manage", { companyId: "ws-2" })).toBe(true);
    expect(hasPermission(ctx, "org.manage", { companyId: "ws-1" })).toBe(false);
    expect(resolveAllowedScope(ctx, "org.view")).toEqual({
      allInCompany: true,
      siteIds: [],
      warehouseIds: [],
    });
  });
});
