import { describe, expect, it } from "vitest";
import { apiError, isUuid } from "@/lib/api";
import {
  isScopeEmpty,
  relatedWarehouseScopeWhere,
  warehouseScopeWhere,
  type AllowedScope,
} from "@/lib/authz";

const EMPTY_SCOPE: AllowedScope = { allInCompany: false, siteIds: [], warehouseIds: [] };
const COMPANY_SCOPE: AllowedScope = { allInCompany: true, siteIds: [], warehouseIds: [] };
const MIXED_SCOPE: AllowedScope = {
  allInCompany: false,
  siteIds: ["site-1"],
  warehouseIds: ["wh-1"],
};

describe("api helpers", () => {
  it("formats standard API error responses", async () => {
    const res = apiError("FORBIDDEN", "Nope.", 403);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: { code: "FORBIDDEN", message: "Nope." } });
  });

  it("validates UUID strings", () => {
    expect(isUuid("11111111-1111-4111-8111-111111111111")).toBe(true);
    expect(isUuid("not-a-uuid")).toBe(false);
    expect(isUuid("")).toBe(false);
  });
});

describe("RBAC scope Prisma filter helpers", () => {
  it("detects empty scope", () => {
    expect(isScopeEmpty(EMPTY_SCOPE)).toBe(true);
    expect(isScopeEmpty(COMPANY_SCOPE)).toBe(false);
    expect(isScopeEmpty(MIXED_SCOPE)).toBe(false);
  });

  it("returns explicit impossible filter for empty warehouse scope instead of OR: []", () => {
    expect(warehouseScopeWhere(EMPTY_SCOPE)).toEqual({ id: { in: [] } });
    expect(warehouseScopeWhere(COMPANY_SCOPE)).toEqual({});
    expect(warehouseScopeWhere(MIXED_SCOPE)).toEqual({
      OR: [{ siteId: { in: ["site-1"] } }, { id: { in: ["wh-1"] } }],
    });
  });

  it("builds scoped relation filter including optional nullable warehouseId", () => {
    expect(relatedWarehouseScopeWhere(EMPTY_SCOPE)).toEqual({ warehouseId: { in: [] } });
    expect(relatedWarehouseScopeWhere(COMPANY_SCOPE)).toEqual({});
    expect(relatedWarehouseScopeWhere(MIXED_SCOPE)).toEqual({
      OR: [
        { warehouse: { siteId: { in: ["site-1"] } } },
        { warehouseId: { in: ["wh-1"] } },
      ],
    });
    expect(relatedWarehouseScopeWhere(MIXED_SCOPE, { includeNullWarehouse: true })).toEqual({
      OR: [
        { warehouseId: null },
        { warehouse: { siteId: { in: ["site-1"] } } },
        { warehouseId: { in: ["wh-1"] } },
      ],
    });
    // Empty scope MUST NOT leak unscoped warehouseId: null rows
    expect(relatedWarehouseScopeWhere(EMPTY_SCOPE, { includeNullWarehouse: true })).toEqual({
      warehouseId: { in: [] },
    });
  });
});
